import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  ShieldCheck,
  Bot,
  Sparkles,
  ImagePlus,
  ThumbsUp,
  ThumbsDown,
  ExternalLink,
  UserCheck,
  Zap,
  Clock,
  CheckCircle2,
  CalendarPlus,
  Undo2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api/client.js';
import { useSpeech } from '../../hooks/useSpeech.js';
import { useToast } from '../../components/Toast.jsx';
import { RiskBadge } from '../../components/RiskBadge.jsx';

const ragHitsOrEmpty = (hits) => (Array.isArray(hits) ? hits : []);

const SUGGESTIONS = [
  'Bác vừa uống thuốc tiểu đường trưa rồi',
  'Đặt lịch ngày mai lúc 8 giờ 30 tái khám tim mạch',
  'Thời tiết hôm nay thế nào, nói chuyện vui với bác nhé',
  'Cho bác hỏi đi khám BHYT đúng tuyến cần mang giấy tờ gì?',
];

const PROACTIVE_TOPICS = [
  'Chào bác! Hôm nay trời mát hay nắng ạ? Bác đã ra ngoài hít thở không khí chưa?',
  'Bác ơi, hôm nay bác ăn món gì ngon thế? Kể cho con nghe với nhé!',
  'Bác ơi, tối qua bác ngủ có ngon không? Sáng nay bác có thấy khỏe khoắn hơn chưa ạ?',
  'Hôm nay bác có xem bộ phim hay nghe bản nhạc nào thích không? Bác kể con nghe đi!',
];

