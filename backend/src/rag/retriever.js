import { KNOWLEDGE_BASE } from './knowledgeBase.js';
import { searchVectorStore } from './vectorStore.js';

export function normalizeVi(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(str) {
  const stop = new Set([
    'la', 'cua', 'cho', 'toi', 'bac', 'con', 'va', 'co', 'khong', 'gi', 'nhu',
    'the', 'nao', 'duoc', 'trong', 'thi', 'nay', 'do', 'hay', 'can', 'lam',
    'voi', 'cac', 'mot', 'nguoi', 'khi', 'bi', 'ma', 'ra', 'di', 'den', 'hoi',
  ]);
  return normalizeVi(str)
    .split(' ')
    .filter((w) => w.length >= 2 && !stop.has(w));
}

/**
 * Retrieve top-k relevant documents from the authoritative local RAG knowledge base.
 */
export function retrieveKnowledge(query, topK = 3) {
  const normQuery = normalizeVi(query);
  const queryTokens = tokenize(query);
  if (!normQuery || queryTokens.length === 0) return [];

  const scored = KNOWLEDGE_BASE.map((doc) => {
    const normTitle = normalizeVi(doc.title);
    const normCategory = normalizeVi(doc.category);
    const normExcerpt = normalizeVi(`${doc.excerpt} ${doc.details || ''}`);
    const normTags = doc.tags.map(normalizeVi);

    let score = 0;

    // Phrase match on tags (strongest signal)
    for (const tag of normTags) {
      if (tag.length >= 2 && normQuery.includes(tag)) {
        score += tag.includes(' ') ? 7 : 4.5;
      }
    }

    // Token matches
    for (const tk of queryTokens) {
      if (normTitle.includes(tk)) score += 3;
      if (normCategory.includes(tk)) score += 2;
      if (normTags.some((t) => t === tk || t.includes(tk))) score += 2.5;
      if (normExcerpt.includes(tk)) score += 1;
    }

    return {
      doc,
      score: Number(score.toFixed(2)),
    };
  })
    .filter((item) => item.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored.map(({ doc, score }) => ({
    id: doc.id,
    source_id: doc.source_id || doc.id,
    effective_date: doc.effective_date || doc.updatedAt,
    expiry_status: doc.expiry_status || 'active',
    category: doc.category,
    title: doc.title,
    sourceName: doc.sourceName,
    sourceType: doc.sourceType || 'official',
    officialUrl: doc.officialUrl,
    updatedAt: doc.updatedAt,
    excerpt: doc.excerpt,
    details: doc.details,
    score,
  }));
}

export function getAllDocuments() {
  return KNOWLEDGE_BASE;
}

/**
 * Combined RAG retrieval: merges curated authoritative snippets + uploaded PDF/DOCX/TXT vector chunks.
 */
export async function retrieveAllKnowledge(query, topK = 2) {
  const [curated, uploaded] = await Promise.all([
    Promise.resolve(retrieveKnowledge(query, topK)),
    searchVectorStore(query, topK).catch(() => []),
  ]);

  return [...uploaded, ...curated]
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, topK);
}
