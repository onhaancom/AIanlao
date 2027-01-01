import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Printer, ShieldAlert, Stethoscope, Send } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../components/Toast.jsx';
import { RiskBadge } from '../../components/RiskBadge.jsx';

export function AdminMedicalSummary() {
  const { activeElderlyId, refreshTick } = useOutletContext();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [summary, setSummary] = useState(null);
  const [noteContent, setNoteContent] = useState('');
  const [recommendation, setRecommendation] = useState('Tiếp tục theo dõi định kỳ');
  const [errorMsg, setErrorMsg] = useState('');

  const loadSummary = useCallback(() => {
    if (!activeElderlyId) return;
    setErrorMsg('');
    apiFetch(`/api/dashboard/medical-summary?elderlyId=${activeElderlyId}`)
      .then(setSummary)
      .catch((err) => {
        setErrorMsg(err.message);
        showToast(err.message, 'error');
      });
  }, [activeElderlyId, showToast]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary, refreshTick]);

  const submitDoctorNote = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/dashboard/doctor-note', {
        method: 'POST',
        body: { elderlyId: activeElderlyId, content: noteContent, recommendation },
      });
      setNoteContent('');
      showToast('Đã lưu xác nhận / dặn dò lâm sàng!', 'success');
      loadSummary();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!activeElderlyId) return <p className="text-gray-600">Hãy tạo hồ sơ người cao tuổi trước.</p>;
  if (errorMsg) {
    return (
      <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-8 text-center text-amber-900 font-bold">
        {errorMsg}
      </div>
    );
  }
  if (!summary) return <p className="text-gray-500">Đang tổng hợp phiếu trước khám...</p>;

  const { elderly, caregiver, medications, vitals, averages, healthAlerts, doctorNotes, nextAppointment, disclaimer } = summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-2xl font-extrabold text-gray-900">Phiếu Tóm Tắt Trước Khám Bác Sĩ</h2>
          <p className="text-sm text-gray-600">Tổng hợp đa bệnh lý, thuốc đang dùng & cảnh báo sức khỏe gần đây.</p>
        </div>
        <button
          onClick={() => window.print()}
          className="px-5 py-2.5 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm shadow flex items-center gap-2"
        >
          <Printer className="w-4 h-4" /> In phiếu / Lưu PDF
        </button>
      </div>

      {/* Printable Report Sheet */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-sage-200 shadow-sm print-area space-y-6">
        <div className="border-b-2 border-sage-600 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-sage-600">
              An Lão AI • Phiếu chuẩn bị khám bệnh
            </p>
            <h3 className="text-2xl font-extrabold text-gray-900 mt-1">{elderly.fullName}</h3>
            <p className="text-sm text-gray-600">
              {elderly.gender} • Sinh năm {elderly.birthYear} ({new Date().getFullYear() - (elderly.birthYear || 1952)} tuổi) •
              Nhóm máu: <strong>{elderly.bloodType || '—'}</strong>
            </p>
          </div>
          <div className="text-sm text-gray-600 sm:text-right">
            <p>
              Ngày lập: <strong>{new Date(summary.generatedAt).toLocaleDateString('vi-VN')}</strong>
            </p>
            <p>
              Người chăm sóc: <strong>{caregiver.fullName}</strong> ({caregiver.phone})
            </p>
            {nextAppointment && (
              <p className="text-sage-700 font-bold mt-1">
                Lịch hẹn kế: {nextAppointment.date.split('-').reverse().join('/')} ({nextAppointment.time})
              </p>
            )}
          </div>
        </div>

        {/* Clinical background */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-cream border border-sage-100">
            <p className="text-xs font-bold uppercase text-gray-500 mb-1">Bệnh nền ghi nhận</p>
            <p className="font-bold text-gray-900 text-sm">
              {(elderly.conditions || []).join(', ') || 'Chưa ghi nhận'}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-cream border border-sage-100">
            <p className="text-xs font-bold uppercase text-gray-500 mb-1">Dị ứng</p>
            <p className="font-bold text-gray-900 text-sm">
              {(elderly.allergies || []).join(', ') || 'Không ghi nhận'}
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-sage-50 border border-sage-200">
            <p className="text-xs font-bold uppercase text-sage-700 mb-1">Huyết áp trung bình</p>
            <p className="text-xl font-extrabold text-sage-900">
              {averages.systolic ? `${averages.systolic}/${averages.diastolic} mmHg` : 'Chưa có dữ liệu'}
            </p>
          </div>
        </div>

        {/* Medications */}
        <div>
          <h4 className="font-extrabold text-gray-900 mb-2">1. Thuốc đang sử dụng</h4>
          <table className="w-full text-left text-sm border border-gray-200 rounded-xl overflow-hidden">
            <thead className="bg-sage-50">
              <tr>
                <th className="p-2.5 border-b border-gray-200">Giờ</th>
                <th className="p-2.5 border-b border-gray-200">Tên thuốc</th>
                <th className="p-2.5 border-b border-gray-200">Liều dùng</th>
                <th className="p-2.5 border-b border-gray-200">Mục đích / Lưu ý</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {medications.map((m) => (
                <tr key={m.id}>
                  <td className="p-2.5 font-semibold">{m.time}</td>
                  <td className="p-2.5 font-bold">{m.name}</td>
                  <td className="p-2.5">{m.dosage}</td>
                  <td className="p-2.5 text-gray-600">
                    {m.purpose} {m.notes ? `— ${m.notes}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Vitals Log */}
        <div>
          <h4 className="font-extrabold text-gray-900 mb-2">2. Các lần đo chỉ số gần đây</h4>
          <table className="w-full text-left text-sm border border-gray-200">
            <thead className="bg-sage-50">
              <tr>
                <th className="p-2.5 border-b border-gray-200">Ngày giờ</th>
                <th className="p-2.5 border-b border-gray-200">Huyết áp</th>
                <th className="p-2.5 border-b border-gray-200">Nhịp tim</th>
                <th className="p-2.5 border-b border-gray-200">Đường huyết</th>
                <th className="p-2.5 border-b border-gray-200">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {vitals.slice(0, 8).map((v) => (
                <tr key={v.id}>
                  <td className="p-2.5">{new Date(v.recordedAt).toLocaleString('vi-VN')}</td>
                  <td className="p-2.5 font-bold">
                    {v.systolic}/{v.diastolic} mmHg
                  </td>
                  <td className="p-2.5">{v.heartRate ? `${v.heartRate} bpm` : '—'}</td>
                  <td className="p-2.5">{v.bloodSugar ? `${v.bloodSugar} mmol/L` : '—'}</td>
                  <td className="p-2.5 text-gray-600">{v.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Privacy boundary indicator for derived chat data */}
        {summary.chatDerivedFiltered && (
          <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold">
            Đã tự động ẩn nội dung trò chuyện riêng tư và các tín hiệu tinh thần suy ra từ chat theo thiết lập đồng thuận của người cao tuổi. Chỉ hiển thị dữ liệu y tế đã được cho phép.
          </div>
        )}

        {/* Alerts for doctor */}
        <div>
          <h4 className="font-extrabold text-gray-900 mb-2">3. Sự kiện & Cảnh báo cần bác sĩ lưu ý</h4>
          {healthAlerts.length === 0 ? (
            <p className="text-sm text-gray-600">Chưa ghi nhận cảnh báo sức khỏe bất thường.</p>
          ) : (
            <div className="space-y-2">
              {healthAlerts.map((a) => (
                <div key={a.id} className="p-3 rounded-xl border border-gray-200 text-sm">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <RiskBadge level={a.riskLevel} />
                    <strong>{a.title}</strong>
                    <span className="text-xs text-gray-500">
                      ({new Date(a.createdAt).toLocaleDateString('vi-VN')})
                    </span>
                  </div>
                  <p className="text-gray-700">{a.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Doctor / Medical Staff Confirmation Notes */}
        <div>
          <h4 className="font-extrabold text-gray-900 mb-2 flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-sage-600" /> 4. Xác nhận & Dặn dò từ Bác sĩ / Người chăm sóc
          </h4>
          {(doctorNotes || []).length === 0 ? (
            <p className="text-sm text-gray-500 mb-3">Chưa có ghi chú xác nhận từ bác sĩ.</p>
          ) : (
            <div className="space-y-2 mb-4">
              {doctorNotes.map((n) => (
                <div key={n.id} className="p-3.5 rounded-2xl bg-sage-50 border border-sage-200 text-sm">
                  <div className="flex flex-wrap justify-between gap-2 mb-1">
                    <span className="font-extrabold text-sage-900">
                      {n.authorName} {n.specialty ? `• ${n.specialty}` : ''}
                    </span>
                    <span className="text-xs text-gray-500">{new Date(n.createdAt).toLocaleString('vi-VN')}</span>
                  </div>
                  <p className="text-gray-800">{n.content}</p>
                  <p className="text-xs text-sage-700 font-semibold mt-1">Hướng xử trí: {n.recommendation}</p>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={submitDoctorNote} className="no-print bg-cream p-4 rounded-2xl border border-sage-200 space-y-2.5">
            <p className="text-xs font-bold text-gray-700">
              Thêm xác nhận chuyên môn ({user?.role === 'medical_staff' ? 'Bác sĩ' : 'Người thân'}):
            </p>
            <textarea
              rows={2}
              required
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="VD: Đã xem chuỗi huyết áp 7 ngày gần nhất, tạm ổn định. Hẹn tái khám đúng lịch..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-sm"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={recommendation}
                onChange={(e) => setRecommendation(e.target.value)}
                placeholder="Hướng theo dõi..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <Send className="w-4 h-4" /> Lưu xác nhận
              </button>
            </div>
          </form>
        </div>

        <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="font-medium leading-relaxed">{disclaimer}</p>
        </div>
      </div>
    </div>
  );
}
