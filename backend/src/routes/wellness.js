import { Router } from 'express';
import { getDb, saveDb, generateId } from '../db/store.js';
import { requireAuth, resolveElderlyAccess } from '../middleware/auth.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

router.get('/quizzes', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const attempts = db.quizAttempts
    .filter((a) => a.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json({
    quizzes: db.quizzes || [],
    attempts,
  });
});

router.post('/quizzes/submit', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { quizId, selectedAnswer } = req.body || {};
  const db = getDb();
  const quiz = (db.quizzes || []).find((q) => q.id === quizId);
  if (!quiz) return res.status(404).json({ error: 'Không tìm thấy câu hỏi.' });

  const isCorrect = quiz.correctAnswer === selectedAnswer;
  const attempt = {
    id: generateId('qza'),
    elderlyId: elderly.id,
    quizId: quiz.id,
    question: quiz.question,
    selectedAnswer,
    isCorrect,
    score: isCorrect ? 100 : 40,
    createdAt: new Date().toISOString(),
  };
  db.quizAttempts.unshift(attempt);
  saveDb();

  broadcastToFamily(elderly.caregiverId, 'wellness:updated', { elderlyId: elderly.id, attempt });

  res.json({
    attempt,
    isCorrect,
    correctAnswer: quiz.correctAnswer,
    explanation: quiz.explanation,
  });
});

router.get('/moods', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  const moods = db.moodLogs
    .filter((m) => m.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json({ moods });
});

router.post('/moods', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { mood = 'happy', note = '' } = req.body || {};
  const labelMap = {
    happy: 'Vui vẻ, thoải mái',
    calm: 'Bình thường',
    tired: 'Hơi mệt mỏi',
    lonely: 'Buồn / Nhớ con cháu',
  };
  const label = labelMap[mood] || 'Bình thường';
  const now = new Date().toISOString();

  const db = getDb();
  const entry = {
    id: generateId('mood'),
    elderlyId: elderly.id,
    mood,
    label,
    note: String(note || '').trim(),
    createdAt: now,
  };
  db.moodLogs.unshift(entry);

  let createdAlert = null;
  if (mood === 'lonely' || mood === 'tired') {
    createdAlert = {
      id: generateId('alt'),
      elderlyId: elderly.id,
      title: `Tín hiệu tinh thần: ${label}`,
      description: entry.note || `${elderly.fullName} chia sẻ hôm nay cảm thấy "${label}". Gợi ý người thân gọi điện hỏi thăm.`,
      domain: 'Tinh thần - xã hội',
      riskLevel: 'medium',
      source: 'mood_screening',
      status: 'open',
      humanInTheLoopRequired: true,
      structuredJson: {
        intent: 'social_wellbeing_signal',
        domain: 'Tinh thần - xã hội',
        risk_level: 'medium',
        confidence: 0.9,
        action_required: 'encourage_family_phone_call',
        source_citation: 'Tín hiệu sàng lọc tinh thần An Lão AI',
        human_in_the_loop_required: true,
        safety_disclaimer: 'AI không thay thế quan hệ người - người. Tín hiệu chỉ nhắc người thân quan tâm hỏi thăm kịp thời.',
        spoken_reply_vi: 'Cảm ơn bác đã chia sẻ cùng con nhé! Con đã nhắn nhẹ cho người thân để tối nay gọi nói chuyện với bác cho vui ạ.',
      },
      createdAt: now,
      handledBy: null,
      handledNote: null,
      handledAt: null,
    };
    db.alerts.unshift(createdAlert);
  }

  saveDb();
  broadcastToFamily(elderly.caregiverId, 'wellness:updated', { elderlyId: elderly.id, mood: entry });
  if (createdAlert) {
    broadcastToFamily(elderly.caregiverId, 'alert:created', { alert: createdAlert, elderlyId: elderly.id });
  }

  res.status(201).json({ entry, alert: createdAlert });
});

// Log simulated family video call / club connection
router.post('/social-call', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { target = 'Người thân' } = req.body || {};
  const db = getDb();
  const alert = {
    id: generateId('alt'),
    elderlyId: elderly.id,
    title: `Kết nối xã hội: ${target}`,
    description: `${elderly.fullName} vừa mở kết nối trò chuyện / lịch hoạt động với ${target}.`,
    domain: 'Tinh thần - xã hội',
    riskLevel: 'low',
    source: 'social',
    status: 'resolved',
    humanInTheLoopRequired: false,
    structuredJson: {
      intent: 'social_connection_action',
      domain: 'Tinh thần - xã hội',
      risk_level: 'low',
      confidence: 1.0,
      action_required: 'none',
      source_citation: 'Nhật ký kết nối gia đình & CLB An Lão AI',
      human_in_the_loop_required: false,
      safety_disclaimer: 'Khuyến khích duy trì kết nối người - người thường xuyên.',
      spoken_reply_vi: `Con đang kết nối bác tới ${target} ạ!`,
    },
    createdAt: new Date().toISOString(),
    handledBy: 'Hệ thống',
    handledNote: 'Ghi nhận tương tác xã hội tích cực',
    handledAt: new Date().toISOString(),
  };
  db.alerts.unshift(alert);
  saveDb();
  broadcastToFamily(elderly.caregiverId, 'wellness:updated', { elderlyId: elderly.id });
  res.json({ ok: true, alert });
});

export default router;