export function ElderlyAssistant() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState({ geminiConfigured: false, geminiModel: '' });
  const fileInputRef = useRef(null);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'ai',
      text: 'Dạ chào bác! Bác bấm nút micro tròn để nói chuyện, chụp ảnh đơn thuốc / giấy BHYT để con đọc giúp, hoặc chọn câu hỏi gợi ý bên dưới nhé!',
      meta: {
        domain: 'An Lão AI',
        source_citation: 'Kho tri thức chính thống RAG + Hướng dẫn nội bộ',
        safety_disclaimer: 'Trợ lý hỗ trợ thông tin & nhắc nhở; không thay thế chẩn đoán bác sĩ.',
        risk_level: 'low',
      },
      ragHits: [],
    },
  ]);

  const { supported, isListening, isSpeaking, interimText, startListening, stopListening, speak, speakSlow, stopSpeaking } = useSpeech();
  const { showToast } = useToast();

  useEffect(() => {
    apiFetch('/api/health')
      .then((h) => setAiStatus({ geminiConfigured: h.geminiConfigured, geminiModel: h.geminiModel }))
      .catch(() => {});

    apiFetch('/api/ai/interactions')
      .then((res) => {
        if (res.interactions?.length > 0) {
          const hist = [...res.interactions]
            .reverse()
            .slice(-6)
            .flatMap((i) => [
              { id: `${i.id}_u`, role: 'user', text: i.userMessage },
              {
                id: i.id,
                interactionId: i.id,
                role: 'ai',
                text: i.aiReply,
                meta: i.structuredJson,
                ragHits: i.ragHits || [],
                extractedHealthSummary: i.extractedHealthSummary || null,
                provider: i.provider,
                model: i.model,
                latencyMs: i.latencyMs,
                feedback: i.feedback,
              },
            ]);
          setMessages((prev) => [prev[0], ...hist]);
        }
      })
      .catch(() => {});
  }, []);

  const sendMessage = async (textOverride, channel = 'text') => {
    const text = String(textOverride ?? input).trim();
    if (!text) return;
    setInput('');
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text }]);
    setLoading(true);
    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        body: { message: text, channel },
      });
      const aiMsg = {
        id: res.interaction?.id || `a_${Date.now()}`,
        interactionId: res.interaction?.id,
        role: 'ai',
        text: res.structured.spoken_reply_vi,
        meta: res.structured,
        ragHits: res.ragHits || [],
        executedAction: res.executedAction || null,
        extractedHealthSummary: res.extractedHealth?.summaryText || null,
        undone: false,
        provider: res.provider,
        model: res.model,
        latencyMs: res.latencyMs,
        feedback: null,
      };
      setMessages((prev) => [...prev, aiMsg]);
      speak(res.structured.spoken_reply_vi);
      if (res.executedAction?.type === 'medication_marked_taken') {
        showToast('Đã đánh dấu uống thuốc và báo cho người thân!', 'success');
      } else if (res.executedAction?.type === 'calendar_event_created') {
        showToast('Đã đặt lịch hẹn mới thành công!', 'success');
      } else if (res.executedAction?.type === 'calendar_event_updated') {
        showToast('Đã cập nhật lịch hẹn thành công!', 'success');
      } else if (res.alert && (res.structured.risk_level === 'high' || res.structured.risk_level === 'critical')) {
        showToast('Con đã gửi thông báo cho người thân để quan tâm bác kịp thời ạ!', 'warning');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result;
      setMessages((prev) => [
        ...prev,
        { id: `u_img_${Date.now()}`, role: 'user', text: `[Đã gửi ảnh] ${file.name} — Con đọc giúp bác nhé!`, imagePreview: base64 },
      ]);
      setLoading(true);
      try {
        const res = await apiFetch('/api/ai/analyze-image', {
          method: 'POST',
          body: { imageBase64: base64, mimeType: file.type || 'image/jpeg', mode: 'prescription' },
        });
        setMessages((prev) => [
          ...prev,
          {
            id: res.interaction?.id || `a_${Date.now()}`,
            interactionId: res.interaction?.id,
            role: 'ai',
            text: res.structured.spoken_reply_vi,
            meta: res.structured,
            ragHits: res.ragHits || [],
            provider: res.provider,
            model: res.model,
            latencyMs: res.latencyMs,
            feedback: null,
          },
        ]);
        speak(res.structured.spoken_reply_vi);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const sendFeedback = async (msgId, rating) => {
    try {
      await apiFetch('/api/ai/feedback', {
        method: 'POST',
        body: { interactionId: msgId, rating },
      });
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, feedback: rating } : m)));
      showToast(
        rating === 'up' ? 'Cảm ơn bác! Con vui vì trả lời dễ hiểu ạ.' : 'Cảm ơn bác góp ý! Con sẽ diễn đạt ngắn gọn hơn.',
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const requestHumanHandoff = async (topic) => {
    try {
      await apiFetch('/api/rag/request-support', {
        method: 'POST',
        body: { topic: topic.slice(0, 80), details: topic },
      });
      showToast('Con đã chuyển yêu cầu nhờ người thân / cán bộ hỗ trợ bác rồi ạ!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUndoAction = async (msg) => {
    const act = msg.executedAction;
    if (!act) return;
    try {
      const payload =
        act.type === 'medication_marked_taken'
          ? {
              type: act.type,
              medicationIds: (act.medications || []).map((m) => m.id),
              date: act.date,
            }
          : act.type === 'calendar_event_updated'
            ? {
                type: act.type,
                previousEvent: act.previousEvent,
              }
            : {
                type: act.type,
                eventId: act.event?.id,
              };
      const res = await apiFetch('/api/ai/voice-action/undo', {
        method: 'POST',
        body: payload,
      });
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, undone: true } : m)));
      showToast(res.message || 'Đã hoàn tác thành công!', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleStartSmallTalk = () => {
    const starter = PROACTIVE_TOPICS[Math.floor(Math.random() * PROACTIVE_TOPICS.length)];
    setMessages((prev) => [
      ...prev,
      {
        id: `proactive_${Date.now()}`,
        role: 'ai',
        text: starter,
        meta: { risk_level: 'low' },
        ragHits: [],
      },
    ]);
    speak(starter);
  };

  const handleMicToggle = () => {
    if (isListening) stopListening();
    else {
      startListening(
        (transcript) => sendMessage(transcript, 'voice'),
        (errMsg) => showToast(errMsg, 'warning')
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-sage-200 shadow-sm">
        <div className="flex flex-col md:flex-row items-center gap-6">
          {/* Voice Mic Button */}
          <div className="flex flex-col items-center shrink-0">
            <button
              type="button"
              onClick={handleMicToggle}
              className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-sage-600 hover:bg-sage-700 text-white shadow-xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                isListening ? 'mic-listening' : ''
              }`}
            >
              {isListening ? <MicOff className="w-11 h-11" /> : <Mic className="w-11 h-11" />}
              <span className="text-sm font-extrabold">{isListening ? 'Đang nghe' : 'Bấm để nói'}</span>
            </button>
            <p className="text-xs sm:text-sm text-sage-700 font-semibold mt-3 text-center max-w-[210px]">
              {supported
                ? isListening
                  ? interimText
                    ? `Đang nghe: "${interimText}"`
                    : 'Bác cứ nói chậm rãi... (chờ 3.5 giây sau khi nói xong)'
                  : 'Sẵn sàng lắng nghe tiếng Việt'
                : 'Trình duyệt chưa hỗ trợ micro — bác gõ chữ nhé'}
            </p>
          </div>

          <div className="flex-1 w-full space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-sage-900 flex items-center gap-2">
                  <Sparkles className="w-7 h-7 text-sage-600" /> Trợ lý Giọng nói An Lão AI
                </h2>
                <p className="text-sm sm:text-base text-gray-600 mt-1">
                  Tích hợp kho tri thức chuẩn <strong>RAG</strong>, ghi nhớ ngữ cảnh & đọc ảnh đơn thuốc/BHYT.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border ${
                  aiStatus.geminiConfigured
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {aiStatus.geminiConfigured ? `Gemini Live (${aiStatus.geminiModel})` : 'Offline Demo Engine'}
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Gõ câu hỏi của bác tại đây..."
                className="flex-1 text-lg px-5 py-4 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleImageUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                title="Chụp hoặc tải ảnh đơn thuốc / giấy BHYT"
                className="px-4 py-4 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border-2 border-amber-200 font-bold text-base flex items-center justify-center gap-2 shrink-0"
              >
                <ImagePlus className="w-5 h-5" />
                <span className="sm:hidden lg:inline">Đọc ảnh</span>
              </button>
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-7 py-4 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-lg shadow flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Send className="w-5 h-5" />
                <span>Gửi</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleStartSmallTalk}
                className="text-left text-sm font-extrabold px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 transition"
              >
                AI bắt chuyện với bác
              </button>
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => sendMessage(s, 'quick_prompt')}
                  className="text-left text-sm font-semibold px-3.5 py-2 rounded-xl bg-sage-50 hover:bg-sage-100 text-sage-800 border border-sage-200 transition"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Conversation History */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-sage-100 shadow-sm space-y-4">
        <h3 className="text-lg font-extrabold text-gray-800">Cuộc trò chuyện</h3>
        <div className="space-y-4 max-h-[560px] overflow-y-auto pr-1">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-3xl rounded-3xl p-5 ${
                  msg.role === 'user'
                    ? 'bg-sage-600 text-white rounded-br-md'
                    : 'bg-sage-50 text-gray-900 border border-sage-200 rounded-bl-md'
                }`}
              >
                {msg.imagePreview && (
                  <img
                    src={msg.imagePreview}
                    alt="Ảnh người dùng gửi"
                    className="max-h-48 rounded-2xl mb-3 border border-white/30"
                  />
                )}

                {msg.role === 'ai' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-sage-700">
                        <Bot className="w-4 h-4" /> An Lão AI
                      </span>
                      {msg.provider && (
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            msg.provider === 'gemini'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-gray-200 text-gray-700'
                          }`}
                        >
                          {msg.provider === 'gemini' ? 'Gemini Live' : 'Offline Fallback'}
                        </span>
                      )}
                      {typeof msg.latencyMs === 'number' && msg.latencyMs > 0 && (
                        <span className="text-[11px] text-gray-500 inline-flex items-center gap-0.5">
                          <Clock className="w-3 h-3" /> {msg.latencyMs}ms
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {msg.meta?.review_status === 'NEEDS_HUMAN_REVIEW' && (
                        <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                          Cần người kiểm tra lại
                        </span>
                      )}
                      {msg.meta?.risk_level && <RiskBadge level={msg.meta.risk_level} />}
                      {isSpeaking && (
                        <button
                          type="button"
                          onClick={stopSpeaking}
                          className="px-3 py-1 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1"
                        >
                          Dừng đọc
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => speakSlow(msg.text)}
                        className="px-3 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-1"
                      >
                        Chậm hơn
                      </button>
                      <button
                        type="button"
                        onClick={() => speak(msg.text)}
                        className="px-3 py-1 rounded-xl bg-white hover:bg-sage-100 border border-sage-200 text-sage-700 text-xs font-bold flex items-center gap-1"
                      >
                        <Volume2 className="w-4 h-4" /> Đọc to
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-lg leading-relaxed font-medium">{msg.text}</p>

                {/* Auto-extracted health journal chip */}
                {msg.role === 'ai' && msg.extractedHealthSummary && (
                  <div className="mt-3 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      Con đã tự ghi vào <strong>Nhật ký sức khỏe</strong> gửi người thân: {msg.extractedHealthSummary}
                    </span>
                  </div>
                )}

                {/* Executed Voice Action Card (Medication marked / Calendar scheduled) */}
                {msg.role === 'ai' && msg.executedAction && (
                  <div
                    className={`mt-3 p-4 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      msg.undone
                        ? 'bg-gray-100 border-gray-300 text-gray-500'
                        : msg.executedAction.type === 'medication_marked_taken'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : 'bg-blue-50 border-blue-300 text-blue-950'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {msg.executedAction.type === 'medication_marked_taken' ? (
                        <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <CalendarPlus className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
                      )}
                      <div className="text-sm">
                        <p className="font-extrabold">
                          {msg.undone
                            ? 'Đã hoàn tác thao tác này'
                            : msg.executedAction.type === 'medication_marked_taken'
                              ? 'Đã cập nhật lịch thuốc hôm nay'
                              : msg.executedAction.type === 'calendar_event_updated'
                                ? 'Đã sửa lịch hẹn'
                                : 'Đã thêm vào Lịch của bác'}
                        </p>
                        {msg.executedAction.type === 'medication_marked_taken' ? (
                          <p className="text-xs mt-0.5">
                            {(msg.executedAction.medications || []).map((m) => `${m.time} — ${m.name}`).join(', ')}
                          </p>
                        ) : (
                          <p className="text-xs mt-0.5">
                            {msg.executedAction.event?.title} •{' '}
                            {msg.executedAction.event?.date?.split('-').reverse().join('/')} lúc{' '}
                            {msg.executedAction.event?.time}
                            {msg.executedAction.event?.location ? ` (${msg.executedAction.event.location})` : ''}
                          </p>
                        )}
                      </div>
                    </div>
                    {!msg.undone && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          to={
                            msg.executedAction.type === 'medication_marked_taken'
                              ? '/elderly/medications'
                              : '/elderly/calendar'
                          }
                          className="px-3 py-1.5 rounded-xl bg-white border border-gray-300 text-gray-800 text-xs font-bold hover:bg-gray-50"
                        >
                          Xem ngay
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleUndoAction(msg)}
                          className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-red-700 text-xs font-bold hover:bg-red-50 flex items-center gap-1"
                        >
                          <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* RAG Official Citations */}
                {msg.role === 'ai' && msg.ragHits?.length > 0 && (
                  <div className="mt-3 p-3 rounded-2xl bg-white border border-sage-200 space-y-2">
                    <p className="text-xs font-extrabold text-sage-800 uppercase tracking-wide">
                      Nguồn chính thống đối chiếu (RAG):
                    </p>
                    {ragHitsOrEmpty(msg.ragHits).map((hit) => (
                      <div key={hit.id} className="text-xs text-gray-700 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>{hit.sourceName}</strong> — {hit.title}
                          {hit.effective_date && (
                            <span className="ml-1.5 text-[10px] text-gray-500">(Hiệu lực: {hit.effective_date})</span>
                          )}
                        </span>
                        {hit.officialUrl && (
                          <a
                            href={hit.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 font-bold hover:underline"
                          >
                            Xem nguồn <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {msg.role === 'ai' && msg.meta && (
                  <div className="mt-3 pt-3 border-t border-sage-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                    <span className="inline-flex items-center gap-1 italic flex-1 min-w-[200px]">
                      <ShieldCheck className="w-3.5 h-3.5 text-sage-600 shrink-0" />
                      {msg.meta.safety_disclaimer}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {msg.interactionId && (
                        <>
                          <button
                            type="button"
                            onClick={() => sendFeedback(msg.interactionId, 'up')}
                            title="Câu trả lời dễ hiểu"
                            className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 ${
                              msg.feedback === 'up'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-gray-700 border-gray-200 hover:bg-emerald-50'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" /> Dễ hiểu
                          </button>
                          <button
                            type="button"
                            onClick={() => sendFeedback(msg.interactionId, 'down')}
                            title="Khó hiểu"
                            className={`px-2 py-1 rounded-lg border font-bold inline-flex items-center gap-1 ${
                              msg.feedback === 'down'
                                ? 'bg-red-600 text-white border-red-600'
                                : 'bg-white text-gray-700 border-gray-200 hover:bg-red-50'
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {msg.meta?.human_in_the_loop_required && (
                        <button
                          type="button"
                          onClick={() => requestHumanHandoff(msg.text)}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold inline-flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Nhờ người hỗ trợ
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-sage-50 border border-sage-200 rounded-3xl px-5 py-4 text-sage-700 font-semibold">
                Con đang tra cứu & suy nghĩ trả lời cho bác ạ...
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
