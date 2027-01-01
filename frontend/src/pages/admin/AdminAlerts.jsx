import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Camera,
  Zap,
  CheckCircle2,
  AlertOctagon,
  DoorOpen,
  Activity,
  ArrowUpCircle,
  PhoneCall,
  ShieldCheck,
  ClipboardList,
  BookOpen,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge.jsx';

function getActionChecklist(alert) {
  const level = alert?.riskLevel || 'low';
  const domain = alert?.domain || '';

  if (level === 'critical' || alert?.source === 'sos' || alert?.source === 'camera_sensor') {
    return [
      'Gọi điện ngay cho bác để kiểm tra xem bác có tỉnh táo và bị đau ở đâu không.',
      'Nhắc bác giữ bình tĩnh, không gắng đứng dậy ngay nếu nghi ngờ té ngã.',
      'Nếu không liên lạc được sau 2–3 phút, bấm "Leo thang" để báo người thân dự phòng hoặc gọi cấp cứu 115.',
    ];
  }
  if (domain.includes('Hành chính') || alert?.source?.includes('scam')) {
    return [
      'Gọi hỏi thăm bác xem có ai vừa gọi điện, nhắn tin hoặc gửi đường link lạ không.',
      'Nhắc bác tuyệt đối KHÔNG chuyển tiền, KHÔNG đọc mã OTP và KHÔNG cài đặt ứng dụng lạ.',
      'Nếu cần xác minh thủ tục BHYT/giấy tờ, liên hệ tổng đài BHXH 1900 9068 hoặc cán bộ phường.',
    ];
  }
  if (domain.includes('Dự phòng') || alert?.source === 'vitals' || alert?.source === 'medication') {
    return [
      'Hỏi thăm xem bác đã uống đúng cữ thuốc hôm nay chưa (không uống bù gấp đôi liều).',
      'Nhắc bác ngồi nghỉ yên tĩnh 5–10 phút rồi đo lại huyết áp nếu chỉ số hơi cao.',
      'Lưu lại ghi chú để trao đổi với bác sĩ trong Phiếu Tóm Tắt Trước Khám.',
    ];
  }
  return [
    'Dành vài phút gọi video hoặc nhắn tin hỏi thăm để bác cảm thấy được quan tâm.',
    'Khuyến khích bác tham gia sinh hoạt CLB Người cao tuổi hoặc vận động nhẹ tại nhà.',
  ];
}

