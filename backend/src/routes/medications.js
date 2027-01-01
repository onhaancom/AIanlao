import { Router } from 'express';
import { getDb, saveDb, generateId, getTodayStr } from '../db/store.js';
import { requireAuth, requireRole, resolveElderlyAccess } from '../middleware/auth.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const date = req.query.date || getTodayStr();
  const db = getDb();
  const meds = db.medications
    .filter((m) => m.elderlyId === elderly.id && m.active !== false)
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((m) => ({
      ...m,
      taken: Boolean(m.logs?.[date]),
    }));

  const takenCount = meds.filter((m) => m.taken).length;
  res.json({
    date,
    medications: meds,
    summary: {
      total: meds.length,
      taken: takenCount,
      rate: meds.length > 0 ? Math.round((takenCount / meds.length) * 100) : 0,
    },
  });
});

router.post('/', requireAuth, requireRole('caregiver'), (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { name, purpose, dosage, time, session, notes } = req.body || {};
  if (!name || !time) {
    return res.status(400).json({ error: 'Vui lòng nhập tên thuốc và giờ uống.' });
  }

  const db = getDb();
  const med = {
    id: generateId('med'),
    elderlyId: elderly.id,
    name: String(name).trim(),
    purpose: String(purpose || '').trim(),
    dosage: String(dosage || '1 viên').trim(),
    time: String(time).trim(),
    session: session || inferSession(time),
    notes: String(notes || '').trim(),
    active: true,
    logs: {},
  };
  db.medications.push(med);
  saveDb();
  broadcastToFamily(elderly.caregiverId, 'meds:updated', { elderlyId: elderly.id });
  res.status(201).json({ medication: { ...med, taken: false } });
});

router.put('/:id', requireAuth, requireRole('caregiver'), (req, res) => {
  const db = getDb();
  const med = db.medications.find((m) => m.id === req.params.id);
  if (!med) return res.status(404).json({ error: 'Không tìm thấy thuốc.' });

  const elderly = resolveElderlyAccess(req, res, med.elderlyId);
  if (!elderly) return;

  const { name, purpose, dosage, time, session, notes } = req.body || {};
  if (name !== undefined) med.name = String(name).trim();
  if (purpose !== undefined) med.purpose = String(purpose).trim();
  if (dosage !== undefined) med.dosage = String(dosage).trim();
  if (time !== undefined) {
    med.time = String(time).trim();
    med.session = session || inferSession(med.time);
  }
  if (session !== undefined) med.session = session;
  if (notes !== undefined) med.notes = String(notes).trim();

  saveDb();
  broadcastToFamily(elderly.caregiverId, 'meds:updated', { elderlyId: elderly.id });
  res.json({ medication: med });
});

router.delete('/:id', requireAuth, requireRole('caregiver'), (req, res) => {
  const db = getDb();
  const idx = db.medications.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy thuốc.' });

  const med = db.medications[idx];
  const elderly = resolveElderlyAccess(req, res, med.elderlyId);
  if (!elderly) return;

  db.medications.splice(idx, 1);
  saveDb();
  broadcastToFamily(elderly.caregiverId, 'meds:updated', { elderlyId: elderly.id });
  res.json({ ok: true });
});

// Toggle medication taken status for a date (Both Elderly and Caregiver)
router.post('/:id/toggle', requireAuth, (req, res) => {
  const db = getDb();
  const med = db.medications.find((m) => m.id === req.params.id);
  if (!med) return res.status(404).json({ error: 'Không tìm thấy lịch thuốc.' });

  const elderly = resolveElderlyAccess(req, res, med.elderlyId);
  if (!elderly) return;

  const date = req.body?.date || getTodayStr();
  const { idempotencyKey, clientTimestamp } = req.body || {};
  if (!med.logs) med.logs = {};
  if (!med.logMeta) med.logMeta = {};

  if (idempotencyKey && med.logMeta[date]?.idempotencyKey === idempotencyKey) {
    return res.json({ medication: { ...med, taken: Boolean(med.logs[date]) }, date, deduplicated: true });
  }

  const nextVal = req.body?.taken !== undefined ? Boolean(req.body.taken) : !med.logs[date];
  med.logs[date] = nextVal;
  med.logMeta[date] = {
    updatedAt: clientTimestamp || new Date().toISOString(),
    idempotencyKey: idempotencyKey || null,
    syncedFromOffline: Boolean(clientTimestamp),
  };

  saveDb();
  broadcastToFamily(elderly.caregiverId, 'meds:updated', {
    elderlyId: elderly.id,
    medId: med.id,
    medName: med.name,
    taken: nextVal,
    date,
  });

  res.json({
    medication: { ...med, taken: nextVal },
    date,
  });
});

function inferSession(timeStr) {
  const hour = Number(String(timeStr).split(':')[0]);
  if (hour < 11) return 'morning';
  if (hour < 16) return 'noon';
  return 'evening';
}

export default router;
