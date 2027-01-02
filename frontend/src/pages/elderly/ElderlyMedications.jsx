import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pill, CheckCircle2, HeartPulse, PlusCircle, AlertTriangle, Mic, MicOff, NotebookPen, CalendarDays, BellRing } from 'lucide-react';
import { apiFetch, enqueueOfflineAction } from '../../api/client.js';
import { useSpeech } from '../../hooks/useSpeech.js';
import { useToast } from '../../components/Toast.jsx';

const SYMPTOM_OPTIONS = ['Bình thường', 'Mệt mỏi', 'Chóng mặt', 'Đau khớp', 'Mất ngủ', 'Đau đầu', 'Khó thở'];
const SLEEP_OPTIONS = ['Ngủ ngon', 'Bình thường', 'Khó ngủ'];

const SESSION_META = {
  morning: { label: 'Buổi sáng', cls: 'bg-amber-50 border-amber-200 text-amber-900' },
  noon: { label: 'Buổi trưa', cls: 'bg-sky-50 border-sky-200 text-sky-900' },
  evening: { label: 'Buổi tối', cls: 'bg-indigo-50 border-indigo-200 text-indigo-900' },
};

export function ElderlyMedications() {
  const [meds, setMeds] = useState([]);
  const [summary, setSummary] = useState({ total: 0, taken: 0, rate: 0 });
  const [vitals, setVitals] = useState([]);
  const [dailyJournal, setDailyJournal] = useState([]);
  const [journalForm, setJournalForm] = useState({ symptoms: ['Bình thường'], sleepQuality: 'Ngủ ngon', painLevel: 0, note: '' });
  const [savingJournal, setSavingJournal] = useState(false);
  const [form, setForm] = useState({ systolic: '', diastolic: '', heartRate: '', bloodSugar: '', note: '' });
  const [reminderDemo, setReminderDemo] = useState(null); // { step: 1|2|3, med, secondsLeft }
  const [saving, setSaving] = useState(false);
  const [lastAdvice, setLastAdvice] = useState(null);
  const { showToast } = useToast();
  const { isListening, interimText, startListening, stopListening, speak } = useSpeech();

  const handleVoiceMedReport = () => {
    if (isListening) {
      stopListening();
      return;
    }
    startListening(
      async (transcript) => {
        try {
          const res = await apiFetch('/api/ai/chat', {
            method: 'POST',
            body: { message: transcript, channel: 'voice' },
          });
          speak(res.structured.spoken_reply_vi);
          await loadAll();
          showToast(res.structured.spoken_reply_vi, res.executedAction?.executed ? 'success' : 'info', 5000);
        } catch (err) {
          showToast(err.message, 'error');
        }
      },
      (errMsg) => showToast(errMsg, 'warning')
    );
  };

  const loadAll = useCallback(async () => {
    try {
      const [mRes, vRes, jRes] = await Promise.all([
        apiFetch('/api/medications'),
        apiFetch('/api/vitals'),
        apiFetch('/api/journal').catch(() => ({ dailySummary: [] })),
      ]);
      setMeds(mRes.medications || []);
      setSummary(mRes.summary || { total: 0, taken: 0, rate: 0 });
      setVitals(vRes.vitals || []);
      setDailyJournal(jRes.dailySummary || []);
    } catch (err) {
      if (!navigator.onLine || err.name === 'TypeError') {
        enqueueOfflineAction(`/api/medications/${med.id}/toggle`, 'POST', { taken: !med.taken });
        setMeds((prev) => prev.map((m) => (m.id === med.id ? { ...m, taken: !med.taken } : m)));
        showToast('Đang mất mạng — đã lưu tạm xác nhận uống thuốc, sẽ tự đồng bộ khi có mạng!', 'warning', 5000);
      } else {
        showToast(err.message, 'error');
      }
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleMed = async (med) => {
    try {
      await apiFetch(`/api/medications/${med.id}/toggle`, {
        method: 'POST',
        body: { taken: !med.taken },
      });
      await loadAll();
      showToast(!med.taken ? `Bác đã hoàn thành cữ thuốc ${med.name}!` : `Đã bỏ đánh dấu ${med.name}.`, 'success');
    } catch (err) {
      if (!navigator.onLine || err.name === 'TypeError') {
        enqueueOfflineAction(`/api/medications/${med.id}/toggle`, 'POST', { taken: !med.taken });
        setMeds((prev) => prev.map((m) => (m.id === med.id ? { ...m, taken: !med.taken } : m)));
        showToast('Đang mất mạng — đã lưu tạm xác nhận uống thuốc, sẽ tự đồng bộ khi có mạng!', 'warning', 5000);
      } else {
        showToast(err.message, 'error');
      }
    }
  };

  const submitVitals = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/vitals', {
        method: 'POST',
        body: form,
      });
      setLastAdvice(res.vital);
      setForm({ systolic: '', diastolic: '', heartRate: '', bloodSugar: '', note: '' });
      await loadAll();
      if (res.alert) {
        showToast('Chỉ số hơi cao — con đã gửi thông báo cho người thân xem giúp bác ạ!', 'warning', 5000);
      } else {
        showToast('Đã lưu chỉ số sức khỏe thành công!', 'success');
      }
    } catch (err) {
      if (!navigator.onLine || err.name === 'TypeError') {
        enqueueOfflineAction(`/api/medications/${med.id}/toggle`, 'POST', { taken: !med.taken });
        setMeds((prev) => prev.map((m) => (m.id === med.id ? { ...m, taken: !med.taken } : m)));
        showToast('Đang mất mạng — đã lưu tạm xác nhận uống thuốc, sẽ tự đồng bộ khi có mạng!', 'warning', 5000);
      } else {
        showToast(err.message, 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleSymptom = (sym) => {
    setJournalForm((prev) => {
      const exists = prev.symptoms.includes(sym);
      const next = exists ? prev.symptoms.filter((s) => s !== sym) : [...prev.symptoms.filter((s) => s !== 'Bình thường'), sym];
      return { ...prev, symptoms: sym === 'Bình thường' ? ['Bình thường'] : next.length ? next : ['Bình thường'] };
    });
  };

  const saveJournalEntry = async (e) => {
    e.preventDefault();
    setSavingJournal(true);
    try {
      await apiFetch('/api/journal', { method: 'POST', body: journalForm });
      setJournalForm({ symptoms: ['Bình thường'], sleepQuality: 'Ngủ ngon', painLevel: 0, note: '' });
      await loadAll();
      showToast('Đã lưu vào Nhật ký sức khỏe hôm nay!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingJournal(false);
    }
  };

  // 3-step smart medication reminder countdown (Step 1: Ring -> Step 2: Re-check -> Step 3: Notify family)
  useEffect(() => {
    if (!reminderDemo || reminderDemo.step === 3) return;
    if (reminderDemo.secondsLeft <= 0) {
      if (reminderDemo.step === 1) {
        const msg = `Bác ơi, con nhắc lại lần 2: bác đã uống ${reminderDemo.med.name} chưa ạ? Nếu chưa phản hồi, con sẽ báo người nhà nhắc bác nhé.`;
        speak(msg);
        setReminderDemo({ ...reminderDemo, step: 2, secondsLeft: 10 });
      } else if (reminderDemo.step === 2) {
        apiFetch('/api/alerts/missed-med-escalate', {
          method: 'POST',
          body: { medName: reminderDemo.med.name, medTime: reminderDemo.med.time },
        })
          .then(() => {
            showToast(`Không thấy phản hồi — đã báo người nhà gọi nhắc bác uống ${reminderDemo.med.name}!`, 'danger', 6000);
          })
          .catch(() => {});
        setReminderDemo({ ...reminderDemo, step: 3, secondsLeft: 0 });
      }
      return;
    }
    const t = setTimeout(() => {
      setReminderDemo((prev) => (prev ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : null));
    }, 1000);
    return () => clearTimeout(t);
  }, [reminderDemo, speak, showToast]);

  const startMedicationDemo = () => {
    const target = meds.find((m) => !m.taken) || meds[0] || { id: null, name: 'Thuốc huyết áp', time: '07:00' };
    speak(`Bác ơi, đến giờ uống ${target.name} rồi ạ! Bác uống xong thì bấm nút màu xanh Đã uống nhé.`);
    setReminderDemo({ step: 1, med: target, secondsLeft: 10 });
  };

  const confirmReminderTaken = async () => {
    const med = reminderDemo?.med;
    setReminderDemo(null);
    if (med?.id && !med.taken) {
      await toggleMed(med);
    } else {
      showToast('Đã xác nhận bác uống thuốc xong ạ!', 'success');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900">Thuốc & Nhật ký sức khỏe</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startMedicationDemo}
            className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm flex items-center gap-2 shadow"
          >
            <BellRing className="w-5 h-5" /> Thử nhắc thuốc 3 bước
          </button>
          <Link
            to="/elderly/calendar"
            className="px-4 py-2.5 rounded-2xl bg-sage-100 hover:bg-sage-200 text-sage-900 font-bold text-sm flex items-center gap-2 border border-sage-200"
          >
            <CalendarDays className="w-5 h-5" /> Xem lịch khám & sinh hoạt
          </Link>
        </div>
      </div>

      {/* 3-Step Medication Reminder Banner */}
      {reminderDemo && (
        <div
          className={`rounded-3xl p-6 border-4 shadow-xl space-y-3 ${
            reminderDemo.step === 3
              ? 'bg-red-50 border-red-400 text-red-950'
              : reminderDemo.step === 2
                ? 'bg-amber-50 border-amber-400 text-amber-950'
                : 'bg-teal-50 border-teal-400 text-teal-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase">
                {reminderDemo.step === 1
                  ? `Bước 1/3: Nhắc uống thuốc • Kiểm tra lại sau ${reminderDemo.secondsLeft}s`
                  : reminderDemo.step === 2
                    ? `Bước 2/3: Hỏi lại bác • Báo người nhà sau ${reminderDemo.secondsLeft}s`
                    : 'Bước 3/3: Đã báo người nhà gọi nhắc bác uống thuốc!'}
              </p>
              <h3 className="text-xl sm:text-2xl font-extrabold mt-1">
                {reminderDemo.med.name} ({reminderDemo.med.time})
              </h3>
            </div>
            <div className="flex gap-2">
              <button
                onClick={confirmReminderTaken}
                className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base shadow"
              >
                Đã uống rồi
              </button>
              <button
                onClick={() => setReminderDemo(null)}
                className="px-4 py-3 rounded-2xl bg-white border border-gray-300 text-gray-800 font-bold text-sm"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Medications List */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
                <Pill className="w-7 h-7 text-teal-600" /> Lịch uống thuốc hôm nay
              </h2>
              <p className="text-base text-gray-600 mt-1">
                Bác bấm vào ô thuốc sau khi uống xong để con cháu yên tâm nhé!
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleVoiceMedReport}
                className={`px-4 py-2.5 rounded-2xl font-extrabold text-sm shadow flex items-center gap-2 transition ${
                  isListening
                    ? 'mic-listening text-white'
                    : 'bg-sage-600 hover:bg-sage-700 text-white'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{isListening ? 'Đang nghe...' : 'Nói: Đã uống thuốc'}</span>
              </button>
              <div className="bg-teal-50 border border-teal-200 rounded-2xl px-4 py-2 text-center">
                <p className="text-xs font-bold text-teal-700 uppercase">Tiến độ</p>
                <p className="text-xl font-extrabold text-teal-900">
                  {summary.taken}/{summary.total} ({summary.rate}%)
                </p>
              </div>
            </div>
          </div>

          <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden mb-5">
            <div
              className="h-full bg-teal-600 transition-all duration-500"
              style={{ width: `${summary.rate}%` }}
            />
          </div>

          {isListening && (
            <div className="mb-4 p-3.5 rounded-2xl bg-red-50 border-2 border-red-200 text-red-900 flex items-center justify-between gap-3 text-sm font-bold">
              <span>
                {interimText
                  ? `Con đang nghe: "${interimText}"`
                  : 'Đang nghe bác nói tên thuốc... (bấm "Gửi ngay" nếu đã nói xong)'}
              </span>
              <button
                type="button"
                onClick={stopListening}
                className="px-3.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold shrink-0"
              >
                Gửi ngay
              </button>
            </div>
          )}

          {['morning', 'noon', 'evening'].map((sess) => {
            const list = meds.filter((m) => m.session === sess);
            if (list.length === 0) return null;
            const meta = SESSION_META[sess];
            return (
              <div key={sess} className="mb-5 last:mb-0">
                <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold border mb-2.5 ${meta.cls}`}>
                  {meta.label}
                </span>
                <div className="space-y-3">
                  {list.map((med) => (
                    <button
                      key={med.id}
                      onClick={() => toggleMed(med)}
                      className={`w-full text-left flex items-center gap-4 p-4 rounded-2xl border-2 transition ${
                        med.taken
                          ? 'bg-teal-50 border-teal-300 text-teal-900'
                          : 'bg-cream border-sage-200 hover:border-sage-400 text-gray-900'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border-2 ${
                          med.taken ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-gray-300'
                        }`}
                      >
                        {med.taken && <CheckCircle2 className="w-6 h-6" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xl font-extrabold ${med.taken ? 'line-through opacity-75' : ''}`}>
                          {med.time} — {med.name}
                        </p>
                        <p className="text-base text-gray-600">
                          {med.purpose} • Liều dùng: <strong>{med.dosage}</strong>
                        </p>
                        {med.notes && <p className="text-sm text-sage-700 mt-0.5 italic">Lưu ý: {med.notes}</p>}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Record Blood Pressure & Sugar */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h2 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2 mb-1">
            <HeartPulse className="w-7 h-7 text-rose-600" /> Ghi chỉ số sức khỏe
          </h2>
          <p className="text-sm text-gray-600 mb-5">
            Sau khi đo huyết áp hoặc đường huyết, bác nhập vào đây để con theo dõi và tổng hợp gửi bác sĩ ạ.
          </p>

          <form onSubmit={submitVitals} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Tâm thu (số trên)</label>
                <input
                  type="number"
                  required
                  value={form.systolic}
                  onChange={(e) => setForm({ ...form, systolic: e.target.value })}
                  placeholder="125"
                  className="w-full text-xl font-bold px-4 py-3.5 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Tâm trương (số dưới)</label>
                <input
                  type="number"
                  required
                  value={form.diastolic}
                  onChange={(e) => setForm({ ...form, diastolic: e.target.value })}
                  placeholder="80"
                  className="w-full text-xl font-bold px-4 py-3.5 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Nhịp tim (lần/phút)</label>
                <input
                  type="number"
                  value={form.heartRate}
                  onChange={(e) => setForm({ ...form, heartRate: e.target.value })}
                  placeholder="72"
                  className="w-full text-lg font-semibold px-4 py-3 rounded-2xl border border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Đường huyết (mmol/L)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.bloodSugar}
                  onChange={(e) => setForm({ ...form, bloodSugar: e.target.value })}
                  placeholder="6.4"
                  className="w-full text-lg font-semibold px-4 py-3 rounded-2xl border border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Cảm giác của bác lúc đo</label>
              <input
                type="text"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="VD: Bình thường, hơi chóng mặt, sau ăn sáng..."
                className="w-full px-4 py-3 rounded-2xl border border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-4 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-extrabold text-lg shadow flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              <PlusCircle className="w-5 h-5" />
              {saving ? 'Đang lưu...' : 'Lưu chỉ số hôm nay'}
            </button>
          </form>

          {lastAdvice && (
            <div
              className={`mt-5 p-4 rounded-2xl border ${
                lastAdvice.status === 'normal'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <p className="font-extrabold flex items-center gap-2 mb-1">
                {lastAdvice.status !== 'normal' && <AlertTriangle className="w-5 h-5 text-amber-600" />}
                Kết quả: {lastAdvice.systolic}/{lastAdvice.diastolic} mmHg — {lastAdvice.statusLabel}
              </p>
              <p className="text-sm leading-relaxed">{lastAdvice.advice}</p>
            </div>
          )}
        </div>
      </div>

      {/* Daily Health Journal (Nhật ký sức khỏe 7 ngày) */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-5">
        <div>
          <h3 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <NotebookPen className="w-6 h-6 text-sage-600" /> Nhật ký sức khỏe hôm nay
          </h3>
          <p className="text-sm text-gray-600 mt-1">
            Ghi lại cảm giác, giấc ngủ và triệu chứng để con cháu và bác sĩ theo dõi dễ dàng ạ.
          </p>
        </div>

        <form onSubmit={saveJournalEntry} className="bg-cream p-5 rounded-2xl border border-sage-100 space-y-4">
          <div>
            <p className="text-sm font-bold text-gray-700 mb-2">Hôm nay bác thấy trong người thế nào?</p>
            <div className="flex flex-wrap gap-2">
              {SYMPTOM_OPTIONS.map((sym) => {
                const active = journalForm.symptoms.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => toggleSymptom(sym)}
                    className={`px-4 py-2 rounded-xl font-bold text-sm border-2 transition ${
                      active
                        ? 'bg-sage-600 text-white border-sage-600'
                        : 'bg-white text-gray-800 border-sage-200 hover:bg-sage-50'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-sm font-bold text-gray-700 mb-2">Giấc ngủ đêm qua:</p>
              <div className="flex gap-2">
                {SLEEP_OPTIONS.map((sl) => (
                  <button
                    key={sl}
                    type="button"
                    onClick={() => setJournalForm({ ...journalForm, sleepQuality: sl })}
                    className={`flex-1 py-2.5 rounded-xl font-bold text-sm border-2 ${
                      journalForm.sleepQuality === sl
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white text-gray-800 border-sage-200'
                    }`}
                  >
                    {sl}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-bold text-gray-700 mb-2">Ghi chú thêm (nếu có):</p>
              <input
                type="text"
                value={journalForm.note}
                onChange={(e) => setJournalForm({ ...journalForm, note: e.target.value })}
                placeholder="VD: Sáng đi bộ khỏe, tối ăn ngon miệng..."
                className="w-full px-4 py-2.5 rounded-xl border border-sage-200 bg-white text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingJournal}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-extrabold text-base shadow"
          >
            {savingJournal ? 'Đang lưu...' : 'Lưu nhật ký sức khỏe'}
          </button>
        </form>

        {/* 7-day Health Journal Timeline */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {dailyJournal.slice(0, 4).map((day) => (
            <div key={day.date} className="p-4 rounded-2xl border border-sage-100 bg-sage-50/40 space-y-1.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-sage-900">{day.label}</span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white border border-sage-200 text-teal-800">
                  Thuốc: {day.medsTaken}/{day.medsTotal}
                </span>
              </div>
              <p className="text-gray-700">
                Huyết áp:{' '}
                <strong>
                  {day.latestVital ? `${day.latestVital.systolic}/${day.latestVital.diastolic} mmHg` : 'Chưa đo'}
                </strong>
                {day.sleepQuality ? ` • Giấc ngủ: ${day.sleepQuality}` : ''}
              </p>
              {day.symptoms?.length > 0 && (
                <p className="text-xs text-sage-800 font-semibold">
                  Tình trạng: {day.symptoms.join(', ')}
                </p>
              )}
              {day.notes?.length > 0 && (
                <p className="text-xs text-gray-600 italic">“{day.notes.join(' | ')}”</p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* History */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm overflow-x-auto">
        <h3 className="text-xl font-extrabold text-gray-900 mb-4">Lịch sử đo chỉ số gần đây</h3>
        <table className="w-full text-left border-collapse text-sm sm:text-base">
          <thead>
            <tr className="bg-sage-50 text-sage-800">
              <th className="p-3 rounded-l-xl font-bold">Thời gian</th>
              <th className="p-3 font-bold">Huyết áp</th>
              <th className="p-3 font-bold">Nhịp tim</th>
              <th className="p-3 font-bold">Đường huyết</th>
              <th className="p-3 font-bold">Trạng thái</th>
              <th className="p-3 rounded-r-xl font-bold">Ghi chú</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sage-100">
            {vitals.map((v) => (
              <tr key={v.id}>
                <td className="p-3 text-gray-600">
                  {new Date(v.recordedAt).toLocaleString('vi-VN', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </td>
                <td className="p-3 font-extrabold text-gray-900">
                  {v.systolic}/{v.diastolic} mmHg
                </td>
                <td className="p-3">{v.heartRate ? `${v.heartRate} bpm` : '—'}</td>
                <td className="p-3">{v.bloodSugar ? `${v.bloodSugar} mmol/L` : '—'}</td>
                <td className="p-3">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                      v.status === 'normal'
                        ? 'bg-emerald-100 text-emerald-700'
                        : v.status === 'critical'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {v.status === 'normal' ? 'Bình thường' : v.status === 'critical' ? 'Cao bất thường' : 'Theo dõi'}
                  </span>
                </td>
                <td className="p-3 text-gray-600">{v.note || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
