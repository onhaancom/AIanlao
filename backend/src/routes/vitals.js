import { Router } from 'express';
import { getDb, saveDb, generateId } from '../db/store.js';
import { requireAuth, resolveElderlyAccess } from '../middleware/auth.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

function evaluateVitalStatus(systolic, diastolic, bloodSugar) {
  const sys = Number(systolic);
  const dia = Number(diastolic);
  const sugar = bloodSugar !== undefined && bloodSugar !== '' ? Number(bloodSugar) : null;

  if (sys >= 160 || dia >= 100 || (sugar !== null && (sugar >= 11 || sugar < 3.9))) {
    return {
      status: 'critical',
      riskLevel: 'high',
      label: 'Cao / Bất thường — Cần liên hệ bác sĩ',
      advice: 'Chỉ số đang ở ngưỡng cao hoặc bất thường. Bác hãy ngồi nghỉ yên tĩnh 5–10 phút và để con báo ngay cho người thân đưa bác kiểm tra bác sĩ nhé!',
    };
  }
  if (sys >= 140 || dia >= 90 || (sugar !== null && sugar >= 7.8)) {
    return {
      status: 'elevated',
      riskLevel: 'medium',
      label: 'Hơi cao — Theo dõi thêm',
      advice: 'Chỉ số hơi cao hơn mức mục tiêu. Bác hạn chế ăn mặn/ngọt, nghỉ ngơi thư giãn và đo lại sau 15 phút ạ.',
    };
  }
  if (sys < 90 || dia < 60) {
    return {
      status: 'low',
      riskLevel: 'medium',
      label: 'Huyết áp hơi thấp',
      advice: 'Huyết áp hơi thấp. Bác hãy ngồi hoặc nằm nghỉ, uống một cốc nước ấm và tránh đứng dậy đột ngột nhé!',
    };
  }
  return {
    status: 'normal',
    riskLevel: 'low',
    label: 'Bình thường',
    advice: 'Tuyệt vời ạ! Chỉ số hôm nay của bác rất ổn định. Bác tiếp tục duy trì chế độ ăn uống và uống thuốc đều đặn nhé!',
  };
}

router.get('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const list = db.vitals
    .filter((v) => v.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt));

  res.json({ vitals: list });
});

router.post('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { systolic, diastolic, heartRate, bloodSugar, note } = req.body || {};
  const sys = Number(systolic);
  const dia = Number(diastolic);

  if (!sys || !dia || sys < 50 || sys > 260 || dia < 30 || dia > 160) {
    return res.status(400).json({ error: 'Vui lòng nhập chỉ số huyết áp hợp lệ (VD: 125 / 80).' });
  }

  const evalResult = evaluateVitalStatus(sys, dia, bloodSugar);
  const now = new Date().toISOString();
  const record = {
    id: generateId('vit'),
    elderlyId: elderly.id,
    systolic: sys,
    diastolic: dia,
    heartRate: heartRate ? Number(heartRate) : null,
    bloodSugar: bloodSugar !== undefined && bloodSugar !== '' ? Number(bloodSugar) : null,
    note: String(note || '').trim(),
    status: evalResult.status,
    statusLabel: evalResult.label,
    advice: evalResult.advice,
    recordedBy: req.user.role,
    recordedAt: now,
  };

  const db = getDb();
  db.vitals.unshift(record);

  let createdAlert = null;
  if (evalResult.riskLevel === 'high' || evalResult.riskLevel === 'medium') {
    createdAlert = {
      id: generateId('alt'),
      elderlyId: elderly.id,
      title: `Chỉ số huyết áp ${sys}/${dia} mmHg (${evalResult.label})`,
      description: evalResult.advice,
      domain: 'Dự phòng và bệnh mạn',
      riskLevel: evalResult.riskLevel,
      source: 'vitals',
      status: 'open',
      humanInTheLoopRequired: true,
      structuredJson: {
        intent: 'vital_reading_threshold_alert',
        domain: 'Dự phòng và bệnh mạn',
        risk_level: evalResult.riskLevel,
        confidence: 0.96,
        action_required: 'notify_caregiver_and_verify_with_doctor',
        source_citation: 'Ngưỡng theo dõi tham khảo Bộ Y tế',
        human_in_the_loop_required: true,
        safety_disclaimer: 'KHÔNG phải chẩn đoán y khoa tự động. Bác sĩ cần xác nhận chỉ số và điều chỉnh phác đồ nếu cần.',
        spoken_reply_vi: evalResult.advice,
        metrics: { systolic: sys, diastolic: dia, heartRate: record.heartRate, bloodSugar: record.bloodSugar },
      },
      createdAt: now,
      handledBy: null,
      handledNote: null,
      handledAt: null,
    };
    db.alerts.unshift(createdAlert);
  }

  saveDb();

  broadcastToFamily(elderly.caregiverId, 'vitals:created', { vital: record, elderlyId: elderly.id });
  if (createdAlert) {
    broadcastToFamily(elderly.caregiverId, 'alert:created', { alert: createdAlert, elderlyId: elderly.id });
  }

  res.status(201).json({ vital: record, alert: createdAlert });
});

export default router;
