import { Router } from 'express';
import { getDb, saveDb, generateId } from '../db/store.js';
import { requireAuth, requireRole, resolveElderlyAccess } from '../middleware/auth.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  let list = db.alerts.filter((a) => a.elderlyId === elderly.id);
  if (req.query.status && req.query.status !== 'all') {
    list = list.filter((a) => a.status === req.query.status);
  }
  if (req.query.risk && req.query.risk !== 'all') {
    list = list.filter((a) => a.riskLevel === req.query.risk);
  }

  list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({
    alerts: list,
    openCount: db.alerts.filter((a) => a.elderlyId === elderly.id && a.status === 'open').length,
  });
});

// Elderly quick check-in ("Con ơi, bác ổn")
router.post('/check-in', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const userRec = db.users.find((u) => u.id === elderly.id);
  const now = new Date().toISOString();
  if (userRec) {
    userRec.safetyStatus = 'stable';
    userRec.safetyMessage = 'Bác ổn (Đã báo an toàn)';
    userRec.lastCheckInAt = now;
  }

  const alert = {
    id: generateId('alt'),
    elderlyId: elderly.id,
    title: 'Check-in an toàn từ người cao tuổi',
    description: `${elderly.fullName} vừa bấm báo "Con ơi, bác ổn".`,
    domain: 'Chăm sóc tại nhà',
    riskLevel: 'low',
    source: 'check_in',
    status: 'resolved',
    humanInTheLoopRequired: false,
    structuredJson: {
      intent: 'elderly_safe_check_in',
      domain: 'Chăm sóc tại nhà',
      risk_level: 'low',
      confidence: 1.0,
      action_required: 'log_safe_status',
      source_citation: 'Xác nhận trực tiếp từ người cao tuổi',
      human_in_the_loop_required: false,
      safety_disclaimer: 'Trạng thái an toàn cập nhật theo thời gian thực.',
      spoken_reply_vi: `Con đã gửi tin nhắn "Bác ổn" tới ${elderly.emergencyContact?.name || 'người thân'} rồi ạ! Chúc bác một ngày vui vẻ nhé.`,
    },
    createdAt: now,
    handledBy: elderly.fullName,
    handledNote: 'Tự xác nhận an toàn',
    handledAt: now,
  };
  db.alerts.unshift(alert);
  saveDb();

  broadcastToFamily(elderly.caregiverId, 'safety:updated', {
    elderlyId: elderly.id,
    safetyStatus: 'stable',
    safetyMessage: userRec?.safetyMessage,
    alert,
  });

  res.json({ ok: true, alert, safetyStatus: 'stable', safetyMessage: userRec?.safetyMessage });
});

// Escalate missed medication reminder to family after elderly does not respond to re-check
router.post('/missed-med-escalate', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { medName = 'Thuốc theo lịch', medTime = '', note = '' } = req.body || {};
  const db = getDb();
  const now = new Date().toISOString();

  const alert = {
    id: generateId('alt'),
    elderlyId: elderly.id,
    title: `Quá giờ uống thuốc (${medName}) — Bác chưa phản hồi`,
    description:
      note ||
      `Hệ thống đã nhắc và hỏi lại ${elderly.fullName} uống ${medName}${medTime ? ` (${medTime})` : ''} nhưng chưa nhận được xác nhận. Nhờ người thân gọi nhắc bác nhé!`,
    domain: 'Dự phòng và bệnh mạn',
    riskLevel: 'high',
    priority: 'HIGH',
    bypassDigest: true,
    source: 'medication_no_response',
    status: 'open',
    escalationLevel: 1,
    humanInTheLoopRequired: true,
    structuredJson: {
      intent: 'missed_medication_no_response',
      domain: 'Dự phòng và bệnh mạn',
      risk_level: 'high',
      confidence: 0.98,
      action_required: 'call_elderly_to_remind_medication',
      source_citation: 'Quy trình nhắc thuốc 3 bước An Lão AI',
      human_in_the_loop_required: true,
      safety_disclaimer: 'Không tự ý nhắc bác uống gấp đôi liều nếu đã qua giờ lâu.',
      spoken_reply_vi: `Con đã báo cho ${elderly.emergencyContact?.name || 'người thân'} gọi nhắc bác uống ${medName} nhé.`,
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
    urgent: true,
  });

  res.status(201).json({ ok: true, alert });
});

