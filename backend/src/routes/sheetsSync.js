import { Router } from 'express';
import { requireAuth, requireRole, resolveElderlyAccess } from '../middleware/auth.js';
import {
  getSheetsConfig,
  buildSyncPayload,
  pushRecordsToGoogleSheets,
  fetchFromGoogleSheets,
} from '../services/googleSheetsService.js';

const router = Router();

router.get('/status', requireAuth, requireRole('caregiver', 'medical_staff'), async (req, res) => {
  const cfg = getSheetsConfig();
  if (!cfg.url) {
    return res.json({
      configured: false,
      message: 'Chưa điền GOOGLE_SHEETS_WEBAPP_URL trong backend/.env. Xem hướng dẫn tại google-apps-script/README.md.',
    });
  }
  try {
    const result = await fetchFromGoogleSheets('health');
    res.json(result);
  } catch (err) {
    res.status(502).json({ configured: true, ok: false, error: err.message });
  }
});

router.post('/sync', requireAuth, requireRole('caregiver', 'medical_staff'), async (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const records = buildSyncPayload(req.body?.syncAll ? null : elderly.id);
  try {
    const result = await pushRecordsToGoogleSheets(records);
    if (!result.configured) {
      return res.status(400).json({ ...result, readyRecordsCount: records.length });
    }
    res.json({ ...result, sentCount: records.length });
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message, sentCount: records.length });
  }
});

router.get('/summary', requireAuth, requireRole('caregiver', 'medical_staff'), async (req, res) => {
  try {
    const result = await fetchFromGoogleSheets('summary');
    res.json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

router.get('/detail', requireAuth, requireRole('caregiver', 'medical_staff'), async (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;
  try {
    const result = await fetchFromGoogleSheets('detail', {
      elderlyId: elderly.id,
      limit: String(req.query.limit || 50),
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ ok: false, error: err.message });
  }
});

export default router;
