import React, { useCallback, useEffect, useState } from 'react';
import { Lock, ShieldCheck, Eye, History, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';

const CONSENT_ITEMS = [
  {
    key: 'shareCameraSensor',
    title: 'Chia sẻ trạng thái camera cảm biến an toàn',
    desc: 'Chỉ phân tích tư thế/chuyển động mô phỏng để phát hiện té ngã, KHÔNG lưu hình ảnh riêng tư.',
  },
  {
    key: 'shareEmergencyLocation',
    title: 'Chia sẻ vị trí nhà khi bấm SOS',
    desc: 'Gửi địa chỉ tới người thân và cấp cứu khi bác bấm nút khẩn cấp.',
  },
  {
    key: 'shareMedicalWithDoctor',
    title: 'Chia sẻ chỉ số huyết áp & lịch thuốc với Bác sĩ',
    desc: 'Giúp bác sĩ chuẩn bị trước buổi khám và theo dõi bệnh mạn tính.',
  },
  {
    key: 'shareMoodLogs',
    title: 'Chia sẻ nhật ký cảm xúc với người thân',
    desc: 'Nhắc nhẹ con cháu gọi điện hỏi thăm khi bác thấy buồn hoặc mệt.',
  },
  {
    key: 'shareChatWithCaregiver',
    title: 'Cho phép người thân xem lịch sử hỏi AI',
    desc: 'Giúp người thân nắm các câu hỏi quan trọng (VD: kiểm tra lừa đảo).',
  },
  {
    key: 'shareChatWithDoctor',
    title: 'Cho phép Bác sĩ xem cuộc trò chuyện riêng tư',
    desc: 'Mặc định TẮT để bảo vệ sự riêng tư tối đa của bác.',
  },
];

export function ElderlyPrivacy() {
  const [consent, setConsent] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  const loadData = useCallback(async () => {
    try {
      const [cRes, aRes] = await Promise.all([
        apiFetch('/api/privacy/consent'),
        apiFetch('/api/privacy/audit-logs'),
      ]);
      setConsent(cRes.consent);
      setAuditLogs(aRes.logs || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleConsent = async (key) => {
    if (!consent) return;
    setSaving(true);
    try {
      const nextVal = !consent[key];
      const res = await apiFetch('/api/privacy/consent', {
        method: 'PUT',
        body: { [key]: nextVal },
      });
      setConsent(res.consent);
      showToast(nextVal ? 'Đã BẬT quyền chia sẻ.' : 'Đã TẮT (rút lại đồng thuận) ngay lập tức.', 'success');
      const aRes = await apiFetch('/api/privacy/audit-logs');
      setAuditLogs(aRes.logs || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-sage-100 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 flex items-center gap-2.5">
              <ShieldCheck className="w-8 h-8 text-sage-600" /> Quyền riêng tư & Tự chủ của Bác
            </h2>
            <p className="text-base text-gray-600 mt-1">
              Bác hoàn toàn làm chủ dữ liệu của mình. Bác có thể <strong>bật hoặc tắt</strong> từng quyền chia sẻ bất cứ lúc nào ạ.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-sm">
            <Lock className="w-4 h-4" /> Mã hóa AES-256-GCM
          </span>
        </div>
      </div>

      {/* Consent Toggles */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-3">
        {consent ? (
          CONSENT_ITEMS.map((item) => {
            const enabled = Boolean(consent[item.key]);
            return (
              <div
                key={item.key}
                className={`p-4 sm:p-5 rounded-2xl border-2 flex items-center justify-between gap-4 transition ${
                  enabled ? 'bg-sage-50 border-sage-300' : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-lg font-extrabold text-gray-900">{item.title}</p>
                  <p className="text-sm text-gray-600 mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => toggleConsent(item.key)}
                  className={`shrink-0 px-5 py-3 rounded-2xl font-extrabold text-sm transition ${
                    enabled
                      ? 'bg-sage-600 hover:bg-sage-700 text-white shadow'
                      : 'bg-white hover:bg-gray-100 text-gray-700 border-2 border-gray-300'
                  }`}
                >
                  {enabled ? 'ĐANG BẬT' : 'ĐANG TẮT'}
                </button>
              </div>
            );
          })
        ) : (
          <p className="text-gray-500 py-4">Đang tải thiết lập quyền riêng tư...</p>
        )}
      </div>

      {/* Access Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h3 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-4">
            <Eye className="w-6 h-6 text-blue-600" /> Ai vừa xem hồ sơ của bác?
          </h3>
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {auditLogs.length === 0 ? (
              <p className="text-sm text-gray-500">Chưa có lượt truy cập nào.</p>
            ) : (
              auditLogs.slice(0, 12).map((l) => (
                <div key={l.id} className="p-3 rounded-2xl bg-cream border border-sage-100 text-sm">
                  <div className="flex justify-between gap-2 font-bold text-gray-900">
                    <span>{l.actorName}</span>
                    <span className="text-xs text-gray-500 font-normal">
                      {new Date(l.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mt-0.5">
                    {l.action} — {l.detail}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h3 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-4">
            <History className="w-6 h-6 text-sage-600" /> Lịch sử thay đổi đồng thuận
          </h3>
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {(consent?.history || []).map((h, idx) => (
              <div key={idx} className="p-3 rounded-2xl bg-sage-50 border border-sage-100 text-sm flex gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-sage-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-gray-900 text-xs">{h.actor}</p>
                  <p className="text-xs text-gray-700 mt-0.5">{h.summary}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">{new Date(h.at).toLocaleString('vi-VN')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
