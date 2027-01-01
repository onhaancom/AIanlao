import { Router } from 'express';
import multer from 'multer';
import { getAllDocuments, retrieveAllKnowledge } from '../rag/retriever.js';
import {
  ingestUploadedDocument,
  listUploadedDocuments,
  deleteUploadedDocument,
} from '../rag/vectorStore.js';
import { requireAuth, requireRole, resolveElderlyAccess } from '../middleware/auth.js';
import { getDb, saveDb, generateId } from '../db/store.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
});

router.get('/documents', requireAuth, (req, res) => {
  const category = req.query.category;
  let docs = getAllDocuments();
  if (category && category !== 'all') {
    docs = docs.filter((d) => d.category === category);
  }
  const categories = [...new Set(getAllDocuments().map((d) => d.category))];
  res.json({ documents: docs, categories });
});

router.get('/search', requireAuth, async (req, res) => {
  const q = String(req.query.q || '').trim();
  const limit = Math.min(Number(req.query.limit) || 4, 10);
  if (!q) return res.json({ hits: [] });
  const hits = await retrieveAllKnowledge(q, limit);
  res.json({ query: q, hits });
});

// Upload real PDF / DOCX / TXT / MD document -> chunking + embedding vector index
router.post(
  '/upload',
  requireAuth,
  requireRole('caregiver', 'medical_staff'),
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Vui lòng chọn file PDF, Word (.docx) hoặc văn bản (.txt/.md).' });
      }
      const doc = await ingestUploadedDocument({
        buffer: req.file.buffer,
        originalName: Buffer.from(req.file.originalname, 'latin1').toString('utf8'),
        mimeType: req.file.mimetype,
        category: req.body?.category || 'Tài liệu tải lên',
        sourceName: req.body?.sourceName || '',
        effectiveDate: req.body?.effectiveDate || '',
        uploadedBy: req.user.fullName,
      });
      res.status(201).json({ ok: true, document: doc });
    } catch (err) {
      res.status(400).json({ error: err.message || 'Không thể nạp tài liệu.' });
    }
  }
);

router.get('/uploaded-documents', requireAuth, (req, res) => {
  res.json({ documents: listUploadedDocuments() });
});

router.delete('/uploaded-documents/:id', requireAuth, requireRole('caregiver', 'medical_staff'), (req, res) => {
  const ok = deleteUploadedDocument(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Không tìm thấy tài liệu đã tải lên.' });
  res.json({ ok: true });
});

// Escalate administrative / health question to caregiver or local officer
router.post('/request-support', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { topic = 'Hỗ trợ thủ tục hành chính / an sinh', details = '', targetRole = 'Cán bộ / Người thân' } = req.body || {};
  const now = new Date().toISOString();
  const db = getDb();

  const alert = {
    id: generateId('alt'),
    elderlyId: elderly.id,
    title: `Yêu cầu hỗ trợ: ${topic}`,
    description: details || `${elderly.fullName} gửi yêu cầu nhờ ${targetRole} xác minh / hỗ trợ thêm.`,
    domain: 'Hành chính - an sinh',
    riskLevel: 'medium',
    source: 'human_handoff',
    status: 'open',
    escalationLevel: 1,
    humanInTheLoopRequired: true,
    structuredJson: {
      intent: 'request_human_officer_support',
      domain: 'Hành chính - an sinh',
      risk_level: 'medium',
      confidence: 1.0,
      action_required: 'handoff_to_family_or_officer',
      source_citation: 'Quy trình chuyển tiếp người hỗ trợ An Lão AI',
      human_in_the_loop_required: true,
      safety_disclaimer: 'Đã chuyển yêu cầu để người thân hoặc cán bộ phụ trách kiểm tra và phản hồi.',
      spoken_reply_vi: `Con đã gửi yêu cầu nhờ ${targetRole} hỗ trợ bác về vấn đề "${topic}" rồi ạ!`,
    },
    createdAt: now,
    handledBy: null,
    handledNote: null,
    handledAt: null,
  };

  db.alerts.unshift(alert);
  saveDb();

  broadcastToFamily(elderly.caregiverId, 'alert:created', {
    alert,
    elderlyId: elderly.id,
    elderlyName: elderly.fullName,
  });

  res.status(201).json({ ok: true, alert });
});

export default router;
