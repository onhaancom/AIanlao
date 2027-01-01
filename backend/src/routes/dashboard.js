import { Router } from 'express';
import { getDb, saveDb, generateId, getTodayStr, sanitizeUser } from '../db/store.js';
import { requireAuth, requireRole, resolveElderlyAccess } from '../middleware/auth.js';
import {
  buildActivityTimeline,
  detectTrendsAndAnomalies,
  buildAlertDigest,
} from '../services/analyticsService.js';
import { getDefaultConsent, getDefaultThresholds, logAudit } from '../services/cryptoService.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

const RISK_MATRIX = [
  {
    domain: 'Dự phòng và bệnh mạn',
    risk: 'Cao',
    level: 'high',
    control: 'Bác sĩ xác nhận; dữ liệu chuẩn RAG; theo dõi sai số; không tự chẩn đoán/kê đơn.',
    owner: 'Bác sĩ điều trị & Người thân',
  },
  {
    domain: 'Chăm sóc tại nhà & an toàn',
    risk: 'Trung bình - Cao',
    level: 'high',
    control: 'Đồng thuận & mã hóa AES-256; tinh chỉnh ngưỡng cảnh báo; điều phối leo thang 3 cấp.',
    owner: 'Người thân / Y tế cơ sở',
  },
  {
    domain: 'Tinh thần - xã hội',
    risk: 'Trung bình',
    level: 'medium',
    control: 'Không thay thế quan hệ người - người; sàng lọc tự động tín hiệu cô đơn/giảm nhận thức.',
    owner: 'Gia đình & CLB Người cao tuổi',
  },
  {
    domain: 'Hành chính - an sinh',
    risk: 'Thấp - TB',
    level: 'low',
    control: 'Chỉ dẫn nguồn chính thức (BHXH VN, Cổng DVC); cảnh báo OTP/lừa đảo; chuyển cán bộ khi cần.',
    owner: 'Cán bộ phường / Người thân',
  },
];

router.get('/overview', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const today = getTodayStr();
  const consent = { ...getDefaultConsent(), ...(elderly.consent || {}) };
  const thresholds = { ...getDefaultThresholds(), ...(elderly.alertThresholds || {}) };

  const meds = db.medications.filter((m) => m.elderlyId === elderly.id && m.active !== false);
  const medsTaken = meds.filter((m) => m.logs?.[today]).length;

  const vitals = db.vitals
    .filter((v) => v.elderlyId === elderly.id)
    .sort((a, b) => new Date(a.recordedAt) - new Date(b.recordedAt));
  const latestVital = vitals[vitals.length - 1] || null;

  const alerts = db.alerts
    .filter((a) => a.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const openAlerts = alerts.filter((a) => a.status === 'open');
  const criticalOpenAlerts = openAlerts.filter((a) => a.riskLevel === 'critical' || a.riskLevel === 'high');

  const moods =
    req.user.role === 'medical_staff' && !consent.shareMoodLogs
      ? []
      : db.moodLogs
          .filter((m) => m.elderlyId === elderly.id)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const latestMood = moods[0] || null;

  const upcomingEvents = db.calendarEvents
    .filter((e) => e.elderlyId === elderly.id && e.date >= today)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 5);

  const interactionsCount = db.interactions.filter((i) => i.elderlyId === elderly.id).length;
  const quizAttempts = db.quizAttempts.filter((q) => q.elderlyId === elderly.id);
  const avgQuizScore =
    quizAttempts.length > 0
      ? Math.round(quizAttempts.reduce((sum, q) => sum + q.score, 0) / quizAttempts.length)
      : null;

  // Build 7-day medication adherence trend
  const adherenceTrend = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    const done = meds.filter((m) => m.logs?.[key]).length;
    adherenceTrend.push({
      date: key,
      label,
      taken: done,
      total: meds.length,
      rate: meds.length > 0 ? Math.round((done / meds.length) * 100) : 0,
    });
  }

  const activityTimeline = buildActivityTimeline(elderly);
  const trendAnomalies = detectTrendsAndAnomalies(elderly);
  const alertDigest = buildAlertDigest(alerts);

  res.json({
    elderly: sanitizeUser(elderly),
    consent,
    thresholds,
    kpis: {
      safetyStatus: elderly.safetyStatus || 'stable',
      safetyMessage: elderly.safetyMessage || 'Bình thường tại nhà',
      lastCheckInAt: elderly.lastCheckInAt,
      medsTaken,
      medsTotal: meds.length,
      medsRate: meds.length > 0 ? Math.round((medsTaken / meds.length) * 100) : 0,
      latestVital,
      latestMood,
      openAlertsCount: openAlerts.length,
      criticalOpenAlertsCount: criticalOpenAlerts.length,
      interactionsCount,
      avgQuizScore,
      quizAttemptsCount: quizAttempts.length,
    },
    vitalsTrend: vitals.slice(-10).map((v) => ({
      ...v,
      label: new Date(v.recordedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }),
    })),
    adherenceTrend,
    activityTimeline,
    trendAnomalies,
    alertDigest,
    recentAlerts: alerts.slice(0, 6),
    upcomingEvents,
    riskMatrix: RISK_MATRIX,
  });
});

