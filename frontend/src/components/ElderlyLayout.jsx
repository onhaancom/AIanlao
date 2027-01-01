import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  HeartHandshake,
  ArrowLeft,
  PhoneCall,
  LogOut,
  CheckCircle2,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, getOfflineQueueCount } from '../api/client.js';
import { useToast } from './Toast.jsx';
import { SosModal } from './SosModal.jsx';

export function ElderlyLayout() {
  const { user, logout, refreshMe } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [sosOpen, setSosOpen] = useState(false);
  const [autoFallTrigger, setAutoFallTrigger] = useState(false);
  const [offlineCount, setOfflineCount] = useState(() => getOfflineQueueCount());

  const isHome = location.pathname === '/elderly' || location.pathname === '/elderly/';
  const isEmergencyMode = user?.safetyStatus === 'critical';

  useEffect(() => {
    const sync = () => setOfflineCount(getOfflineQueueCount());
    window.addEventListener('anlao:offline-queue-changed', sync);
    window.addEventListener('online', sync);
    return () => {
      window.removeEventListener('anlao:offline-queue-changed', sync);
      window.removeEventListener('online', sync);
    };
  }, []);

  // Optional real phone accelerometer listener (triggers 15s grace countdown on strong shock spike)
  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;
    let lastAlertAt = 0;
    const onMotion = (e) => {
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      const magG = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2) / 9.81;
      if (magG > 4.2 && Date.now() - lastAlertAt > 30000) {
        lastAlertAt = Date.now();
        setAutoFallTrigger(true);
        setSosOpen(true);
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleIAmOkay = async () => {
    try {
      await apiFetch('/api/alerts/check-in', { method: 'POST' });
      showToast('Con đã báo "Bác ổn" tới người thân và tắt chế độ khẩn cấp ạ!', 'success');
      refreshMe();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const openSos = () => {
    setAutoFallTrigger(false);
    setSosOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-cream">
      {/* Ultra-simple Top Bar (NO crowded tab bar!) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-sage-100 shadow-sm no-print">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {!isHome && !isEmergencyMode ? (
                <Link
                  to="/elderly"
                  className="px-4 py-2.5 rounded-2xl bg-sage-100 hover:bg-sage-200 text-sage-900 font-extrabold text-base flex items-center gap-2 shrink-0 transition"
                >
                  <ArrowLeft className="w-5 h-5" />
                  <span>Trang chủ</span>
                </Link>
              ) : (
                <Link to="/elderly" className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-sage-600 text-white flex items-center justify-center shadow shrink-0">
                    <HeartHandshake className="w-7 h-7" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-xl font-extrabold text-sage-900 truncate leading-tight">
                      An Lão AI
                    </h1>
                    <p className="text-sm text-sage-700 font-medium truncate">
                      {user?.nickname || user?.fullName || 'Bác'}
                    </p>
                  </div>
                </Link>
              )}

              {offlineCount > 0 && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold border border-amber-300">
                  <WifiOff className="w-3.5 h-3.5" /> Chờ gửi ({offlineCount})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={openSos}
                className="px-5 py-3 rounded-2xl bg-red-600 hover:bg-red-700 active:scale-95 text-white font-extrabold text-base sm:text-lg shadow-md flex items-center gap-2 transition"
              >
                <PhoneCall className="w-5 h-5" />
                <span>SOS</span>
              </button>
              <button
                onClick={handleLogout}
                title="Đăng xuất"
                className="px-3.5 py-3 rounded-2xl bg-sage-50 hover:bg-sage-100 text-sage-800 font-bold text-sm flex items-center gap-1.5 border border-sage-200 transition"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Thoát</span>
              </button>
            </div>
          </div>

          {/* Emergency Low-Cognitive-Load Banner */}
          {isEmergencyMode && (
            <div className="mt-3 p-4 rounded-3xl bg-red-600 text-white shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-center sm:text-left">
                <p className="text-lg font-extrabold">Đang bật chế độ KHẨN CẤP</p>
                <p className="text-sm text-red-100">Chỉ giữ 2 nút lớn để bác dễ bấm nhất.</p>
              </div>
              <div className="grid grid-cols-2 gap-3 w-full sm:w-auto">
                <button
                  onClick={openSos}
                  className="py-3.5 px-5 rounded-2xl bg-white text-red-700 font-extrabold text-base shadow flex items-center justify-center gap-2"
                >
                  <PhoneCall className="w-5 h-5" /> Gọi người thân
                </button>
                <button
                  onClick={handleIAmOkay}
                  className="py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base shadow flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-5 h-5" /> Tôi vẫn ổn
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6">
        <Outlet context={{ openSos }} />
      </main>

      <footer className="mt-auto py-4 px-4 text-center text-xs text-gray-500 border-t border-sage-100 bg-white no-print">
        An Lão AI — Trợ lý Sống Độc Lập • Quyền SOS luôn được ưu tiên cao nhất.
      </footer>

      <SosModal
        open={sosOpen}
        initialAutoFall={autoFallTrigger}
        onClose={() => {
          setSosOpen(false);
          setAutoFallTrigger(false);
        }}
        emergencyContact={user?.emergencyContact}
        onTriggered={() => refreshMe()}
      />
    </div>
  );
}
