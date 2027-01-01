import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Lock, ShieldCheck, Eye, Stethoscope, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';

export function AdminPrivacy() {
  const { activeElderlyId, activeElderly, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [consentData, setConsentData] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [chainIntegrity, setChainIntegrity] = useState(null);

  const loadAll = useCallback(async () => {
    if (!activeElderlyId) return;
    try {
      const [cRes, aRes] = await Promise.all([
        apiFetch(`/api/privacy/consent?elderlyId=${activeElderlyId}`),
        apiFetch(`/api/privacy/audit-logs?elderlyId=${activeElderlyId}`),
      ]);
      setConsentData(cRes);
      setAuditLogs(aRes.logs || []);
      setChainIntegrity(aRes.chainIntegrity || null);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [activeElderlyId, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshTick]);

  if (!activeElderlyId) return <p className="text-gray-600">Hãy chọn hồ sơ người cao tuổi trước.</p>;

  const consentLabels = {
    shareCameraSensor: 'Camera cảm biến an toàn',
    shareEmergencyLocation: 'Vị trí khi bấm SOS',
    shareMedicalWithDoctor: 'Hồ sơ y tế cho Bác sĩ',
    shareMoodLogs: 'Nhật ký cảm xúc',
    shareChatWithCaregiver: 'Hội thoại AI cho Người thân',
    shareChatWithDoctor: 'Hội thoại AI riêng tư cho Bác sĩ',
  };

  const protectionItems = [
    {
      title: 'Địa chỉ nhà & Thông tin cá nhân',
      desc: 'Được khóa an toàn (mã hóa AES-256) khi lưu trữ, chỉ hiển thị cho người thân được cấp quyền.',
    },
    {
      title: 'Bệnh nền, Dị ứng & Chỉ số sức khỏe',
      desc: 'Chỉ chia sẻ với Bác sĩ khi bác bật đồng thuận ở mục "Hồ sơ y tế cho Bác sĩ".',
    },
    {
      title: 'Mã PIN của bác & Mật khẩu gia đình',
      desc: 'Được băm bảo mật một chiều (bcrypt), không ai có thể đọc lại mã PIN gốc.',
    },
    {
      title: 'Hình ảnh Camera cảm biến',
      desc: 'Chỉ ghi nhận trạng thái an toàn (té ngã / bình thường), không lưu video sinh hoạt riêng tư.',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-sage-600" /> Bảo mật & Quyền riêng tư Gia đình
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            Người cao tuổi toàn quyền quyết định chia sẻ thông tin của mình cho hồ sơ{' '}
            <strong>{activeElderly?.fullName}</strong>.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
          <Lock className="w-4 h-4" /> Đang bảo vệ an toàn (AES-256)
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Consent Matrix */}
        <div className="lg:col-span-6 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-4">
          <h3 className="text-lg font-extrabold text-gray-900">Quyền chia sẻ bác đã đồng thuận</h3>
          <div className="space-y-2.5">
            {consentData?.consent &&
              Object.entries(consentLabels).map(([k, label]) => {
                const on = Boolean(consentData.consent[k]);
                return (
                  <div
                    key={k}
                    className="flex items-center justify-between p-3 rounded-2xl bg-cream border border-sage-100 text-sm"
                  >
                    <span className="font-semibold text-gray-800">{label}</span>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                        on ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-600'
                      }`}
                    >
                      {on ? 'ĐÃ ĐỒNG THUẬN' : 'ĐANG TẮT'}
                    </span>
                  </div>
                );
              })}
          </div>

          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-sm text-blue-900 flex items-start gap-3">
            <Stethoscope className="w-5 h-5 shrink-0 mt-0.5 text-blue-700" />
            <div>
              <p className="font-extrabold">Bác sĩ gia đình đang liên kết:</p>
              <p className="text-xs mt-1">
                <strong>BS. Lê Thị Lan</strong> (Trạm Y tế P. Tân Lợi). Bác sĩ chỉ xem được Phiếu trước khám và các chỉ số y tế; không xem được cuộc trò chuyện riêng tư nếu bác chưa đồng ý.
              </p>
            </div>
          </div>
        </div>

        {/* Friendly Data Protection Overview (Replaces raw JSON) */}
        <div className="lg:col-span-6 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-4">
          <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
            <Lock className="w-5 h-5 text-emerald-600" /> Tình trạng bảo vệ thông tin cá nhân
          </h3>
          <p className="text-sm text-gray-600">
            Mọi thông tin nhạy cảm của bác đều được khóa bảo vệ tự động trước khi lưu trữ:
          </p>
          <div className="space-y-3">
            {protectionItems.map((item) => (
              <div
                key={item.title}
                className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex items-start gap-3"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-gray-900">{item.title}</p>
                  <p className="text-xs text-gray-700 mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
            <Eye className="w-5 h-5 text-blue-600" /> Lịch sử xem & cập nhật hồ sơ
          </h3>
          {chainIntegrity && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                chainIntegrity.valid
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {chainIntegrity.valid
                ? `Toàn vẹn nhật ký (chống sửa xóa): ĐẠT (${chainIntegrity.checkedCount} bản ghi)`
                : 'Cảnh báo: Phát hiện dấu hiệu thay đổi nhật ký'}
            </span>
          )}
        </div>
        <table className="w-full text-left text-xs sm:text-sm border-collapse">
          <thead>
            <tr className="bg-sage-50 text-sage-900">
              <th className="p-2.5 rounded-tl-xl font-bold">Thời gian</th>
              <th className="p-2.5 font-bold">Người thực hiện</th>
              <th className="p-2.5 font-bold">Vai trò</th>
              <th className="p-2.5 rounded-tr-xl font-bold">Nội dung</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sage-100">
            {auditLogs.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-6 text-center text-gray-500">
                  Chưa có hoạt động nào được ghi nhận.
                </td>
              </tr>
            ) : (
              auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="p-2.5 text-gray-500">{new Date(l.createdAt).toLocaleString('vi-VN')}</td>
                  <td className="p-2.5 font-bold text-gray-900">{l.actorName}</td>
                  <td className="p-2.5">
                    <span className="px-2 py-0.5 rounded-full bg-sage-50 border border-sage-200 text-xs font-semibold">
                      {l.actorRole === 'elderly'
                        ? 'Người cao tuổi'
                        : l.actorRole === 'medical_staff'
                          ? 'Bác sĩ'
                          : 'Người thân'}
                    </span>
                  </td>
                  <td className="p-2.5 text-gray-700">{l.detail || l.action}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
