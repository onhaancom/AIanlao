import { Router } from 'express';
import { getDb, saveDb, generateId } from '../db/store.js';
import { requireAuth, resolveElderlyAccess } from '../middleware/auth.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const events = db.calendarEvents
    .filter((e) => e.elderlyId === elderly.id)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  res.json({ events });
});

router.post('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { title, category, date, time, location, notes } = req.body || {};
  if (!title || !date) {
    return res.status(400).json({ error: 'Vui lòng nhập tiêu đề và ngày hẹn.' });
  }

  const db = getDb();
  const event = {
    id: generateId('evt'),
    elderlyId: elderly.id,
    title: String(title).trim(),
    category: category || 'routine',
    date: String(date).trim(),
    time: String(time || '08:00').trim(),
    location: String(location || '').trim(),
    notes: String(notes || '').trim(),
    createdBy: req.user.id,
  };
  db.calendarEvents.push(event);
  saveDb();
  broadcastToFamily(elderly.caregiverId, 'calendar:updated', { elderlyId: elderly.id, event });
  res.status(201).json({ event });
});

router.put('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const evt = db.calendarEvents.find((e) => e.id === req.params.id);
  if (!evt) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });

  const elderly = resolveElderlyAccess(req, res, evt.elderlyId);
  if (!elderly) return;

  const { title, category, date, time, location, notes } = req.body || {};
  if (title !== undefined) evt.title = String(title).trim();
  if (category !== undefined) evt.category = category;
  if (date !== undefined) evt.date = String(date).trim();
  if (time !== undefined) evt.time = String(time).trim();
  if (location !== undefined) evt.location = String(location).trim();
  if (notes !== undefined) evt.notes = String(notes).trim();

  saveDb();
  broadcastToFamily(elderly.caregiverId, 'calendar:updated', { elderlyId: elderly.id, event: evt });
  res.json({ event: evt });
});

router.delete('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const idx = db.calendarEvents.findIndex((e) => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });

  const evt = db.calendarEvents[idx];
  const elderly = resolveElderlyAccess(req, res, evt.elderlyId);
  if (!elderly) return;

  db.calendarEvents.splice(idx, 1);
  saveDb();
  broadcastToFamily(elderly.caregiverId, 'calendar:updated', { elderlyId: elderly.id });
  res.json({ ok: true });
});

export default router;