// Trigger Emergency SOS (with idempotencyKey + 60s deduplication cooldown)
router.post('/sos', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { note, location, idempotencyKey, clientTimestamp } = req.body || {};
  const db = getDb();

  // Offline-sync idempotency check
  if (idempotencyKey) {
    const existing = db.alerts.find((a) => a.idempotencyKey === idempotencyKey);
    if (existing) {
      return res.status(200).json({ ok: true, deduplicated: true, alert: existing, structured: existing.structuredJson });
    }
  }

  // Cooldown deduplication (60 seconds) to prevent duplicate spam alerts
  const recentSos = db.alerts.find(
    (a) =>
      a.elderlyId === elderly.id &&
      a.source === 'sos' &&
      a.status === 'open' &&
      Date.now() - new Date(a.createdAt).getTime() < 60 * 1000
  );
  if (recentSos) {
    return res.status(200).json({
      ok: true,
      deduplicated: true,
      cooldownActive: true,
      alert: recentSos,
      structured: recentSos.structuredJson,
    });
  }

  const userRec = db.users.find((u) => u.id === elderly.id);
  const now = clientTimestamp || new Date().toISOString();

  if (userRec) {
    userRec.safetyStatus = 'critical';
    userRec.safetyMessage = 'ĐÃ KÍCH HOẠT NÚT SOS KHẨN CẤP!';
  }

  const structuredJson = {
    intent: 'emergency_sos_button',
    domain: 'Chăm sóc tại nhà',
    risk_level: 'critical',
    confidence: 1.0,
    action_required: 'immediate_phone_call_and_caregiver_alert',
    source_citation: 'Quy trình phản hồi khẩn cấp An Lão AI',
    human_in_the_loop_required: true,
    safety_disclaimer: 'Đã kích hoạt cảnh báo mô phỏng kèm địa chỉ tới người thân và y tế cơ sở.',
    spoken_reply_vi: `Con đang gửi cảnh báo khẩn cấp tới ${elderly.emergencyContact?.name || 'người thân'} ngay đây ạ! Bác giữ bình tĩnh ngồi yên một chỗ nhé.`,
    location: location || elderly.address || 'Tại nhà',
  };

  const alert = {
    id: generateId('alt'),
    elderlyId: elderly.id,
    title: 'BẤM NÚT SOS KHẨN CẤP',
    description: note || `${elderly.fullName} cần hỗ trợ khẩn cấp tại ${structuredJson.location}.`,
    domain: 'Chăm sóc tại nhà',
    riskLevel: 'critical',
    source: 'sos',
    priority: 'HIGHEST',
    idempotencyKey: idempotencyKey || null,
    bypassDigest: true,
    bypassConsent: true,
    escalationLevel: 1,
    crossCheckVerified: true,
    status: 'open',
    humanInTheLoopRequired: true,
    structuredJson,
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
    urgent: true,
  });

  res.status(201).json({ ok: true, alert, structured: structuredJson });
});

