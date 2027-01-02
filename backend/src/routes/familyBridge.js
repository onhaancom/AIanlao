import { Router } from 'express';
import { getDb, saveDb, generateId, sanitizeUser } from '../db/store.js';
import { requireAuth, requireRole, resolveElderlyAccess } from '../middleware/auth.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

function ensureCollections(db) {
  if (!Array.isArray(db.familyNotes)) db.familyNotes = [];
  if (!Array.isArray(db.journalEntries)) db.journalEntries = [];
}

// Get caregiver real profile + family notes + AI-extracted health notes for an elderly profile
router.get('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  ensureCollections(db);

  const caregiver = db.users.find((u) => u.id === elderly.caregiverId);

  // Strict privacy boundary: doctors do NOT receive family diary notes or personal caregiver details
  if (req.user.role === 'medical_staff') {
    const canSeeChatDerived = Boolean(elderly.consent?.shareChatWithDoctor);
    const medicalJournalOnly = db.journalEntries
      .filter((j) => {
        if (j.elderlyId !== elderly.id) return false;
        if (!canSeeChatDerived && (j.source === 'ai_chat_extracted' || j.derivedFromChat)) return false;
        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 30);

    return res.json({
      restrictedForDoctor: true,
      caregiver: caregiver
        ? {
            id: caregiver.id,
            fullName: caregiver.fullName,
            phone: caregiver.phone || '',
            relationshipLabel: caregiver.relationshipLabel || 'Người thân liên hệ',
          }
        : null,
      familyNotes: [],
      extractedHealthNotes: medicalJournalOnly,
      allJournal: medicalJournalOnly,
    });
  }

  const notes = db.familyNotes
    .filter((n) => n.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const extractedHealthNotes = db.journalEntries
    .filter((j) => j.elderlyId === elderly.id && (j.source === 'ai_chat_extracted' || j.source === 'elderly_journal' || !j.source))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 30);

  // Also include recent caregiver-submitted health notes
  const allJournal = db.journalEntries
    .filter((j) => j.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 40);

  res.json({
    caregiver: caregiver ? sanitizeUser(caregiver) : null,
    familyNotes: notes,
    extractedHealthNotes,
    allJournal,
  });
});

// Caregiver updates their real profile info (shared with AI so AI speaks accurately about family)
router.put('/profile', requireAuth, requireRole('caregiver'), (req, res) => {
  const db = getDb();
  const caregiver = db.users.find((u) => u.id === req.user.id);
  if (!caregiver) return res.status(404).json({ error: 'Không tìm thấy tài khoản người thân.' });

  const {
    fullName,
    phone,
    relationshipLabel,
    workplace,
    homeAddress,
    visitSchedule,
    familyBioNote,
  } = req.body || {};

  if (fullName !== undefined && String(fullName).trim()) caregiver.fullName = String(fullName).trim();
  if (phone !== undefined) caregiver.phone = String(phone).trim();
  if (relationshipLabel !== undefined) caregiver.relationshipLabel = String(relationshipLabel).trim();
  if (workplace !== undefined) caregiver.workplace = String(workplace).trim();
  if (homeAddress !== undefined) caregiver.homeAddress = String(homeAddress).trim();
  if (visitSchedule !== undefined) caregiver.visitSchedule = String(visitSchedule).trim();
  if (familyBioNote !== undefined) caregiver.familyBioNote = String(familyBioNote).trim();

  saveDb();
  broadcastToFamily(caregiver.id, 'family:updated', { caregiver: sanitizeUser(caregiver) });
  res.json({ ok: true, caregiver: sanitizeUser(caregiver) });
});

// Caregiver adds a diary note / message for AI to use when talking with elderly
router.post('/notes', requireAuth, requireRole('caregiver'), (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { content, category = 'message', pinned = true } = req.body || {};
  const clean = String(content || '').trim();
  if (!clean) {
    return res.status(400).json({ error: 'Vui lòng nhập nội dung nhật ký hoặc lời dặn.' });
  }

  const db = getDb();
  ensureCollections(db);

  const note = {
    id: generateId('fnote'),
    elderlyId: elderly.id,
    caregiverId: req.user.id,
    authorName: req.user.fullName,
    authorRelation: req.user.relationshipLabel || 'Người thân',
    category, // 'message' | 'health_instruction' | 'visit' | 'diet'
    content: clean,
    pinned: Boolean(pinned),
    createdAt: new Date().toISOString(),
  };

  db.familyNotes.unshift(note);
  saveDb();

  broadcastToFamily(elderly.caregiverId, 'family:updated', { elderlyId: elderly.id, note });
  res.status(201).json({ note });
});

router.delete('/notes/:id', requireAuth, requireRole('caregiver'), (req, res) => {
  const db = getDb();
  ensureCollections(db);

  const idx = db.familyNotes.findIndex((n) => n.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy ghi chú.' });

  const item = db.familyNotes[idx];
  const elderly = resolveElderlyAccess(req, res, item.elderlyId);
  if (!elderly) return;

  db.familyNotes.splice(idx, 1);
  saveDb();
  broadcastToFamily(elderly.caregiverId, 'family:updated', { elderlyId: elderly.id });
  res.json({ ok: true });
});

// Mark an AI-extracted health note as reviewed by caregiver
router.patch('/health-notes/:id/review', requireAuth, requireRole('caregiver', 'medical_staff'), (req, res) => {
  const db = getDb();
  ensureCollections(db);

  const entry = db.journalEntries.find((j) => j.id === req.params.id);
  if (!entry) return res.status(404).json({ error: 'Không tìm thấy ghi chú sức khỏe.' });

  const elderly = resolveElderlyAccess(req, res, entry.elderlyId);
  if (!elderly) return;

  entry.reviewed = true;
  entry.reviewedBy = req.user.fullName;
  entry.reviewedAt = new Date().toISOString();
  if (req.body?.caregiverReply) {
    entry.caregiverReply = String(req.body.caregiverReply).trim();
  }
  saveDb();

  broadcastToFamily(elderly.caregiverId, 'wellness:updated', { elderlyId: elderly.id, entry });
  res.json({ entry });
});

export default router;
