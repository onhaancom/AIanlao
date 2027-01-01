import React, { useCallback, useEffect, useState } from 'react';
import { Smile, Brain, Video, Users, CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../components/Toast.jsx';

const MOODS = [
  { id: 'happy', label: 'Vui vẻ, thoải mái', emoji: '😊', cls: 'bg-emerald-50 border-emerald-200 hover:border-emerald-500 text-emerald-900' },
  { id: 'calm', label: 'Bình thường', emoji: '😌', cls: 'bg-sky-50 border-sky-200 hover:border-sky-500 text-sky-900' },
  { id: 'tired', label: 'Hơi mệt mỏi', emoji: '😔', cls: 'bg-amber-50 border-amber-200 hover:border-amber-500 text-amber-900' },
  { id: 'lonely', label: 'Buồn / Nhớ con cháu', emoji: '🥺', cls: 'bg-rose-50 border-rose-200 hover:border-rose-500 text-rose-900' },
];

export function ElderlyWellness() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [quizzes, setQuizzes] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selected, setSelected] = useState('');
  const [quizResult, setQuizResult] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [moodNote, setMoodNote] = useState('');
  const [savingMood, setSavingMood] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await apiFetch('/api/wellness/quizzes');
      setQuizzes(res.quizzes || []);
      setAttempts(res.attempts || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentQuiz = quizzes[currentIdx];

  const submitQuizAnswer = async (answer) => {
    if (!currentQuiz) return;
    setSelected(answer);
    try {
      const res = await apiFetch('/api/wellness/quizzes/submit', {
        method: 'POST',
        body: { quizId: currentQuiz.id, selectedAnswer: answer },
      });
      setQuizResult(res);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const nextQuiz = () => {
    setSelected('');
    setQuizResult(null);
    setCurrentIdx((i) => (i + 1) % quizzes.length);
  };

  const logMood = async (moodId) => {
    setSavingMood(true);
    try {
      const res = await apiFetch('/api/wellness/moods', {
        method: 'POST',
        body: { mood: moodId, note: moodNote },
      });
      setMoodNote('');
      showToast(
        res.alert
          ? 'Cảm ơn bác đã chia sẻ! Con đã nhắn nhẹ cho người thân để tối nay gọi thăm bác ạ.'
          : 'Cảm ơn bác đã chia sẻ cảm xúc hôm nay!',
        'success',
        4500
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingMood(false);
    }
  };

  const triggerCall = async (target) => {
    try {
      await apiFetch('/api/wellness/social-call', { method: 'POST', body: { target } });
      showToast(`Đang mô phỏng cuộc gọi video tới ${target}...`, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Cognitive Quiz */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-7 border border-sage-100 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <Brain className="w-7 h-7 text-amber-600" /> Bài tập luyện trí nhớ hôm nay
            </h2>
            {quizzes.length > 0 && (
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 font-bold text-xs">
                Câu {currentIdx + 1} / {quizzes.length}
              </span>
            )}
          </div>

          {currentQuiz ? (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800 mb-1">
                  {currentQuiz.category}
                </p>
                <p className="text-xl sm:text-2xl font-extrabold text-gray-900 leading-snug">
                  {currentQuiz.question}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuiz.options.map((opt) => {
                  const isPicked = selected === opt;
                  let cls = 'bg-cream border-sage-200 hover:border-sage-500 text-gray-800';
                  if (quizResult) {
                    if (opt === quizResult.correctAnswer) {
                      cls = 'bg-emerald-50 border-emerald-500 text-emerald-900';
                    } else if (isPicked && !quizResult.isCorrect) {
                      cls = 'bg-red-50 border-red-400 text-red-900';
                    } else {
                      cls = 'bg-gray-50 border-gray-200 text-gray-400';
                    }
                  }
                  return (
                    <button
                      key={opt}
                      disabled={Boolean(quizResult)}
                      onClick={() => submitQuizAnswer(opt)}
                      className={`p-4 rounded-2xl border-2 text-left text-lg font-bold transition ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {quizResult && (
                <div
                  className={`p-4 rounded-2xl border flex items-start gap-3 ${
                    quizResult.isCorrect
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {quizResult.isCorrect ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <p className="font-extrabold text-lg">
                      {quizResult.isCorrect ? 'Bác trả lời giỏi quá!' : `Gần đúng rồi ạ! Đáp án là "${quizResult.correctAnswer}".`}
                    </p>
                    <p className="text-base mt-1">{quizResult.explanation}</p>
                    <button
                      onClick={nextQuiz}
                      className="mt-3 px-5 py-2.5 rounded-xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm"
                    >
                      Câu đố tiếp theo
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-gray-500">Đang tải câu đố...</p>
          )}

          {attempts.length > 0 && (
            <div className="mt-6 pt-4 border-t border-gray-100 text-sm text-gray-600 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>
                Bác đã hoàn thành <strong>{attempts.length}</strong> lượt luyện tập trí nhớ. Giữ vững tinh thần nhé bác!
              </span>
            </div>
          )}
        </div>

        {/* Social Connection */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
            <h2 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2 mb-2">
              <Video className="w-7 h-7 text-sage-600" /> Kết nối Gia đình & CLB
            </h2>
            <p className="text-sm text-gray-600 mb-4">
              AI chỉ đồng hành, không thể thay thế tiếng cười và tình cảm của con cháu. Bác gọi nói chuyện với người thân thường xuyên nhé!
            </p>
            <div className="space-y-3">
              <button
                onClick={() => triggerCall(user?.emergencyContact?.name || 'Người thân')}
                className="w-full py-4 px-5 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-extrabold text-lg shadow flex items-center justify-center gap-2.5 transition"
              >
                <Video className="w-6 h-6" /> Gọi video cho {user?.emergencyContact?.name || 'Người thân'}
              </button>
              <button
                onClick={() => triggerCall('CLB Người cao tuổi Phường Tân Lợi')}
                className="w-full py-4 px-5 rounded-2xl bg-sage-100 hover:bg-sage-200 text-sage-900 font-bold text-lg flex items-center justify-center gap-2.5 transition"
              >
                <Users className="w-6 h-6" /> Kết nối CLB Người cao tuổi
              </button>
            </div>
          </div>

          {/* Mood Check-in */}
          <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
            <h3 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-2">
              <Smile className="w-6 h-6 text-amber-500" /> Hôm nay bác thấy thế nào?
            </h3>
            <input
              type="text"
              value={moodNote}
              onChange={(e) => setMoodNote(e.target.value)}
              placeholder="Ghi thêm vài lời nếu bác muốn chia sẻ..."
              className="w-full px-4 py-3 rounded-xl border border-sage-200 bg-cream mb-3 text-base focus:outline-none focus:border-sage-500"
            />
            <div className="grid grid-cols-2 gap-3">
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  disabled={savingMood}
                  onClick={() => logMood(m.id)}
                  className={`p-3.5 rounded-2xl border-2 text-center transition active:scale-95 ${m.cls}`}
                >
                  <div className="text-3xl mb-1">{m.emoji}</div>
                  <div className="text-sm font-bold leading-tight">{m.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