// Wearable / Phone Accelerometer Smart Fall Verification (filters out simple phone drops!)
router.post('/wearable-impact', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const {
    sourceType = 'wearable', // 'wearable' | 'phone'
    peakG = 3.2,
    stillnessSeconds = 0,
    userResponded = false,
    room = 'Trong nhà',
  } = req.body || {};

  const isPhone = sourceType === 'phone';
  const gVal = Number(peakG) || 0;
  const stillSec = Number(stillnessSeconds) || 0;

  // Smart filtering logic:
  // Phone drop = high G spike, then user quickly picks it up (low stillness / user responded).
  // Wearable confirmed fall = sustained impact + stillness >= 5s + no cancel response.
  const isPhoneDropFiltered = (isPhone && (stillSec < 5 || gVal < 3.4)) || Boolean(userResponded);

  const db = getDb();
  const now = new Date().toISOString();

  if (isPhoneDropFiltered) {
    const logAlert = {
      id: generateId('alt'),
      elderlyId: elderly.id,
      title: isPhone ? 'Đã lọc báo giả: Nghi rớt điện thoại' : 'Bác đã bấm "Tôi vẫn ổn" (Hủy SOS)',
      description: isPhone
        ? `Cảm biến gia tốc điện thoại ghi nhận va đập ${gVal.toFixed(1)}G nhưng bác đã cầm lại / phản hồi sau ${stillSec}s → Tự động lọc báo động giả, không làm phiền người thân.`
        : `Vòng tay phát hiện rung lắc (${gVal.toFixed(1)}G) nhưng bác đã xác nhận an toàn kịp thời.`,
      domain: 'Chăm sóc tại nhà',
      riskLevel: 'low',
      source: 'wearable_filter',
      status: 'resolved',
      priority: 'NORMAL',
      humanInTheLoopRequired: false,
      structuredJson: {
        intent: isPhone ? 'phone_drop_filtered' : 'wearable_alarm_cancelled_safe',
        domain: 'Chăm sóc tại nhà',
        risk_level: 'low',
        confidence: 0.92,
        action_required: 'none',
        source_citation: 'Bộ lọc cảm biến gia tốc vòng tay + điện thoại An Lão AI',
        human_in_the_loop_required: false,
        safety_disclaimer: 'Chỉ gửi SOS ưu tiên cao nhất khi phát hiện va đập kèm bất động hoặc bác không phản hồi.',
        sensor_metrics: { sourceType, peakG: gVal, stillnessSeconds: stillSec, userResponded },
      },
      createdAt: now,
      handledBy: 'Bộ lọc tự động An Lão AI',
      handledNote: 'Đã xác định không phải té ngã nguy hiểm.',
      handledAt: now,
    };
    db.alerts.unshift(logAlert);
    saveDb();

    return res.json({
      triggeredSos: false,
      classification: isPhone ? 'phone_drop_filtered' : 'cancelled_by_user',
      message: logAlert.description,
      alert: logAlert,
    });
  }

  // REAL FALL CONFIRMED -> HIGHEST PRIORITY SOS!
  const userRec = db.users.find((u) => u.id === elderly.id);
  if (userRec) {
    userRec.safetyStatus = 'critical';
    userRec.safetyMessage = `SOS ƯU TIÊN CAO NHẤT: Vòng tay phát hiện nghi té ngã (${room})!`;
  }

  const sosAlert = {
    id: generateId('alt'),
    elderlyId: elderly.id,
    title: `SOS KHẨN CẤP (Vòng tay cảm biến gia tốc — ${room})`,
    description: `Phát hiện va đập mạnh ${gVal.toFixed(1)}G kèm bất động ${stillSec}s và không phản hồi sau đếm ngược. Đã kích hoạt QUYỀN SOS CAO NHẤT.`,
    domain: 'Chăm sóc tại nhà',
    riskLevel: 'critical',
    priority: 'HIGHEST',
    bypassDigest: true,
    bypassConsent: true,
    source: 'wearable_sos',
    escalationLevel: 1,
    crossCheckVerified: true,
    status: 'open',
    humanInTheLoopRequired: true,
    structuredJson: {
      intent: 'wearable_fall_sos_highest_priority',
      domain: 'Chăm sóc tại nhà',
      risk_level: 'critical',
      confidence: 0.96,
      action_required: 'immediate_phone_call_and_emergency_dispatch',
      source_citation: 'Quy trình SOS ưu tiên cao nhất (Vòng tay gia tốc An Lão AI)',
      human_in_the_loop_required: true,
      safety_disclaimer: 'Quyền SOS cao nhất: vượt qua chế độ gom nhóm thông báo và gửi trực tiếp kèm địa chỉ.',
      spoken_reply_vi: `Con đang báo động KHẨN CẤP tới ${elderly.emergencyContact?.name || 'người thân'} và trạm y tế! Bác cố gắng nằm yên, giữ bình tĩnh nhé!`,
      sensor_metrics: { sourceType, peakG: gVal, stillnessSeconds: stillSec, userResponded },
    },
    createdAt: now,
    handledBy: null,
    handledNote: null,
    handledAt: null,
  };
  db.alerts.unshift(sosAlert);
  saveDb();

  broadcastToFamily(elderly.caregiverId, 'alert:created', {
    alert: sosAlert,
    elderlyId: elderly.id,
    elderlyName: elderly.fullName,
    urgent: true,
    priority: 'HIGHEST',
  });

  res.status(201).json({
    triggeredSos: true,
    classification: 'wearable_fall_sos_highest_priority',
    message: sosAlert.description,
    alert: sosAlert,
  });
});