export function AdminAlerts() {
  const { activeElderlyId, activeElderly, refreshTick, triggerRefresh } = useOutletContext();
  const { showToast } = useToast();

  const [alerts, setAlerts] = useState([]);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [room, setRoom] = useState('Phòng tắm');
  const [noteMap, setNoteMap] = useState({});

  const loadAlerts = useCallback(async () => {
    if (!activeElderlyId) return;
    try {
      const res = await apiFetch(`/api/alerts?elderlyId=${activeElderlyId}&status=${statusFilter}`);
      const list = res.alerts || [];
      setAlerts(list);
      setSelectedAlert((prev) => {
        if (!prev) return list[0] || null;
        return list.find((item) => item.id === prev.id) || list[0] || null;
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [activeElderlyId, statusFilter, showToast]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts, refreshTick]);

  const simulateCamera = async (eventType) => {
    if (!activeElderlyId) return;
    try {
      const res = await apiFetch('/api/alerts/sensor-simulate', {
        method: 'POST',
        body: { elderlyId: activeElderlyId, room, eventType },
      });
      if (res.alert) setSelectedAlert(res.alert);
      showToast(`Đã mô phỏng tín hiệu cảm biến/camera tại ${room}!`, eventType === 'fall' ? 'danger' : 'warning');
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const runScenario = async (scenario) => {
    if (!activeElderlyId) return;
    try {
      const res = await apiFetch('/api/ai/scenario', {
        method: 'POST',
        body: { elderlyId: activeElderlyId, scenario },
      });
      if (res.alert) setSelectedAlert(res.alert);
      showToast(`Đã chạy ${res.title}`, 'info');
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAction = async (alertId, status) => {
    try {
      await apiFetch(`/api/alerts/${alertId}/handle`, {
        method: 'PATCH',
        body: { status, note: noteMap[alertId] || '' },
      });
      showToast(
        status === 'resolved' ? 'Đã xác nhận xử lý cảnh báo!' : 'Đã đánh dấu đang theo dõi!',
        'success'
      );
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleEscalate = async (alertId) => {
    try {
      const res = await apiFetch(`/api/alerts/${alertId}/escalate`, {
        method: 'POST',
        body: { reason: 'Chưa liên hệ được người phản hồi cấp trước — leo thang điều phối.' },
      });
      showToast(`Đã chuyển tiếp cảnh báo tới: ${res.escalationTarget}`, 'warning', 5000);
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!activeElderlyId) {
    return <p className="text-gray-600">Hãy tạo hồ sơ người cao tuổi trước.</p>;
  }

  const structured = selectedAlert?.structuredJson || {};
  const checklist = getActionChecklist(selectedAlert);
  const escLevel = selectedAlert?.escalationLevel || 1;

  return (
    <div className="space-y-6">
      {/* Camera / Sensor Simulation Panel */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2">
              <Camera className="w-6 h-6 text-sage-600" /> Giám sát Camera Cảm biến & Tình huống mẫu
            </h2>
            <p className="text-sm text-gray-600 mt-1">
              Bảo đảm quyền riêng tư (chỉ nhận diện tư thế/chuyển động, không lưu hình ảnh nhạy cảm). Hồ sơ:{' '}
              <strong>{activeElderly?.fullName}</strong>.
            </p>
          </div>
          <select
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-sage-50 border border-sage-200 text-sm font-bold text-sage-900"
          >
            <option value="Phòng tắm">Phòng tắm</option>
            <option value="Phòng ngủ">Phòng ngủ</option>
            <option value="Phòng khách">Phòng khách</option>
            <option value="Cửa chính">Cửa chính</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          <button
            onClick={() => simulateCamera('fall')}
            className="p-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow"
          >
            <AlertOctagon className="w-5 h-5" /> Thử cảnh báo Té ngã ({room})
          </button>
          <button
            onClick={() => simulateCamera('inactivity')}
            className="p-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow"
          >
            <Activity className="w-5 h-5" /> Thử cảnh báo Bất động lâu
          </button>
          <button
            onClick={() => simulateCamera('door')}
            className="p-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow"
          >
            <DoorOpen className="w-5 h-5" /> Thử mở cửa ban đêm
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-gray-100">
          <span className="text-xs font-bold text-gray-500 uppercase mr-1">Chạy nhanh tình huống mẫu:</span>
          {[
            { id: 'fall', label: '1. Té ngã / Bất thường' },
            { id: 'bp_meds', label: '2. Quên thuốc + HA tăng' },
            { id: 'scam_insurance', label: '3. BHYT / Lừa đảo' },
            { id: 'cognitive', label: '4. Tinh thần & Nhận thức' },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => runScenario(s.id)}
              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-1"
            >
              <Zap className="w-3.5 h-3.5" /> {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Split View: Alert Queue + Human-friendly Response & Escalation Guide */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="text-lg font-extrabold text-gray-900">Danh sách cảnh báo cần người thân xác nhận</h3>
            <div className="flex gap-1.5">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'open', label: 'Chờ xử lý' },
                { id: 'acknowledged', label: 'Đang theo dõi' },
                { id: 'resolved', label: 'Đã xử lý' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setStatusFilter(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    statusFilter === t.id
                      ? 'bg-sage-600 text-white'
                      : 'bg-sage-50 text-sage-800 hover:bg-sage-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
            {alerts.length === 0 ? (
              <p className="text-center text-gray-500 py-8 text-sm">Không có cảnh báo nào.</p>
            ) : (
              alerts.map((a) => {
                const isSelected = selectedAlert?.id === a.id;
                return (
                  <div
                    key={a.id}
                    onClick={() => setSelectedAlert(a)}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition ${
                      isSelected
                        ? 'border-sage-600 bg-sage-50/70 shadow-sm'
                        : a.riskLevel === 'critical' && a.status === 'open'
                          ? 'bg-red-50 border-red-200 hover:border-red-300'
                          : 'bg-cream border-sage-100 hover:border-sage-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <RiskBadge level={a.riskLevel} />
                        <StatusBadge status={a.status} />
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                          Điều phối Cấp {a.escalationLevel || 1}/3
                        </span>
                        <span className="text-xs font-semibold text-gray-500">{a.domain}</span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {new Date(a.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>

                    <h4 className="font-extrabold text-gray-900 text-sm">{a.title}</h4>
                    <p className="text-sm text-gray-700 mt-1">{a.description}</p>

                    {a.handledBy && (
                      <p className="text-xs text-emerald-700 font-semibold mt-2">
                        Đã xử lý bởi {a.handledBy}: {a.handledNote}
                      </p>
                    )}

                    {a.status !== 'resolved' && (
                      <div
                        className="mt-3 pt-3 border-t border-black/5 flex flex-wrap items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          placeholder="Ghi chú xác nhận (VD: Đã gọi bác, bác ổn)..."
                          value={noteMap[a.id] || ''}
                          onChange={(e) => setNoteMap((m) => ({ ...m, [a.id]: e.target.value }))}
                          className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                        {a.status === 'open' && (
                          <button
                            onClick={() => handleAction(a.id, 'acknowledged')}
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                          >
                            Đang theo dõi
                          </button>
                        )}
                        {(a.escalationLevel || 1) < 3 && (
                          <button
                            onClick={() => handleEscalate(a.id)}
                            className="px-3 py-1.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" /> Leo thang Cấp {(a.escalationLevel || 1) + 1}
                          </button>
                        )}
                        <button
                          onClick={() => handleAction(a.id, 'resolved')}
                          className="px-3 py-1.5 rounded-xl bg-sage-600 hover:bg-sage-700 text-white text-xs font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Đã xử lý
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Human-Friendly Action & Escalation Panel (Replaces JSON Inspector) */}
        <div className="xl:col-span-5 bg-white rounded-3xl p-6 border border-sage-200 shadow-sm flex flex-col gap-5">
          {selectedAlert ? (
            <>
              <div className="border-b border-sage-100 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-sage-700">
                    Hướng dẫn xử lý cho Người thân
                  </span>
                  <RiskBadge level={selectedAlert.riskLevel} />
                </div>
                <h3 className="text-lg font-extrabold text-gray-900">{selectedAlert.title}</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Nhóm: <strong>{selectedAlert.domain}</strong>
                  {structured.confidence ? ` • Độ tin cậy nhận diện: ${Math.round(structured.confidence * 100)}%` : ''}
                </p>
              </div>

              {/* Step-by-step Family Checklist */}
              <div className="bg-sage-50 rounded-2xl p-4 border border-sage-200 space-y-2.5">
                <p className="text-sm font-extrabold text-sage-900 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-sage-700" /> Việc người thân nên làm ngay:
                </p>
                <ol className="space-y-2 text-sm text-gray-800">
                  {checklist.map((step, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-sage-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* 3-Tier Escalation Ladder */}
              <div className="space-y-2.5">
                <p className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-red-600" /> Chuỗi liên hệ khẩn cấp (3 cấp):
                </p>
                {[
                  {
                    tier: 1,
                    title: activeElderly?.emergencyContact?.name || 'Người thân chính',
                    phone: activeElderly?.emergencyContact?.phone || '0912345678',
                  },
                  {
                    tier: 2,
                    title: activeElderly?.emergencyContact?.secondaryName || 'Người thân dự phòng / Hàng xóm',
                    phone: activeElderly?.emergencyContact?.secondaryPhone || '0988776655',
                  },
                  {
                    tier: 3,
                    title: 'Trạm Y tế Phường & Cấp cứu toàn quốc',
                    phone: '115',
                  },
                ].map((item) => {
                  const active = escLevel === item.tier;
                  const passed = escLevel > item.tier;
                  return (
                    <div
                      key={item.tier}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 text-sm ${
                        active
                          ? 'bg-red-50 border-red-300 text-red-950 font-bold'
                          : passed
                            ? 'bg-gray-50 border-gray-200 text-gray-400'
                            : 'bg-cream border-sage-100 text-gray-700'
                      }`}
                    >
                      <div>
                        <span className="text-xs uppercase font-extrabold mr-2">Cấp {item.tier}:</span>
                        <span>{item.title}</span>
                      </div>
                      <a
                        href={`tel:${item.phone}`}
                        className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-sage-800 font-bold text-xs shrink-0 hover:bg-sage-50"
                      >
                        Gọi {item.phone}
                      </a>
                    </div>
                  );
                })}
              </div>

              {/* Official Source & Safety Note */}
              <div className="mt-auto space-y-2 pt-3 border-t border-gray-100 text-xs text-gray-600">
                {structured.source_citation && (
                  <p className="flex items-start gap-2">
                    <BookOpen className="w-4 h-4 text-sage-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Nguồn đối chiếu:</strong> {structured.source_citation}
                    </span>
                  </p>
                )}
                {structured.safety_disclaimer && (
                  <p className="flex items-start gap-2 bg-amber-50 p-3 rounded-xl border border-amber-200 text-amber-900">
                    <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{structured.safety_disclaimer}</span>
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="text-center text-gray-500 py-16 text-sm">
              Chọn một cảnh báo bên trái để xem hướng dẫn xử lý chi tiết cho gia đình.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
