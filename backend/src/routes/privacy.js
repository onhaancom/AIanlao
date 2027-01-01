import { Router } from 'express';
import { getDb, saveDb, sanitizeUser } from '../db/store.js';
import { requireAuth, requireRole, resolveElderlyAccess } from '../middleware/auth.js';
import {
  encryptField,
  decryptField,
  isEncryptedValue,
  getDefaultConsent,
  getDefaultThresholds,
  logAudit,
  verifyAuditChain,
} from '../services/cryptoService.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

// Get encryption status, consent & access audit summary
router.get('/consent', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const consent = { ...getDefaultConsent(), ...(elderly.consent || {}) };
  const thresholds = { ...getDefaultThresholds(), ...(elderly.alertThresholds || {}) };

  res.json({
    elderlyId: elderly.id,
    elderlyName: elderly.fullName,
    consent,
    thresholds,
    encryption: {
      algorithm: 'AES-256-GCM',
      enabled: true,
      encryptedFields: ['address', 'conditions', 'allergies', 'emergencyContact'],
      sampleCipherPreview: encryptField(elderly.address || 'Bảo mật dữ liệu cá nhân').slice(0, 42) + '...',
    },
  });
});

// Elderly (primary owner!) or Caregiver updates consent toggles
router.put('/consent', requireAuth, requireRole('elderly', 'caregiver'), (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const userRec = db.users.find((u) => u.id === elderly.id);
  if (!userRec) return res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });

  const prev = { ...getDefaultConsent(), ...(userRec.consent || {}) };
  const updates = req.body || {};
  const allowedKeys = [
    'shareCameraSensor',
    'shareMoodLogs',
    'shareChatWithCaregiver',
    'shareChatWithDoctor',
    'shareMedicalWithDoctor',
    'shareEmergencyLocation',
  ];

  const changed = [];
  const next = { ...prev };
  for (const k of allowedKeys) {
    if (updates[k] !== undefined && Boolean(updates[k]) !== Boolean(prev[k])) {
      next[k] = Boolean(updates[k]);
      changed.push(`${k}: ${next[k] ? 'BẬT' : 'TẮT'}`);
    }
  }
  const now = new Date().toISOString();
  next.updatedAt = now;
  next.history = [
    {
      at: now,
      actor: `${req.user.fullName} (${req.user.role === 'elderly' ? 'Người cao tuổi tự chủ' : 'Người thân'})`,
      summary: changed.length > 0 ? changed.join(', ') : 'Xác nhận lại thiết lập đồng thuận',
    },
    ...(prev.history || []),
  ].slice(0, 20);

  userRec.consent = next;
  saveDb();

  logAudit({
    actor: req.user,
    elderlyId: userRec.id,
    action: 'UPDATE_CONSENT',
    resource: 'consent',
    detail: next.history[0].summary,
  });

  broadcastToFamily(userRec.caregiverId, 'consent:updated', {
    elderlyId: userRec.id,
    consent: next,
  });

  res.json({ ok: true, consent: next });
});

// Update per-user alert thresholds (Caregiver or Medical Staff)
router.put('/thresholds', requireAuth, requireRole('caregiver', 'medical_staff'), (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const userRec = db.users.find((u) => u.id === elderly.id);
  const current = { ...getDefaultThresholds(), ...(userRec.alertThresholds || {}) };

  const body = req.body || {};
  const next = {
    bpHighSys: Number(body.bpHighSys) || current.bpHighSys,
    bpHighDia: Number(body.bpHighDia) || current.bpHighDia,
    bpCritSys: Number(body.bpCritSys) || current.bpCritSys,
    bpCritDia: Number(body.bpCritDia) || current.bpCritDia,
    inactivityHours: Number(body.inactivityHours) || current.inactivityHours,
    fallSensitivity: Math.min(0.95, Math.max(0.5, Number(body.fallSensitivity) || current.fallSensitivity)),
    missedMedMinutes: Number(body.missedMedMinutes) || current.missedMedMinutes,
  };

  userRec.alertThresholds = next;
  saveDb();

  logAudit({
    actor: req.user,
    elderlyId: userRec.id,
    action: 'UPDATE_THRESHOLDS',
    resource: 'alertThresholds',
    detail: `HA ${next.bpHighSys}/${next.bpHighDia}, Nhạy té ngã ${Math.round(next.fallSensitivity * 100)}%`,
  });

  res.json({ ok: true, thresholds: next });
});

// Audit trail viewer (Elderly sees who accessed their data; Caregiver sees family logs)
router.get('/audit-logs', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const logs = (db.auditLogs || [])
    .filter((l) => l.elderlyId === elderly.id || l.elderlyId === null)
    .slice(0, 60);

  res.json({ logs, chainIntegrity: verifyAuditChain() });
});

// Demonstration endpoint: inspect encrypted-at-rest representation vs decrypted authorized view
router.get('/encryption-demo', requireAuth, requireRole('caregiver', 'elderly'), (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const safe = sanitizeUser(elderly);
  const fields = {
    address: safe.address || '',
    conditions: (safe.conditions || []).join(', '),
    emergencyPhone: safe.emergencyContact?.phone || '',
  };

  const encryptedAtRest = Object.fromEntries(
    Object.entries(fields).map(([k, v]) => [k, encryptField(v)])
  );
  const decryptedForAuthorized = Object.fromEntries(
    Object.entries(encryptedAtRest).map(([k, v]) => [k, isEncryptedValue(v) ? decryptField(v) : v])
  );

  res.json({
    algorithm: 'AES-256-GCM (IV 96-bit ngẫu nhiên + AuthTag 128-bit)',
    encryptedAtRest,
    decryptedForAuthorized,
  });
});

export default router;
