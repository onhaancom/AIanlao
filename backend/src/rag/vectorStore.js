import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mammoth from 'mammoth';
import { createRequire } from 'module';
import { config } from '../config.js';

const require = createRequire(import.meta.url);
const pdfParseModule = require('pdf-parse');

const INDEX_PATH = path.resolve(path.dirname(config.dbPath), 'rag_index.json');
let indexCache = null;

function normalizeVi(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadIndex() {
  if (indexCache) return indexCache;
  const dir = path.dirname(INDEX_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(INDEX_PATH)) {
    indexCache = { documents: [], chunks: [] };
    return indexCache;
  }
  try {
    indexCache = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
    if (!Array.isArray(indexCache.documents)) indexCache.documents = [];
    if (!Array.isArray(indexCache.chunks)) indexCache.chunks = [];
  } catch {
    indexCache = { documents: [], chunks: [] };
  }
  return indexCache;
}

function saveIndex() {
  if (!indexCache) return;
  const dir = path.dirname(INDEX_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${INDEX_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(indexCache, null, 2), 'utf8');
  fs.renameSync(tmp, INDEX_PATH);
}

/**
 * Extract plain text from PDF, DOCX, TXT, or MD buffer.
 */
export async function extractTextFromBuffer(buffer, originalName = '', mimeType = '') {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    const parser = typeof pdfParseModule === 'function' ? pdfParseModule : pdfParseModule.default;
    if (typeof parser === 'function') {
      const data = await parser(buffer);
      return String(data.text || '').trim();
    }
    if (typeof pdfParseModule.PDFParse === 'function') {
      const instance = new pdfParseModule.PDFParse({ data: buffer });
      const res = await instance.getText();
      return String(res?.text || '').trim();
    }
    throw new Error('Không khởi tạo được bộ đọc PDF.');
  }

  if (ext === '.docx' || mimeType.includes('wordprocessingml')) {
    const res = await mammoth.extractRawText({ buffer });
    return String(res.value || '').trim();
  }

  if (ext === '.txt' || ext === '.md' || mimeType.startsWith('text/')) {
    return buffer.toString('utf8').trim();
  }

  throw new Error('Chỉ hỗ trợ định dạng file .pdf, .docx, .txt, .md');
}

/**
 * Split text into overlapping chunks suitable for RAG embedding.
 */
export function chunkText(rawText, chunkSize = 550, overlap = 100) {
  const clean = String(rawText || '').replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];

  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + chunkSize);
    if (end < clean.length) {
      const lastBreak = Math.max(
        clean.lastIndexOf('\n', end),
        clean.lastIndexOf('. ', end),
        clean.lastIndexOf(' ', end)
      );
      if (lastBreak > start + Math.floor(chunkSize * 0.5)) {
        end = lastBreak + 1;
      }
    }
    const piece = clean.slice(start, end).trim();
    if (piece.length >= 20) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

/**
 * Local deterministic hashed embedding fallback (128-dim) for offline cosine similarity.
 */