// Simulate Camera / Sensor event (for Caregiver/Judge verification)
router.post('/sensor-simulate', requireAuth, requireRole('caregiver'), (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { room = 'Phòng tắm', eventType = 'fall', confidence = 0.94 } = req.body || {};
  const isFall = eventType === 'fall';
  const isInactivity = eventType === 'inactivity';

  const title = isFall
    ? `Camera cảm biến: Nghi té ngã tại ${room}`
    : isInactivity
      ? `Cảm biến hoạt động: Bất động lâu bất thường tại ${room}`
      : `Cảm biến cửa: Ra khỏi nhà ban đêm (${room})`;

  const desc = isFall
    ? `Phát hiện chuyển động đột ngột giống té ngã tại ${room} và chưa có phản hồi giọng nói trong 30 giây.`
    : isInactivity
      ? `Không ghi nhận chuyển động tại ${room} trong 4 giờ liên tiếp (vượt ngưỡng cài đặt).`
      : `Cảm biến cửa mở lúc đêm khuya cần người thân kiểm tra an toàn.`;

  const riskLevel = isFall ? 'critical' : 'high';
  const now = new Date().toISOString();

  const structuredJson = {
    intent: isFall ? 'camera_fall_detected' : isInactivity ? 'inactivity_anomaly' : 'night_wandering_alert',
    domain: 'Chăm sóc tại nhà',
    risk_level: riskLevel,
    confidence: Number(confidence) || 0.94,
    action_required: isFall ? 'escalate_caregiver_and_emergency' : 'call_elderly_to_verify',
    source_citation: 'Module Camera/Cảm biến mô phỏng An Lão AI (không lưu hình ảnh nhạy cảm)',
    human_in_the_loop_required: true,
    safety_disclaimer: 'Tín hiệu mô phỏng bảo đảm quyền riêng tư (xử lý khung xương/trạng thái). Cần người thân xác nhận thực tế.',
    spoken_reply_vi: isFall
      ? `Dạ bác ơi! Con thấy có tiếng động mạnh ở ${room}. Bác có ổn không ạ? Con đang báo ngay cho ${elderly.emergencyContact?.name || 'người thân'} nhé!`
      : `Dạ bác đang ở ${room} phải không ạ? Bác bấm nút "Bác ổn" giúp con để người nhà yên tâm nhé!`,
    sensor_meta: { room, eventType, privacyMode: 'skeleton_only_no_video_stored' },
  };

  const db = getDb();

  // Deduplication cooldown (60s) for repeated identical room/eventType sensor alerts
  const dupSensor = db.alerts.find(
    (a) =>
      a.elderlyId === elderly.id &&
      a.source === 'camera_sensor' &&
      a.status === 'open' &&
      a.structuredJson?.sensor_meta?.room === room &&
      a.structuredJson?.sensor_meta?.eventType === eventType &&
      Date.now() - new Date(a.createdAt).getTime() < 60 * 1000
  );
  if (dupSensor) {
    return res.status(200).json({
      alert: dupSensor,
      structured: dupSensor.structuredJson,
      deduplicated: true,
      message: 'Cảnh báo trùng trong 60 giây đã được gộp để tránh làm phiền người thân.',
    });
  }

  const userRec = db.users.find((u) => u.id === elderly.id);
  if (userRec && isFall) {
    userRec.safetyStatus = 'critical';
    userRec.safetyMessage = `CẢNH BÁO TÉ NGÃ (${room})!`;
  } else if (userRec) {
    userRec.safetyStatus = 'warning';
    userRec.safetyMessage = `Cần kiểm tra tại ${room}`;
  }

  const alert = {
    id: generateId('alt'),
    elderlyId: elderly.id,
    title,
    description: desc,
    domain: 'Chăm sóc tại nhà',
    riskLevel,
    source: 'camera_sensor',
    crossCheckRequired: isFall,
    crossCheckStatus: isFall ? 'waiting_voice_or_inactivity' : 'not_required',
    escalationLevel: 1,
    status: 'open',
    humanInTheLoopRequired: true,
    structuredJson,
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
    urgent: isFall,
  });

  res.status(201).json({ alert, structured: structuredJson });
});

