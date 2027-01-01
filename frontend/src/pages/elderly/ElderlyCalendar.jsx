import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, MapPin, Clock, Stethoscope, Users, Phone, Sun, Mic, MicOff, Trash2, Pencil, X, Check } from 'lucide-react';
import { apiFetch, useRealtimeStream } from '../../api/client.js';
import { useSpeech } from '../../hooks/useSpeech.js';
import { useToast } from '../../components/Toast.jsx';

const CATEGORY_MAP = {
  medical: { label: 'Khám bác sĩ', cls: 'bg-rose-100 text-rose-800 border-rose-200', icon: Stethoscope },
  club: { label: 'CLB Người cao tuổi', cls: 'bg-amber-100 text-amber-900 border-amber-200', icon: Users },
  family: { label: 'Gia đình', cls: 'bg-blue-100 text-blue-800 border-blue-200', icon: Phone },
  routine: { label: 'Sinh hoạt', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: Sun },
};

export function ElderlyCalendar() {
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState('all');
  const [editingEvent, setEditingEvent] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const { showToast } = useToast();
  const { isListening, interimText, startListening, stopListening, speak } = useSpeech();

  const handleVoiceSchedule = () => {
    if (isListening) {
      stopListening();
      return;
    }
    startListening(
      async (transcript) => {
        try {
          const res = await apiFetch('/api/ai/chat', {
            method: 'POST',
            body: { message: transcript, channel: 'voice', contextLabel: 'calendar_voice' },
          });
          speak(res.structured.spoken_reply_vi);
          await loadEvents();
          showToast(
            `Con nghe: "${transcript}" — ${res.structured.spoken_reply_vi}`,
            res.executedAction?.executed ? 'success' : 'info',
            6500
          );
        } catch (err) {
          showToast(err.message, 'error');
        }
      },
      (errMsg) => showToast(errMsg, 'warning')
    );
  };

  const openEditModal = (evt) => {
    setEditingEvent({
      id: evt.id,
      title: evt.title || '',
      category: evt.category || 'routine',
      date: evt.date || new Date().toISOString().slice(0, 10),
      time: evt.time || '08:00',
      location: evt.location || '',
      notes: evt.notes || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingEvent) return;
    setSavingEdit(true);
    try {
      const res = await apiFetch(`/api/calendar/${editingEvent.id}`, {
        method: 'PUT',
        body: {
          title: editingEvent.title,
          category: editingEvent.category,
          date: editingEvent.date,
          time: editingEvent.time,
          location: editingEvent.location,
          notes: editingEvent.notes,
        },
      });
      setEvents((prev) =>
        prev
          .map((item) => (item.id === editingEvent.id ? res.event : item))
          .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      );
      setEditingEvent(null);
      showToast('Đã cập nhật lịch hẹn thành công!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const loadEvents = useCallback(async () => {
    try {
      const res = await apiFetch('/api/calendar');
      setEvents(res.events || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useRealtimeStream((evt) => {
    if (evt === 'calendar:updated') loadEvents();
  });

  const handleDeleteEvent = async (evt) => {
    if (!window.confirm(`Bác chắc chắn muốn xóa lịch "${evt.title}"?`)) return;
    try {
      await apiFetch(`/api/calendar/${evt.id}`, { method: 'DELETE' });
      setEvents((prev) => prev.filter((item) => item.id !== evt.id));
      showToast(`Đã xóa lịch "${evt.title}".`, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const filtered = filter === 'all' ? events : events.filter((e) => e.category === filter);
  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-sage-100 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 flex items-center gap-2.5">
              <CalendarDays className="w-8 h-8 text-sage-600" /> Lịch sinh hoạt & Lịch khám
            </h2>
            <p className="text-base text-gray-600 mt-1">
              Lịch hẹn do con cháu cập nhật sẵn để bác dễ theo dõi từng ngày ạ.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleVoiceSchedule}
              className={`px-4 py-2.5 rounded-2xl font-extrabold text-sm shadow flex items-center gap-2 transition mr-1 ${
                isListening ? 'mic-listening text-white' : 'bg-sage-600 hover:bg-sage-700 text-white'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{isListening ? 'Đang nghe...' : 'Nói để đặt / sửa lịch'}</span>
            </button>
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'medical', label: 'Khám bác sĩ' },
              { id: 'club', label: 'CLB' },
              { id: 'family', label: 'Gia đình' },
              { id: 'routine', label: 'Sinh hoạt' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setFilter(item.id)}
                className={`px-4 py-2 rounded-xl font-bold text-sm transition ${
                  filter === item.id
                    ? 'bg-sage-600 text-white shadow'
                    : 'bg-sage-50 text-sage-800 hover:bg-sage-100 border border-sage-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {isListening && (
          <div className="mt-4 p-4 rounded-2xl bg-red-50 border-2 border-red-200 text-red-900 flex items-center justify-between gap-3">
            <p className="text-base font-bold">
              {interimText
                ? `Con đang nghe: "${interimText}"`
                : 'Đang lắng nghe bác... Bác cứ nói chậm rãi, con sẽ chờ 3.5 giây sau khi bác ngừng nói ạ.'}
            </p>
            <button
              type="button"
              onClick={stopListening}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shrink-0"
            >
              Gửi ngay
            </button>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 border border-sage-100 text-center text-gray-500 text-lg">
          Chưa có lịch hẹn nào trong mục này ạ.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((evt) => {
            const meta = CATEGORY_MAP[evt.category] || CATEGORY_MAP.routine;
            const Icon = meta.icon;
            const isToday = evt.date === todayStr;
            const [y, m, d] = evt.date.split('-');
            return (
              <div
                key={evt.id}
                className={`bg-white rounded-3xl p-6 border-2 shadow-sm flex gap-4 ${
                  isToday ? 'border-sage-500 ring-2 ring-sage-100' : 'border-sage-100'
                }`}
              >
                <div className="w-20 h-20 rounded-2xl bg-sage-50 border border-sage-200 flex flex-col items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-sage-600 uppercase">Tháng {Number(m)}</span>
                  <span className="text-3xl font-extrabold text-sage-900 leading-none">{d}</span>
                  <span className="text-xs font-medium text-gray-500 mt-0.5">{y}</span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.cls}`}>
                        <Icon className="w-3.5 h-3.5" /> {meta.label}
                      </span>
                      {isToday && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-sage-600 text-white">
                          HÔM NAY
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(evt)}
                        title="Sửa lịch này"
                        className="px-2.5 py-1.5 rounded-xl bg-sage-50 hover:bg-sage-100 text-sage-800 border border-sage-200 text-xs font-bold flex items-center gap-1 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(evt)}
                        title="Xóa lịch này"
                        className="px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold flex items-center gap-1 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa
                      </button>
                    </div>
                  </div>
                  <h3 className="text-xl font-extrabold text-gray-900 mb-1">{evt.title}</h3>
                  <p className="text-base text-sage-800 font-semibold flex items-center gap-1.5">
                    <Clock className="w-4 h-4" /> {evt.time}
                  </p>
                  {evt.location && (
                    <p className="text-sm text-gray-600 flex items-center gap-1.5 mt-1">
                      <MapPin className="w-4 h-4 shrink-0" /> {evt.location}
                    </p>
                  )}
                  {evt.notes && (
                    <p className="mt-2.5 p-3 rounded-xl bg-cream text-sm text-gray-700 border border-sage-100">
                      {evt.notes}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Calendar Event Modal */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-sage-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-xl font-extrabold text-gray-900">Chỉnh sửa lịch hẹn</h3>
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="p-2 rounded-full hover:bg-gray-100 text-gray-500"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Tên lịch hẹn</label>
              <input
                type="text"
                required
                value={editingEvent.title}
                onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                className="w-full text-base px-4 py-3 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Loại lịch</label>
                <select
                  value={editingEvent.category}
                  onChange={(e) => setEditingEvent({ ...editingEvent, category: e.target.value })}
                  className="w-full text-sm font-semibold px-3 py-3 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                >
                  <option value="medical">Khám bác sĩ</option>
                  <option value="club">CLB</option>
                  <option value="family">Gia đình</option>
                  <option value="routine">Sinh hoạt</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Ngày</label>
                <input
                  type="date"
                  required
                  value={editingEvent.date}
                  onChange={(e) => setEditingEvent({ ...editingEvent, date: e.target.value })}
                  className="w-full text-sm font-semibold px-3 py-3 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Giờ</label>
                <input
                  type="time"
                  required
                  value={editingEvent.time}
                  onChange={(e) => setEditingEvent({ ...editingEvent, time: e.target.value })}
                  className="w-full text-sm font-semibold px-3 py-3 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Địa điểm</label>
              <input
                type="text"
                value={editingEvent.location}
                onChange={(e) => setEditingEvent({ ...editingEvent, location: e.target.value })}
                placeholder="VD: Bệnh viện Đa khoa, Nhà văn hóa phường..."
                className="w-full text-base px-4 py-3 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Ghi chú</label>
              <textarea
                rows={2}
                value={editingEvent.notes}
                onChange={(e) => setEditingEvent({ ...editingEvent, notes: e.target.value })}
                className="w-full text-base px-4 py-3 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                className="px-5 py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-6 py-3 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-extrabold text-sm flex items-center gap-1.5 shadow disabled:opacity-60"
              >
                <Check className="w-4 h-4" /> {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