function buildLocalEmbedding(text, dims = 128) {
  const vec = new Array(dims).fill(0);
  const tokens = normalizeVi(text).split(' ').filter((w) => w.length >= 2);
  if (tokens.length === 0) return vec;

  for (const tk of tokens) {
    const hash = crypto.createHash('sha256').update(tk).digest();
    const idx = hash.readUInt16BE(0) % dims;
    const sign = hash[2] % 2 === 0 ? 1 : -1;
    vec[idx] += sign;
  }

  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

/**
 * Embed text via Gemini REST text-embedding-004 when GEMINI_API_KEY is present,
 * otherwise fall back cleanly to local deterministic vector embedding.
 */
export async function embedText(text) {
  if (config.geminiApiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${config.geminiApiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: { parts: [{ text: String(text).slice(0, 2000) }] },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const values = data?.embedding?.values;
        if (Array.isArray(values) && values.length > 0) {
          return { vector: values, provider: 'gemini_embedding' };
        }
      }
    } catch {
      // fall through to local embedding
    }
  }
  return { vector: buildLocalEmbedding(text), provider: 'local_hash_embedding' };
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Ingest a real document buffer -> extract text -> chunk -> embed -> persist.
 */
export async function ingestUploadedDocument({
  buffer,
  originalName,
  mimeType,
  category = 'Tài liệu tải lên',
  sourceName = '',
  effectiveDate = '',
  uploadedBy = 'Người thân',
}) {
  const text = await extractTextFromBuffer(buffer, originalName, mimeType);
  if (!text || text.length < 10) {
    throw new Error('Không trích xuất được nội dung văn bản từ file (file trống hoặc ảnh scan).');
  }

  const pieces = chunkText(text, 550, 100);
  if (pieces.length === 0) {
    throw new Error('Nội dung quá ngắn để tạo chunk.');
  }

  const docId = `doc_${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();
  const newChunks = [];
  let embeddingProvider = 'local_hash_embedding';

  for (let i = 0; i < pieces.length; i++) {
    const emb = await embedText(pieces[i]);
    embeddingProvider = emb.provider;
    newChunks.push({
      id: `${docId}_c${i + 1}`,
      docId,
      chunkIndex: i + 1,
      totalChunks: pieces.length,
      text: pieces[i],
      embeddingProvider: emb.provider,
      vector: emb.vector,
    });
  }

  const docRecord = {
    id: docId,
    source_id: docId,
    fileName: originalName,
    title: originalName.replace(/\.[^.]+$/, ''),
    category,
    sourceName: sourceName || `Tài liệu tải lên: ${originalName}`,
    effective_date: effectiveDate || now.slice(0, 10),
    expiry_status: 'active',
    chunkCount: newChunks.length,
    charCount: text.length,
    embeddingProvider,
    uploadedBy,
    uploadedAt: now,
  };

  const idx = loadIndex();
  idx.documents.unshift(docRecord);
  idx.chunks.push(...newChunks);
  saveIndex();

  return docRecord;
}

export function listUploadedDocuments() {
  return loadIndex().documents;
}

export function deleteUploadedDocument(docId) {
  const idx = loadIndex();
  const before = idx.documents.length;
  idx.documents = idx.documents.filter((d) => d.id !== docId);
  idx.chunks = idx.chunks.filter((c) => c.docId !== docId);
  if (idx.documents.length === before) return false;
  saveIndex();
  return true;
}

const VI_STOPWORDS = new Set([
  'la', 'cua', 'cho', 'toi', 'bac', 'con', 'va', 'co', 'khong', 'gi', 'nhu',
  'the', 'nao', 'duoc', 'trong', 'thi', 'nay', 'do', 'hay', 'can', 'lam',
  'voi', 'cac', 'mot', 'nguoi', 'khi', 'bi', 'ma', 'ra', 'di', 'den', 'hoi',
  've', 'tu', 'o', 'tai', 'va', 'nhung', 'cung', 'theo', 'tren', 'duoi',
]);

function extractContentTokens(str = '') {
  return [...new Set(normalizeVi(str).split(' ').filter((w) => w.length >= 2 && !VI_STOPWORDS.has(w)))];
}

/**
 * Hybrid search over uploaded document chunks:
 * Combines vector cosine similarity + exact/phrase Vietnamese keyword match.
 */
export async function searchVectorStore(query, topK = 2) {
  const idx = loadIndex();
  if (idx.chunks.length === 0) return [];

  const qNorm = normalizeVi(query);
  const qTokens = extractContentTokens(query);
  const qEmb = await embedText(query);
  const docsById = Object.fromEntries(idx.documents.map((d) => [d.id, d]));

  const scored = idx.chunks
    .map((ch) => {
      const doc = docsById[ch.docId];
      if (!doc) return null;

      const qVec = ch.vector.length === qEmb.vector.length ? qEmb.vector : buildLocalEmbedding(query, ch.vector.length);
      const sim = cosineSimilarity(qVec, ch.vector);

      const chNorm = normalizeVi(ch.text);
      let kwScore = 0;
      let matchedTokens = 0;
      for (const tk of qTokens) {
        if (chNorm.includes(tk)) {
          matchedTokens++;
          kwScore += 4;
        }
      }
      // Strong bonus for full phrase match (e.g. "gia dinh van hoa")
      const phrase = qNorm.replace(/^(thu tuc|huong dan|quy dinh|cach)\s+/, '').trim();
      if (phrase.length >= 6 && chNorm.includes(phrase)) {
        kwScore += 25;
      } else if (qTokens.length >= 2 && matchedTokens >= Math.min(3, qTokens.length)) {
        kwScore += 10;
      }

      const combinedScore = Number((sim * 10 + kwScore).toFixed(2));
      return { ch, doc, sim, kwScore, combinedScore };
    })
    .filter((item) => item && (item.sim >= 0.25 || item.kwScore >= 8))
    .sort((a, b) => b.combinedScore - a.combinedScore)
    .slice(0, topK);

  return scored.map(({ ch, doc, sim, combinedScore }) => ({
    id: ch.id,
    source_id: doc.source_id,
    effective_date: doc.effective_date,
    expiry_status: doc.expiry_status || 'active',
    category: doc.category,
    title: `${doc.title} (đoạn ${ch.chunkIndex}/${ch.totalChunks})`,
    sourceName: doc.sourceName,
    sourceType: 'uploaded_document',
    officialUrl: '',
    updatedAt: doc.uploadedAt,
    excerpt: ch.text,
    details: '',
    embeddingProvider: ch.embeddingProvider,
    score: combinedScore,
    similarity: Number(sim.toFixed(3)),
  }));
}
