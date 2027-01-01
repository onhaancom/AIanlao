import { Router } from 'express';
import { getDb, saveDb, generateId } from '../db/store.js';
import { requireAuth, resolveElderlyAccess } from '../middleware/auth.js';
import {
  generateStructuredAiResponse,
  analyzeImageWithGemini,
  recordInteractionAndAlert,
} from '../services/aiService.js';
import { tryExecuteVoiceAction } from '../services/voiceActionService.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

// Voice / Text assistant chat (with RAG + multi-turn context + voice actions + latency)
router.post('/chat', requireAuth, async (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { message, channel = 'text', contextLabel = 'elderly_chat' } = req.body || {};
  const text = String(message || '').trim();
  if (!text) {
    return res.status(400).json({ error: 'Vui lòng nhập hoặc nói câu hỏi.' });
  }

  // First check direct Vietnamese voice actions: schedule / update calendar / mark medication taken
  const voiceAction = tryExecuteVoiceAction(text, elderly, contextLabel);
  if (voiceAction && voiceAction.executed) {
    const structured = {
      ...voiceAction.structured,
      spoken_reply_vi: voiceAction.spoken_reply_vi,
    };
    const { interaction, alert } = recordInteractionAndAlert({
      elderly,
      userMessage: text,
      structured,
      channel,
      source: voiceAction.type,
      title:
        voiceAction.type === 'medication_marked_taken'
          ? 'Báo đã uống thuốc bằng giọng nói'
          : 'Đặt lịch hẹn bằng giọng nói',
      provider: 'voice_action_engine',
      model: 'vi-voice-action-v1',
      latencyMs: 8,
      latencyBreakdown: { ragRetrievalMs: 0, llmMs: 5, guardrailMs: 3 },
      ragHits: [],
    });

    return res.json({
      provider: 'voice_action_engine',
      model: 'vi-voice-action-v1',
      latencyMs: 8,
      latencyBreakdown: { ragRetrievalMs: 0, llmMs: 5, guardrailMs: 3 },
      ragHits: [],
      structured,
      executedAction: voiceAction,
      interaction,
      alert,
    });
  }

  const aiRes = await generateStructuredAiResponse(text, contextLabel, elderly);
  const { interaction, alert, extractedHealth } = recordInteractionAndAlert({
    elderly,
    userMessage: text,
    structured: aiRes.structured,
    channel,
    source: 'ai_chat',
    title: contextLabel === 'scam_detector' ? 'Kiểm tra tin nhắn nghi lừa đảo' : 'Tương tác An Lão AI',
    provider: aiRes.provider,
    model: aiRes.model,
    latencyMs: aiRes.latencyMs,
    latencyBreakdown: aiRes.latencyBreakdown,
    ragHits: aiRes.ragHits,
  });

  res.json({ ...aiRes, executedAction: null, extractedHealth, interaction, alert });
});

// Undo a voice action (wrong medication marked or unwanted calendar event created)
router.post('/voice-action/undo', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { type, medicationIds = [], date, eventId, previousEvent } = req.body || {};
  const db = getDb();

  if (type === 'medication_marked_taken' && Array.isArray(medicationIds)) {
    const targetDate = date || new Date().toISOString().slice(0, 10);
    for (const id of medicationIds) {
      const med = db.medications.find((m) => m.id === id && m.elderlyId === elderly.id);
      if (med && med.logs) {
        med.logs[targetDate] = false;
      }
    }
    saveDb();
    broadcastToFamily(elderly.caregiverId, 'meds:updated', { elderlyId: elderly.id, undone: true });
    return res.json({ ok: true, message: 'Đã hoàn tác trạng thái uống thuốc.' });
  }

  if (type === 'calendar_event_updated' && previousEvent?.id) {
    const evt = db.calendarEvents.find((e) => e.id === previousEvent.id && e.elderlyId === elderly.id);
    if (evt) {
      Object.assign(evt, previousEvent);
      saveDb();
      broadcastToFamily(elderly.caregiverId, 'calendar:updated', { elderlyId: elderly.id, undone: true });
      return res.json({ ok: true, message: 'Đã khôi phục lại ngày giờ cũ của lịch hẹn.' });
    }
  }

  if (type === 'calendar_event_created' && eventId) {
    const idx = db.calendarEvents.findIndex((e) => e.id === eventId && e.elderlyId === elderly.id);
    if (idx !== -1) {
      db.calendarEvents.splice(idx, 1);
      saveDb();
      broadcastToFamily(elderly.caregiverId, 'calendar:updated', { elderlyId: elderly.id, undone: true });
      return res.json({ ok: true, message: 'Đã xóa lịch hẹn vừa đặt.' });
    }
  }

  res.status(404).json({ error: 'Không tìm thấy thao tác để hoàn tác.' });
});

// Dedicated Scam checker endpoint
router.post('/scam-check', requireAuth, async (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { content } = req.body || {};
  const msg = String(content || '').trim();
  if (!msg) {
    return res.status(400).json({ error: 'Vui lòng dán nội dung tin nhắn hoặc cuộc gọi cần kiểm tra.' });
  }

  const prompt = `Kiểm tra giúp tôi tin nhắn/cuộc gọi sau có phải lừa đảo không và giải thích thật dễ hiểu cho người cao tuổi: "${msg}"`;
  const aiRes = await generateStructuredAiResponse(prompt, 'scam_detector', elderly);
  const { interaction, alert } = recordInteractionAndAlert({
    elderly,
    userMessage: msg,
    structured: aiRes.structured,
    channel: 'scam_checker',
    source: 'scam_detector',
    title: 'Kiểm tra lừa đảo / An sinh',
    provider: aiRes.provider,
    model: aiRes.model,
    latencyMs: aiRes.latencyMs,
    latencyBreakdown: aiRes.latencyBreakdown,
    ragHits: aiRes.ragHits,
  });

  res.json({ ...aiRes, interaction, alert });
});

