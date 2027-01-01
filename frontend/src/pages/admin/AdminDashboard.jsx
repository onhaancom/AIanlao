import React, { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ShieldCheck,
  ShieldAlert,
  Pill,
  Smile,
  BellRing,
  Users,
  CheckCircle2,
  ArrowRight,
  Zap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge.jsx';

export function AdminDashboard() {
  const { activeElderlyId, activeElderly, refreshTick, triggerRefresh } = useOutletContext();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!activeElderlyId) {
      setData(null);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch(`/api/dashboard/overview?elderlyId=${activeElderlyId}`);
      setData(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [activeElderlyId, showToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, refreshTick]);

  const handleResolveAlert = async (alertId) => {
    try {
      await apiFetch(`/api/alerts/${alertId}/handle`, {
        method: 'PATCH',
        body: { status: 'resolved', note: 'Người thân đã gọi điện xác nhận an toàn.' },
      });
      showToast('Đã xác nhận xử lý cảnh báo (Human-in-the-loop)!', 'success');
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const runQuickScenario = async (scenario) => {
    if (!activeElderlyId) return;
    try {
      const res = await apiFetch('/api/ai/scenario', {
        method: 'POST',
        body: { elderlyId: activeElderlyId, scenario },
      });
      showToast(`Đã chạy ${res.title}`, 'info');
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!activeElderlyId) {
    return (
      <div className="bg-white rounded-3xl p-10 border border-sage-100 text-center max-w-xl mx-auto mt-10 shadow-sm">
        <div className="w-16 h-16 rounded-2xl bg-sage-100 text-sage-700 flex items-center justify-center mx-auto mb-4">
          <Users className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-extrabold text-gray-900 mb-2">
          Bắt đầu bằng việc tạo tài khoản cho người cao tuổi
        </h2>
        <p className="text-gray-600 mb-6">
          Người cao tuổi không cần tự đăng ký. Bạn hãy tạo hồ sơ và cấp mã PIN 4 số để người thân đăng nhập ngay nhé!
        </p>
        <Link
          to="/admin/accounts"
          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-bold shadow"
        >
          Tạo tài khoản ngay <ArrowRight className="w-5 h-5" />
        </Link>
      </div>
    );
  }

  const kpis = data?.kpis;
  const isCritical = kpis?.safetyStatus === 'critical';

  return (
    <div className="space-y-6">
      {/* Header Banner + Preset Scenarios for Judges */}
      <div className="bg-sage-800 text-white rounded-3xl p-6 shadow-md flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-sage-600 text-xs font-bold uppercase tracking-wider mb-2">
            Giám sát thời gian thực • {activeElderly?.fullName}
          </span>
          <h2 className="text-2xl font-extrabold">Bảng điều khiển Người thân & Kiểm chứng AI</h2>
          <p className="text-sm text-sage-100 mt-1">
            Mọi hành động từ phía người cao tuổi (SOS, uống thuốc, đo huyết áp, hỏi AI) đều cập nhật trực tiếp tại đây.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={() => runQuickScenario('fall')}
            className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow flex items-center gap-1"
          >
            <Zap className="w-3.5 h-3.5" /> Test 1: Té ngã
          </button>
          <button
            onClick={() => runQuickScenario('bp_meds')}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow flex items-center gap-1"
          >
            <Zap className="w-3.5 h-3.5" /> Test 2: Huyết áp
          </button>
          <button
            onClick={() => runQuickScenario('scam_insurance')}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow flex items-center gap-1"
          >
            <Zap className="w-3.5 h-3.5" /> Test 3: Lừa đảo/BHYT
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className={`rounded-2xl p-5 border shadow-sm ${
            isCritical ? 'bg-red-50 border-red-300' : 'bg-white border-sage-100'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-gray-500">An toàn tại nhà</span>
            {isCritical ? (
              <ShieldAlert className="w-5 h-5 text-red-600" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-teal-600" />
            )}
          </div>
          <p className={`text-2xl font-extrabold ${isCritical ? 'text-red-700' : 'text-teal-700'}`}>
            {isCritical ? 'CẢNH BÁO!' : 'Ổn định'}
          </p>
          <p className="text-xs text-gray-600 mt-1 truncate">{kpis?.safetyMessage || 'Cảm biến mô phỏng'}</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-sage-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-gray-500">Tuân thủ uống thuốc</span>
            <Pill className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-blue-700">
            {kpis ? `${kpis.medsTaken} / ${kpis.medsTotal} liều` : '—'}
          </p>
          <p className="text-xs text-gray-500 mt-1">Tỷ lệ hôm nay: {kpis?.medsRate ?? 0}%</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-sage-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-gray-500">Tinh thần & Nhận thức</span>
            <Smile className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600">
            {kpis?.latestMood?.label?.split(',')[0] || 'Tích cực'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {kpis?.interactionsCount || 0} tương tác AI •{' '}
            {kpis?.avgQuizScore !== null && kpis?.avgQuizScore !== undefined
              ? `Điểm TB: ${kpis.avgQuizScore}`
              : 'Chưa làm bài tập'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-sage-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-gray-500">Cảnh báo cần xử lý</span>
            <BellRing className={`w-5 h-5 ${kpis?.openAlertsCount > 0 ? 'text-red-600' : 'text-gray-400'}`} />
          </div>
          <p
            className={`text-2xl font-extrabold ${
              kpis?.openAlertsCount > 0 ? 'text-red-600' : 'text-gray-800'
            }`}
          >
            {kpis?.openAlertsCount ?? 0}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {kpis?.criticalOpenAlertsCount || 0} mức cao / khẩn cấp
          </p>
        </div>
      </div>

      {/* Trend Anomalies & Smart Alert Digest Banner */}
      {data?.trendAnomalies?.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-5 space-y-2.5">
          <p className="text-sm font-extrabold text-amber-900 uppercase tracking-wide flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600" /> Phát hiện bất thường chuỗi thời gian (Anomaly Detection)
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.trendAnomalies.map((an) => (
              <div key={an.id} className="bg-white rounded-2xl p-3.5 border border-amber-200">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-bold text-amber-800">{an.domain}</span>
                  <RiskBadge level={an.severity} />
                </div>
                <p className="font-bold text-sm text-gray-900">{an.title}</p>
                <p className="text-xs text-gray-600 mt-0.5">{an.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h3 className="text-lg font-extrabold text-gray-900 mb-4">Biểu đồ xu hướng huyết áp (mmHg)</h3>
          <div className="h-64">
            {data?.vitalsTrend?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.vitalsTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E1ECEA" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis domain={[50, 190]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="systolic" name="Tâm thu" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="diastolic" name="Tâm trương" stroke="#2E7D73" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                Chưa có dữ liệu huyết áp
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h3 className="text-lg font-extrabold text-gray-900 mb-4">Tuân thủ uống thuốc 7 ngày (%)</h3>
          <div className="h-64">
            {data?.adherenceTrend?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.adherenceTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E1ECEA" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="rate" name="Tỷ lệ hoàn thành (%)" fill="#2E7D73" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                Chưa có dữ liệu uống thuốc
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 24-Hour Sensor Activity Timeline + Anti-Fatigue Alert Digest */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h3 className="text-lg font-extrabold text-gray-900 mb-1">
            Chuỗi hoạt động 24 giờ (Cảm biến mô phỏng)
          </h3>
          <p className="text-xs text-gray-500 mb-4">
            Giám sát mức vận động theo giờ để phát hiện bất động bất thường sớm.
          </p>
          <div className="h-56">
            {data?.activityTimeline?.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.activityTimeline}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E1ECEA" />
                  <XAxis dataKey="hour" tick={{ fontSize: 11 }} interval={2} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="activity" name="Mức hoạt động" stroke="#2E7D73" fill="#C3DAD6" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-3">
          <h3 className="text-lg font-extrabold text-gray-900">Gom nhóm chống quá tải</h3>
          <p className="text-xs text-gray-500">
            Ưu tiên hiển thị ngay cảnh báo rủi ro cao; gộp thông báo nhẹ theo nhóm chức năng.
          </p>
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between">
            <span className="text-sm font-bold text-red-900">Cần xử lý ngay</span>
            <span className="text-xl font-extrabold text-red-700">{data?.alertDigest?.urgentCount ?? 0}</span>
          </div>
          {(data?.alertDigest?.routineGroups || []).map((g) => (
            <div key={g.domain} className="p-3 rounded-2xl bg-cream border border-sage-100">
              <div className="flex justify-between items-center text-xs font-bold text-sage-800">
                <span>{g.domain}</span>
                <span>{g.count} thông báo</span>
              </div>
              <p className="text-xs text-gray-600 mt-0.5 truncate">{g.latestTitle}</p>
            </div>
          ))}
          {(data?.alertDigest?.routineCount ?? 0) === 0 && (
            <p className="text-xs text-gray-500 text-center py-2">Không có thông báo nhẹ tồn đọng.</p>
          )}
        </div>
      </div>

      {/* Recent Alerts + Upcoming Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-extrabold text-gray-900">Cảnh báo & Sự kiện gần đây</h3>
            <Link to="/admin/alerts" className="text-sm font-bold text-sage-600 hover:underline">
              Xem tất cả & Điều phối xử lý
            </Link>
          </div>
          {loading && !data ? (
            <p className="text-gray-500 text-sm">Đang tải...</p>
          ) : (
            <div className="space-y-3">
              {(data?.recentAlerts || []).map((a) => (
                <div
                  key={a.id}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    a.status === 'open' && (a.riskLevel === 'critical' || a.riskLevel === 'high')
                      ? 'bg-red-50 border-red-200'
                      : 'bg-cream border-sage-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <RiskBadge level={a.riskLevel} />
                      <StatusBadge status={a.status} />
                      <span className="text-xs text-gray-500 font-medium">
                        {new Date(a.createdAt).toLocaleString('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="font-bold text-gray-900 text-sm">{a.title}</p>
                    <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{a.description}</p>
                  </div>
                  {a.status !== 'resolved' && (
                    <button
                      onClick={() => handleResolveAlert(a.id)}
                      className="shrink-0 px-3.5 py-2 rounded-xl bg-sage-600 hover:bg-sage-700 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Xác nhận đã xử lý
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-extrabold text-gray-900">Lịch hẹn sắp tới</h3>
            <Link to="/admin/care-plan" className="text-sm font-bold text-sage-600 hover:underline">
              Quản lý lịch
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.upcomingEvents || []).length === 0 ? (
              <p className="text-sm text-gray-500 py-4 text-center">Chưa có lịch hẹn nào.</p>
            ) : (
              data.upcomingEvents.map((e) => (
                <div key={e.id} className="p-3.5 rounded-2xl bg-cream border border-sage-100">
                  <p className="font-bold text-sm text-gray-900">{e.title}</p>
                  <p className="text-xs text-gray-600 mt-1">
                    {e.date.split('-').reverse().join('/')} lúc {e.time} • {e.location || 'Chưa ghi địa điểm'}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
