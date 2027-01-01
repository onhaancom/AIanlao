import { Router } from 'express';
import { getDb, saveDb, generateId, getTodayStr } from '../db/store.js';
import { requireAuth, resolveElderlyAccess } from '../middleware/auth.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  if (!Array.isArray(db.journalEntries)) db.journalEntries = [];

  const entries = db.journalEntries
    .filter((j) => j.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Build merged 7-day timeline summarizing vitals, meds, mood, and journal symptoms
  const meds = db.medications.filter((m) => m.elderlyId === elderly.id && m.active !== false);
  const dailySummary = [];

  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const dayVitals = db.vitals.filter(
      (v) => v.elderlyId === elderly.id && v.recordedAt?.slice(0, 10) === dateStr
    );
    const dayMoods = db.moodLogs.filter(
      (m) => m.elderlyId === elderly.id && m.createdAt?.slice(0, 10) === dateStr
    );
    const dayJournal = entries.filter((j) => j.date === dateStr);
    const medsTaken = meds.filter((m) => m.logs?.[dateStr]).length;

    dailySummary.push({
      date: dateStr,
      label: i === 0 ? 'Hôm nay' : i === 1 ? 'Hôm qua' : dateStr.split('-').reverse().join('/'),
      medsTaken,
      medsTotal: meds.length,
      latestVital: dayVitals[0] || null,
      mood: dayMoods[0] || null,
      symptoms: [...new Set(dayJournal.flatMap((j) => j.symptoms || []))],
      sleepQuality: dayJournal[0]?.sleepQuality || null,
      notes: dayJournal.map((j) => j.note).filter(Boolean),
      journalItems: dayJournal,
    });
  }

  res.json({ entries, dailySummary });
});

router.post('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const {
    symptoms = [],
    sleepQuality = 'Bình thường',
    painLevel = 0,
    note = '',
    date,
  } = req.body || {};

  const db = getDb();
  if (!Array.isArray(db.journalEntries)) db.journalEntries = [];

  const entry = {
    id: generateId('jrn'),
    elderlyId: elderly.id,
    date: date || getTodayStr(),
    symptoms: Array.isArray(symptoms) ? symptoms : [],
    sleepQuality: String(sleepQuality || 'Bình thường'),
    painLevel: Math.min(10, Math.max(0, Number(painLevel) || 0)),
    note: String(note || '').trim(),
    recordedBy: req.user.fullName,
    createdAt: new Date().toISOString(),
  };

  db.journalEntries.unshift(entry);
  saveDb();

  broadcastToFamily(elderly.caregiverId, 'wellness:updated', {
    elderlyId: elderly.id,
    journalEntry: entry,
  });

  res.status(201).json({ entry });
});

export default router;