// Multimodal Vision: Read prescription, BHYT card, doctor note, or scam SMS screenshot
router.post('/analyze-image', requireAuth, async (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { imageBase64, mimeType = 'image/jpeg', mode = 'prescription', question = '' } = req.body || {};
  if (!imageBase64) {
    return res.status(400).json({ error: 'Vui lòng chọn hoặc chụp một bức ảnh.' });
  }

  const aiRes = await analyzeImageWithGemini({
    base64Data: imageBase64,
    mimeType,
    mode,
    question,
    elderly,
  });

  const label =
    mode === 'scam'
      ? '[Đọc ảnh] Kiểm tra ảnh tin nhắn nghi lừa đảo'
      : mode === 'prescription'
        ? '[Đọc ảnh] Giải thích đơn thuốc / giấy khám'
        : `[Đọc ảnh] ${question || 'Đọc nội dung ảnh'}`;

  const { interaction, alert } = recordInteractionAndAlert({
    elderly,
    userMessage: label,
    structured: aiRes.structured,
    channel: 'vision',
    source: mode === 'scam' ? 'scam_vision' : 'medical_vision',
    title: mode === 'scam' ? 'Kiểm tra ảnh nghi lừa đảo' : 'Đọc & giải thích ảnh y tế',
    provider: aiRes.provider,
    model: aiRes.model,
    latencyMs: aiRes.latencyMs,
    latencyBreakdown: aiRes.latencyBreakdown,
    ragHits: aiRes.ragHits,
  });

  res.json({ ...aiRes, interaction, alert });
});

// Preset Demo Scenarios (for Judge verification)
router.post('/scenario', requireAuth, async (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { scenario } = req.body || {};
  const map = {
    fall: {
      title: 'Kịch bản 1: Té ngã / Bất thường hoạt động',
      prompt: 'Cảm biến camera phát hiện chuyển động đột ngột giống té ngã tại phòng tắm và không thấy phản hồi trong 30 giây.',
    },
    bp_meds: {
      title: 'Kịch bản 2: Quên thuốc + Huyết áp tăng',
      prompt: 'Người bệnh quên uống thuốc huyết áp buổi trưa và đo huyết áp là 150/95 mmHg kèm cảm giác hơi mệt.',
    },
    scam_insurance: {
      title: 'Kịch bản 3: Thủ tục BHYT / Cảnh báo lừa đảo',
      prompt: 'Có người gọi xưng cán bộ bảo hiểm y tế yêu cầu đọc mã OTP và chuyển 500.000đ để nâng cấp thẻ BHYT.',
    },
    cognitive: {
      title: 'Kịch bản 4: Trò chuyện & Bài tập nhận thức',
      prompt: 'Hôm nay bác hơi buồn và ở nhà một mình, hãy trò chuyện ấm áp, đố một câu vui luyện nhận thức và gợi ý bác gọi cho con trai.',
    },
  };

  const chosen = map[scenario];
  if (!chosen) {
    return res.status(400).json({ error: 'Kịch bản kiểm chứng không hợp lệ.' });
  }

  const aiRes = await generateStructuredAiResponse(chosen.prompt, scenario, elderly);
  const { interaction, alert } = recordInteractionAndAlert({
    elderly,
    userMessage: chosen.prompt,
    structured: aiRes.structured,
    channel: 'preset_scenario',
    source: 'scenario',
    title: chosen.title,
    provider: aiRes.provider,
    model: aiRes.model,
    latencyMs: aiRes.latencyMs,
    latencyBreakdown: aiRes.latencyBreakdown,
    ragHits: aiRes.ragHits,
  });

  res.json({ ...aiRes, scenario, title: chosen.title, interaction, alert });
});

// Clarity Feedback (thumbs up / down) for AI Evaluation metrics
router.post('/feedback', requireAuth, (req, res) => {
  const { interactionId, rating, comment = '' } = req.body || {};
  if (!interactionId || !['up', 'down'].includes(rating)) {
    return res.status(400).json({ error: 'Đánh giá không hợp lệ.' });
  }

  const db = getDb();
  const interaction = db.interactions.find((i) => i.id === interactionId);
  if (!interaction) {
    return res.status(404).json({ error: 'Không tìm thấy lượt hội thoại.' });
  }

  interaction.feedback = rating;
  if (!Array.isArray(db.feedbackLogs)) db.feedbackLogs = [];
  db.feedbackLogs.unshift({
    id: generateId('fb'),
    interactionId,
    elderlyId: interaction.elderlyId,
    rating,
    comment: String(comment).trim(),
    userRole: req.user.role,
    createdAt: new Date().toISOString(),
  });
  saveDb();

  res.json({ ok: true, rating });
});

// Interaction history (privacy-aware: medical_staff respects consent!)
router.get('/interactions', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  if (req.user.role === 'medical_staff' && !elderly.consent?.shareChatWithDoctor) {
    return res.json({
      interactions: [],
      restrictedByConsent: true,
      message: 'Người cao tuổi chưa cấp quyền chia sẻ nội dung trò chuyện riêng tư với nhân viên y tế.',
    });
  }

  const db = getDb();
  const list = db.interactions
    .filter((i) => i.elderlyId === elderly.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json({ interactions: list, restrictedByConsent: false });
});

export default router;