// Human-in-the-loop: Caregiver or Medical Staff handles / acknowledges / resolves alert
router.patch('/:id/handle', requireAuth, requireRole('caregiver', 'medical_staff'), (req, res) => {
  const db = getDb();
  const alert = db.alerts.find((a) => a.id === req.params.id);
  if (!alert) return res.status(404).json({ error: 'Không tìm thấy cảnh báo.' });

  const elderly = resolveElderlyAccess(req, res, alert.elderlyId);
  if (!elderly) return;

  const { status = 'resolved', note = '' } = req.body || {};
  if (!['open', 'acknowledged', 'resolved'].includes(status)) {
    return res.status(400).json({ error: 'Trạng thái xử lý không hợp lệ.' });
  }

  alert.status = status;
  alert.handledBy = req.user.fullName;
  alert.handledNote = String(note || '').trim() || (status === 'resolved' ? 'Đã gọi điện xác nhận an toàn.' : 'Đang liên hệ người cao tuổi.');
  alert.handledAt = new Date().toISOString();

  // If no remaining open critical/high alerts, restore elderly safetyStatus to stable
  const remainingCritical = db.alerts.some(
    (a) =>
      a.elderlyId === elderly.id &&
      a.status !== 'resolved' &&
      (a.riskLevel === 'critical' || a.source === 'sos')
  );
  const userRec = db.users.find((u) => u.id === elderly.id);
  if (userRec && !remainingCritical && status === 'resolved') {
    userRec.safetyStatus = 'stable';
    userRec.safetyMessage = 'Đã xác nhận ổn định';
  }

  saveDb();
  broadcastToFamily(elderly.caregiverId, 'alert:updated', {
    alert,
    elderlyId: elderly.id,
    safetyStatus: userRec?.safetyStatus,
  });

  res.json({ alert, safetyStatus: userRec?.safetyStatus });
});

// Escalation Ladder: Tier 1 (Family primary) -> Tier 2 (Secondary / Neighbor) -> Tier 3 (Health Station / 115)
router.post('/:id/escalate', requireAuth, requireRole('caregiver', 'medical_staff'), (req, res) => {
  const db = getDb();
  const alert = db.alerts.find((a) => a.id === req.params.id);
  if (!alert) return res.status(404).json({ error: 'Không tìm thấy cảnh báo.' });

  const elderly = resolveElderlyAccess(req, res, alert.elderlyId);
  if (!elderly) return;

  const currentLevel = alert.escalationLevel || 1;
  const nextLevel = Math.min(3, currentLevel + 1);
  const forceEscalation = Boolean(req.body?.forceEscalation);

  if (alert.crossCheckRequired && !alert.crossCheckVerified && !forceEscalation && req.body?.crossCheckConfirmed !== true) {
    alert.crossCheckVerified = true;
    alert.crossCheckStatus = 'confirmed_no_response';
  }
  const tierLabels = {
    1: `Cấp 1 — ${elderly.emergencyContact?.name || 'Người thân chính'}`,
    2: `Cấp 2 — ${elderly.emergencyContact?.secondaryName || 'Người thân dự phòng / Hàng xóm'}`,
    3: 'Cấp 3 — Trạm Y tế phường & Cấp cứu 115',
  };

  alert.escalationLevel = nextLevel;
  alert.escalationHistory = [
    ...(alert.escalationHistory || []),
    {
      level: nextLevel,
      target: tierLabels[nextLevel],
      by: req.user.fullName,
      at: new Date().toISOString(),
      reason: req.body?.reason || 'Chưa liên hệ được người phản hồi cấp trước.',
    },
  ];

  saveDb();
  broadcastToFamily(elderly.caregiverId, 'alert:updated', {
    alert,
    elderlyId: elderly.id,
    urgent: true,
  });

  res.json({ ok: true, alert, escalationTarget: tierLabels[nextLevel] });
});

export default router;
