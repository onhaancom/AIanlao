import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  HeartHandshake,
  LayoutDashboard,
  BellRing,
  Users,
  CalendarClock,
  FileText,
  BrainCircuit,
  NotebookPen,
  Gauge,
  Lock,
  LogOut,
  Menu,
  X,
  Radio,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, useRealtimeStream } from '../api/client.js';
import { useToast } from './Toast.jsx';

const ADMIN_NAV = [
  { to: '/admin', label: 'Tổng quan giám sát', icon: LayoutDashboard, end: true, roles: ['caregiver', 'medical_staff'] },
  { to: '/admin/alerts', label: 'Cảnh báo & Camera', icon: BellRing, badge: true, roles: ['caregiver', 'medical_staff'] },
  { to: '/admin/accounts', label: 'Tài khoản người cao tuổi', icon: Users, roles: ['caregiver'] },
  { to: '/admin/care-plan', label: 'Lịch thuốc & Lịch hẹn', icon: CalendarClock, roles: ['caregiver'] },
  { to: '/admin/family-notes', label: 'Nhật ký & Lời dặn cho AI', icon: NotebookPen, roles: ['caregiver', 'medical_staff'] },
  { to: '/admin/medical-summary', label: 'Hồ sơ trước khám', icon: FileText, roles: ['caregiver', 'medical_staff'] },
  { to: '/admin/insights', label: 'Nhật ký & Ma trận rủi ro', icon: BrainCircuit, roles: ['caregiver', 'medical_staff'] },
  { to: '/admin/evaluation', label: 'Kiểm thử & Đánh giá AI', icon: Gauge, roles: ['caregiver', 'medical_staff'] },
  { to: '/admin/privacy', label: 'Bảo mật & Đồng thuận', icon: Lock, roles: ['caregiver', 'medical_staff'] },
];