// Pre-visit Medical Summary for Doctor (Caregiver OR Medical Staff with consent!)
router.get('/medical-summary', requireAuth, requireRole('caregiver', 'medical_staff'), (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const consent = { ...getDefaultConsent(), ...(elderly.consent || {}) };
  if (req.user.role === 'medical_staff' && !consent.shareMedicalWithDoctor) {
    return res.status(403).json({
      error: 'Người cao tuổi hiện chưa cấp quyền chia sẻ hồ sơ y tế cho nhân viên y tế.',
    });
  }

  const db = getDb();
  const today = getTodayStr();
  const caregiver = db.users.find((u) => u.id === elderly.caregiverId);
  const meds = db.medications.filter((m) => m.elderlyId === elderly.id && m.active !== false);
  const vitals = db.vitals
    .filter((v) => v.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt));
  const excludeChatDerived =
    req.user.role === 'medical_staff' && !consent.shareChatWithDoctor;

  const healthAlerts = db.alerts
    .filter((a) => {
      if (a.elderlyId !== elderly.id) return false;
      // Strict privacy boundary: block derived chat/loneliness signals when doctor lacks chat consent
      if (excludeChatDerived && (a.derivedFromChat || a.source === 'chat_loneliness' || a.source === 'ai_chat' || a.source === 'mood_screening')) {
        return false;
      }
      return a.domain === 'Dự phòng và bệnh mạn' || a.riskLevel === 'critical' || a.riskLevel === 'high';
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 8);
  const nextAppointment = db.calendarEvents
    .filter((e) => e.elderlyId === elderly.id && e.category === 'medical' && e.date >= today)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0] || null;
  const doctorNotes = (db.doctorNotes || [])
    .filter((n) => n.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const avgSys =
    vitals.length > 0 ? Math.round(vitals.reduce((s, v) => s + v.systolic, 0) / vitals.length) : null;
  const avgDia =
    vitals.length > 0 ? Math.round(vitals.reduce((s, v) => s + v.diastolic, 0) / vitals.length) : null;

  const trendAnomalies = detectTrendsAndAnomalies(elderly, { excludeChatDerived });

  logAudit({
    actor: req.user,
    elderlyId: elderly.id,
    action: 'VIEW_MEDICAL_SUMMARY',
    resource: 'medical_summary',
    detail: `Xem phiếu tóm tắt trước khám`,
  });

  res.json({
    generatedAt: new Date().toISOString(),
    elderly: sanitizeUser(elderly),
    caregiver: sanitizeUser(caregiver || req.user),
    medications: meds.map((m) => ({ ...m, takenToday: Boolean(m.logs?.[today]) })),
    vitals: vitals.slice(0, 12),
    averages: { systolic: avgSys, diastolic: avgDia },
    healthAlerts,
    trendAnomalies,
    chatDerivedFiltered: excludeChatDerived,
    doctorNotes,
    nextAppointment,
    disclaimer:
      'Bản tóm tắt tự động hỗ trợ chuẩn bị thông tin trước buổi khám bác sĩ — KHÔNG thay thế hồ sơ bệnh án chính thức hoặc chẩn đoán y khoa.',
  });
});

// Doctor / Medical Staff confirmation & clinical note endpoint
router.post('/doctor-note', requireAuth, requireRole('medical_staff', 'caregiver'), (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { content, recommendation = 'Tiếp tục theo dõi định kỳ' } = req.body || {};
  if (!String(content || '').trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập nội dung xác nhận / dặn dò.' });
  }

  const db = getDb();
  if (!Array.isArray(db.doctorNotes)) db.doctorNotes = [];
  const note = {
    id: generateId('dnote'),
    elderlyId: elderly.id,
    authorId: req.user.id,
    authorName: req.user.fullName,
    authorRole: req.user.role,
    specialty: req.user.specialty || req.user.relationshipLabel || '',
    content: String(content).trim(),
    recommendation: String(recommendation).trim(),
    createdAt: new Date().toISOString(),
  };
  db.doctorNotes.unshift(note);
  saveDb();

  logAudit({
    actor: req.user,
    elderlyId: elderly.id,
    action: 'ADD_DOCTOR_NOTE',
    resource: 'doctorNotes',
    detail: note.content.slice(0, 80),
  });

  broadcastToFamily(elderly.caregiverId, 'medical:updated', { elderlyId: elderly.id, note });
  res.status(201).json({ note });
});

export default router;
