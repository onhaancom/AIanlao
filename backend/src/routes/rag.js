import { Router } from 'express';
import { getAllDocuments, retrieveKnowledge } from '../rag/retriever.js';
import { requireAuth, resolveElderlyAccess } from '../middleware/auth.js';
import { getDb, saveDb, generateId } from '../db/store.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

router.get('/documents', requireAuth, (req, res) => {
  const category = req.query.category;
  let docs = getAllDocuments();
  if (category && category !== 'all') {
    docs = docs.filter((d) => d.category === category);
  }
  const categories = [...new Set(getAllDocuments().map((d) => d.category))];
  res.json({ documents: docs, categories });
});

router.get('/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  const limit = Math.min(Number(req.query.limit) || 4, 10);
  if (!q) return res.json({ hits: [] });
  res.json({ query: q, hits: retrieveKnowledge(q, limit) });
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