export function AdminLayout() {
  const {
    user,
    managedElderly,
    activeElderly,
    activeElderlyId,
    setActiveElderlyId,
    refreshAccounts,
    logout,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openAlertCount, setOpenAlertCount] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [urgentSosAlert, setUrgentSosAlert] = useState(null);
  const [alarmMuted, setAlarmMuted] = useState(false);
  const dismissedSosIdsRef = React.useRef(new Set());

  // Repeating emergency alarm beep while urgentSosAlert is active and not muted
  useEffect(() => {
    if (!urgentSosAlert || alarmMuted) return;
    let ctx = null;
    const beep = () => {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        ctx = ctx || new AudioCtx();
        if (ctx.state === 'suspended') ctx.resume?.().catch(() => {});
        [880, 660, 880].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.12, ctx.currentTime + i * 0.2);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.2 + 0.18);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + i * 0.2);
          osc.stop(ctx.currentTime + i * 0.2 + 0.19);
        });
      } catch {
        // browser may block autoplay before first click
      }
    };
    beep();
    const interval = setInterval(beep, 2200);
    return () => {
      clearInterval(interval);
      if (ctx) ctx.close?.().catch(() => {});
    };
  }, [urgentSosAlert, alarmMuted]);

  const loadAlertCount = useCallback(async () => {
    if (!activeElderlyId) {
      setOpenAlertCount(0);
      return;
    }
    try {
      const data = await apiFetch(`/api/alerts?elderlyId=${activeElderlyId}&status=open`);
      const openList = data.alerts || [];
      setOpenAlertCount(data.openCount ?? openList.length);

      // Polling fallback for Render / GitHub Pages where SSE may drop or buffer:
      const urgent = openList.find(
        (a) =>
          (a.riskLevel === 'critical' ||
            a.priority === 'HIGHEST' ||
            a.source === 'sos' ||
            a.source === 'wearable_sos') &&
          !dismissedSosIdsRef.current.has(a.id)
      );
      if (urgent) {
        setUrgentSosAlert((prev) => {
          if (prev?.id === urgent.id) return prev;
          setAlarmMuted(false);
          return {
            ...urgent,
            elderlyName: activeElderly?.fullName || 'Người cao tuổi',
          };
        });
      }
    } catch {
      // ignore
    }
  }, [activeElderlyId, activeElderly?.fullName]);

  useEffect(() => {
    loadAlertCount();
  }, [loadAlertCount, refreshTick]);

  // Keep polling every 4s so urgent SOS alerts ALWAYS trigger even if SSE drops on Render
  useEffect(() => {
    if (!activeElderlyId) return;
    const poll = setInterval(loadAlertCount, 4000);
    return () => clearInterval(poll);
  }, [activeElderlyId, loadAlertCount]);

  const sseConnected = useRealtimeStream((eventName, payload) => {
    if (eventName === 'alert:created') {
      const alert = payload?.alert;
      const urgent =
        payload?.urgent ||
        alert?.riskLevel === 'critical' ||
        alert?.priority === 'HIGHEST' ||
        alert?.source === 'sos' ||
        alert?.source === 'wearable_sos';
      if (urgent && alert) {
        setAlarmMuted(false);
        setUrgentSosAlert({
          ...alert,
          elderlyName: payload?.elderlyName || activeElderly?.fullName || 'Người cao tuổi',
        });
      }
      showToast(
        `${urgent ? 'KHẨN CẤP SOS: ' : 'Cảnh báo mới: '}${alert?.title || 'Có sự kiện cần kiểm tra'}`,
        urgent ? 'danger' : 'warning',
        urgent ? 8000 : 4500
      );
    } else if (eventName === 'accounts:updated') {
      refreshAccounts();
    } else if (eventName === 'safety:updated' && payload?.alert?.source === 'check_in') {
      setUrgentSosAlert(null);
      showToast(`${payload.safetyMessage || 'Người cao tuổi đã check-in an toàn'}`, 'success');
    }
    setRefreshTick((t) => t + 1);
  });

  const handleAcknowledgeSos = async () => {
    const a = urgentSosAlert;
    if (a?.id) dismissedSosIdsRef.current.add(a.id);
    setUrgentSosAlert(null);
    setAlarmMuted(true);
    if (!a?.id) return;
    try {
      await apiFetch(`/api/alerts/${a.id}/handle`, {
        method: 'PATCH',
        body: { status: 'acknowledged', note: 'Người thân đã nhận cảnh báo SOS khẩn cấp và đang gọi lại.' },
      });
      setRefreshTick((t) => t + 1);
      navigate('/admin/alerts');
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="p-5 border-b border-sage-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sage-600 text-white flex items-center justify-center shadow">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-extrabold text-sage-900 leading-tight">An Lão AI</h1>
            <p className="text-xs text-sage-600 font-semibold">
              {user?.role === 'medical_staff' ? 'Cổng Bác sĩ / Y tế' : 'Cổng Gia đình & Chăm sóc'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {ADMIN_NAV.filter((item) => !item.roles || item.roles.includes(user?.role)).map(
          ({ to, label, icon: Icon, end, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold transition ${
                isActive
                  ? 'bg-sage-600 text-white shadow-sm'
                  : 'text-gray-700 hover:bg-sage-50 hover:text-sage-800'
              }`
            }
          >
            <span className="flex items-center gap-3">
              <Icon className="w-5 h-5 shrink-0" />
              <span>{label}</span>
            </span>
            {badge && openAlertCount > 0 && (
              <span className="px-2 py-0.5 text-xs font-extrabold rounded-full bg-red-600 text-white">
                {openAlertCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer user card */}
      <div className="p-4 border-t border-sage-100 bg-sage-50/60">
        <div className="mb-3">
          <p className="text-sm font-bold text-gray-800 truncate">{user?.fullName}</p>
          <p className="text-xs text-gray-500 truncate">{user?.email}</p>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white hover:bg-red-50 text-gray-700 hover:text-red-700 border border-gray-200 hover:border-red-200 text-sm font-semibold transition"
        >
          <LogOut className="w-4 h-4" />
          Đăng xuất
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-cream">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col bg-white border-r border-sage-100 shrink-0 no-print sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-sage-100 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-sage-50 text-sage-800 hover:bg-sage-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-semibold text-gray-500 hidden sm:inline">
                Đang theo dõi:
              </span>
              {managedElderly.length > 0 ? (
                <select
                  value={activeElderlyId}
                  onChange={(e) => setActiveElderlyId(e.target.value)}
                  className="text-sm font-bold text-sage-900 bg-sage-50 border border-sage-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sage-500 max-w-[220px]"
                >
                  {managedElderly.map((el) => (
                    <option key={el.id} value={el.id}>
                      {el.fullName} ({new Date().getFullYear() - (el.birthYear || 1952)}t)
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-sm font-semibold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                  Chưa có hồ sơ người cao tuổi
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-full border ${
                sseConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-100 text-gray-500 border-gray-200'
              }`}
            >
              <Radio className={`w-3.5 h-3.5 ${sseConnected ? 'animate-pulse' : ''}`} />
              {sseConnected ? 'Thời gian thực' : 'Đang đồng bộ'}
            </span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto">
          <Outlet
            context={{
              activeElderly,
              activeElderlyId,
              managedElderly,
              refreshTick,
              triggerRefresh: () => setRefreshTick((t) => t + 1),
              refreshAccounts,
            }}
          />
        </main>
      </div>

      {/* FULL-SCREEN URGENT SOS ALARM OVERLAY FOR CAREGIVER */}
      {urgentSosAlert && (
        <div className="fixed inset-0 z-[100] bg-red-900/85 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl max-w-xl w-full p-7 sm:p-8 border-8 border-red-600 shadow-2xl text-center space-y-5 animate-pulse">
            <div className="w-24 h-24 rounded-full bg-red-600 text-white mx-auto flex items-center justify-center shadow-xl">
              <BellRing className="w-12 h-12" />
            </div>
            <div>
              <p className="text-sm font-extrabold uppercase tracking-wider text-red-600">
                CẢNH BÁO SOS KHẨN CẤP — ƯU TIÊN CAO NHẤT
              </p>
              <h2 className="text-3xl font-extrabold text-gray-900 mt-1">
                {urgentSosAlert.elderlyName}
              </h2>
              <p className="text-lg font-bold text-red-700 mt-2">{urgentSosAlert.title}</p>
              <p className="text-sm text-gray-700 mt-1">{urgentSosAlert.description}</p>
              <p className="text-xs text-gray-500 mt-2">
                Thời gian: {new Date(urgentSosAlert.createdAt || Date.now()).toLocaleTimeString('vi-VN')}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {activeElderly?.phone && (
                <a
                  href={`tel:${activeElderly.phone}`}
                  className="py-4 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-lg shadow-lg"
                >
                  Gọi ngay ({activeElderly.phone})
                </a>
              )}
              <button
                onClick={handleAcknowledgeSos}
                className="py-4 px-5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-lg shadow-lg"
              >
                Đã nhận tin & Xử lý
              </button>
            </div>
            <button
              onClick={() => setAlarmMuted((m) => !m)}
              className="text-sm font-bold text-gray-600 hover:text-gray-900 underline"
            >
              {alarmMuted ? 'Bật lại còi báo động' : 'Tắt tiếng còi báo động'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
