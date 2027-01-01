import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Pill, CalendarDays, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';

export function AdminCarePlan() {
  const { activeElderlyId, activeElderly, refreshTick, triggerRefresh } = useOutletContext();
  const { showToast } = useToast();

  const [meds, setMeds] = useState([]);
  const [events, setEvents] = useState([]);

  const [medForm, setMedForm] = useState({ name: '', purpose: '', dosage: '1 viên', time: '07:00', notes: '' });
  const [evtForm, setEvtForm] = useState({
    title: '',
    category: 'medical',
    date: new Date().toISOString().slice(0, 10),
    time: '08:30',
    location: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    if (!activeElderlyId) return;
    try {
      const [mRes, eRes] = await Promise.all([
        apiFetch(`/api/medications?elderlyId=${activeElderlyId}`),
        apiFetch(`/api/calendar?elderlyId=${activeElderlyId}`),
      ]);
      setMeds(mRes.medications || []);
      setEvents(eRes.events || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [activeElderlyId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const addMedication = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/medications', {
        method: 'POST',
        body: { ...medForm, elderlyId: activeElderlyId },
      });
      setMedForm({ name: '', purpose: '', dosage: '1 viên', time: '07:00', notes: '' });
      showToast('Đã thêm lịch thuốc mới!', 'success');
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteMed = async (id) => {
    try {
      await apiFetch(`/api/medications/${id}`, { method: 'DELETE' });
      showToast('Đã xóa lịch thuốc.', 'info');
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const addEvent = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/calendar', {
        method: 'POST',
        body: { ...evtForm, elderlyId: activeElderlyId },
      });
      setEvtForm({
        title: '',
        category: 'medical',
        date: new Date().toISOString().slice(0, 10),
        time: '08:30',
        location: '',
        notes: '',
      });
      showToast('Đã thêm lịch hẹn mới — người cao tuổi sẽ thấy ngay!', 'success');
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteEvent = async (id) => {
    try {
      await apiFetch(`/api/calendar/${id}`, { method: 'DELETE' });
      showToast('Đã xóa lịch hẹn.', 'info');
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!activeElderlyId) return <p className="text-gray-600">Hãy tạo hồ sơ người cao tuổi trước.</p>;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Medications CRUD */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2">
            <Pill className="w-6 h-6 text-teal-600" /> Quản lý lịch uống thuốc
          </h2>
          <p className="text-xs text-gray-500 mt-1">Áp dụng cho: <strong>{activeElderly?.fullName}</strong></p>
        </div>

        <form onSubmit={addMedication} className="bg-cream p-4 rounded-2xl border border-sage-100 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              required
              placeholder="Tên thuốc (VD: Amlodipine 5mg)"
              value={medForm.name}
              onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
            />
            <input
              placeholder="Công dụng (VD: Huyết áp)"
              value={medForm.purpose}
              onChange={(e) => setMedForm({ ...medForm, purpose: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
            />
            <input
              required
              type="time"
              value={medForm.time}
              onChange={(e) => setMedForm({ ...medForm, time: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
            />
            <input
              placeholder="Liều dùng (VD: 1 viên)"
              value={medForm.dosage}
              onChange={(e) => setMedForm({ ...medForm, dosage: e.target.value })}
              className="px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
            />
          </div>
          <input
            placeholder="Lưu ý thêm (VD: Uống sau ăn)"
            value={medForm.notes}
            onChange={(e) => setMedForm({ ...medForm, notes: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-1.5">
            <Plus className="w-4 h-4" /> Thêm cữ thuốc
          </button>
        </form>

        <div className="space-y-2.5">
          {meds.map((m) => (
            <div key={m.id} className="p-3.5 rounded-2xl border border-sage-100 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm text-gray-900 flex items-center gap-2">
                  {m.time} — {m.name}
                  {m.taken && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                      <CheckCircle2 className="w-3 h-3" /> Đã uống
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-600">
                  {m.purpose} • {m.dosage} {m.notes ? `• ${m.notes}` : ''}
                </p>
              </div>
              <button onClick={() => deleteMed(m.id)} className="p-2 rounded-xl text-red-600 hover:bg-red-50">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Calendar Events CRUD */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-sage-600" /> Quản lý Lịch khám & Lịch CLB
          </h2>
          <p className="text-xs text-gray-500 mt-1">Đồng bộ trực tiếp lên trang "Lịch của bác".</p>
        </div>

        <form onSubmit={addEvent} className="bg-cream p-4 rounded-2xl border border-sage-100 space-y-3">
          <input
            required
            placeholder="Tiêu đề (VD: Tái khám tim mạch, Sinh hoạt CLB)"
            value={evtForm.title}
            onChange={(e) => setEvtForm({ ...evtForm, title: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={evtForm.category}
              onChange={(e) => setEvtForm({ ...evtForm, category: e.target.value })}
              className="px-3 py-2 rounded-xl border border-gray-300 bg-white text-sm"
            >
              <option value="medical">Khám bác sĩ</option>
              <option value="club">CLB Người cao tuổi</option>
              <option value="family">Gia đình</option>
              <option value="routine">Sinh hoạt</option>
            </select>
            <input
              required
              type="date"
              value={evtForm.date}
              onChange={(e) => setEvtForm({ ...evtForm, date: e.target.value })}
              className="px-3 py-2 rounded-xl border border-gray-300 bg-white text-sm"
            />
            <input
              required
              type="time"
              value={evtForm.time}
              onChange={(e) => setEvtForm({ ...evtForm, time: e.target.value })}
              className="px-3 py-2 rounded-xl border border-gray-300 bg-white text-sm"
            />
          </div>
          <input
            placeholder="Địa điểm"
            value={evtForm.location}
            onChange={(e) => setEvtForm({ ...evtForm, location: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
          />
          <input
            placeholder="Ghi chú (VD: Mang theo thẻ BHYT, đơn thuốc cũ)"
            value={evtForm.notes}
            onChange={(e) => setEvtForm({ ...evtForm, notes: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm flex items-center justify-center gap-1.5">
            <Plus className="w-4 h-4" /> Thêm lịch hẹn
          </button>
        </form>

        <div className="space-y-2.5">
          {events.map((evt) => (
            <div key={evt.id} className="p-3.5 rounded-2xl border border-sage-100 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm text-gray-900">{evt.title}</p>
                <p className="text-xs text-gray-600">
                  {evt.date.split('-').reverse().join('/')} lúc {evt.time}
                  {evt.location ? ` • ${evt.location}` : ''}
                </p>
              </div>
              <button onClick={() => deleteEvent(evt.id)} className="p-2 rounded-xl text-red-600 hover:bg-red-50">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
