import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  HeartHandshake,
  LogOut,
  PhoneCall,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { apiFetch, getOfflineQueueCount, useRealtimeStream } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SosModal } from './SosModal.jsx';
import { useToast } from './Toast.jsx';

function playReminderChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.22 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.22);
      osc.stop(ctx.currentTime + idx * 0.22 + 0.38);
    });
  } catch {
    // ignore audio errors
  }
}

const NOTIFIED_EVENTS_KEY = 'anlao_notified_events';
const PROACTIVE_GREETINGS = [
  'Bác ơi, hôm nay trời mát hay nắng ạ? Bác có khỏe không?',
  'Bác ơi, hôm nay bác ăn món gì ngon thế? Kể cho con nghe với nhé!',
  'Tối qua bác ngủ có ngon không ạ? Con hỏi thăm bác một chút nha.',
  'Hôm nay bác có xem phim hay nghe nhạc gì vui không ạ?',
];

export function ElderlyLayout() {
  const { user, logout, refreshMe } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [sosOpen, setSosOpen] = useState(false);
  const [autoFallTrigger, setAutoFallTrigger] = useState(false);
  const [offlineCount, setOfflineCount] = useState(() => getOfflineQueueCount());
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [dueReminder, setDueReminder] = useState(null);
  const [distressVoiceOn, setDistressVoiceOn] = useState(true);
  const [proactivePrompt, setProactivePrompt] = useState(null);

  const loadCalendar = () => {
    apiFetch('/api/calendar')
      .then((res) => setCalendarEvents(res.events || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadCalendar();
  }, []);

  useRealtimeStream((evt) => {
    if (evt === 'calendar:updated') loadCalendar();
  });

  // Global reminder watcher: checks every 15s and rings + speaks when an event is due
  useEffect(() => {
    const checkDue = () => {
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      let notified = {};
      try {
        notified = JSON.parse(localStorage.getItem(NOTIFIED_EVENTS_KEY) || '{}');
      } catch {
        notified = {};
      }

      const nowMs = now.getTime();
      const match = calendarEvents.find((evt) => {
        const key = `${evt.id}_${evt.date}_${evt.time}`;
        if (notified[key]) return false;
        if (evt.dueAtIso) {
          const dueMs = new Date(evt.dueAtIso).getTime();
          return nowMs >= dueMs && nowMs - dueMs < 10 * 60 * 1000;
        }
        return evt.date === todayStr && evt.time === nowTime;
      });

      if (match) {
        const key = `${match.id}_${match.date}_${match.time}`;
        notified[key] = true;
        localStorage.setItem(NOTIFIED_EVENTS_KEY, JSON.stringify(notified));
        setDueReminder(match);
        playReminderChime();
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(
            `Bác ơi, đã đến giờ ${match.title} lúc ${match.time}${match.location ? ` tại ${match.location}` : ''} rồi ạ!`
          );
          u.lang = 'vi-VN';
          u.rate = 0.88;
          window.speechSynthesis.speak(u);
        }
      }
    };

    checkDue();
    const timer = setInterval(checkDue, 1000);
    return () => clearInterval(timer);
  }, [calendarEvents]);

  const handleSnoozeReminder = async () => {
    const evt = dueReminder;
    setDueReminder(null);
    if (!evt) return;
    const snoozeDate = new Date(Date.now() + 5 * 60 * 1000);
    const dStr = `${snoozeDate.getFullYear()}-${String(snoozeDate.getMonth() + 1).padStart(2, '0')}-${String(snoozeDate.getDate()).padStart(2, '0')}`;
    const tStr = `${String(snoozeDate.getHours()).padStart(2, '0')}:${String(snoozeDate.getMinutes()).padStart(2, '0')}`;
    try {
      await apiFetch(`/api/calendar/${evt.id}`, {
        method: 'PUT',
        body: { date: dStr, time: tStr },
      });
      loadCalendar();
      showToast(`Con sẽ nhắc lại "${evt.title}" lúc ${tStr} ạ!`, 'info');
    } catch {
      // ignore
    }
  };

  const isHome = location.pathname === '/elderly' || location.pathname === '/elderly/';
  const isEmergencyMode = user?.safetyStatus === 'critical';

  // Automatic proactive check-in (popup + gentle chime + voice + browser notification)
  useEffect(() => {
    if (isEmergencyMode || dueReminder) return;
    const timer = setTimeout(() => {
      const text = PROACTIVE_GREETINGS[Math.floor(Math.random() * PROACTIVE_GREETINGS.length)];
      setProactivePrompt(text);
      playReminderChime();
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('An Lão AI hỏi thăm bác', { body: text });
        } catch {
          // ignore
        }
      }
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'vi-VN';
          u.rate = 0.9;
          window.speechSynthesis.speak(u);
        } catch {
          // ignore autoplay block
        }
      }
    }, 45000); // 45s demo interval
    return () => clearTimeout(timer);
  }, [isEmergencyMode, dueReminder, location.pathname]);

  // Auto-broadcast repeating Vietnamese distress callout so nearby neighbors can hear and help!
  useEffect(() => {
    if (!isEmergencyMode || !distressVoiceOn || !('speechSynthesis' in window)) return;
    const shout = () => {
      try {
        window.speechSynthesis.cancel();
        const addr = user?.address ? ` tại ${user.address}` : '';
        const msg = new SpeechSynthesisUtterance(
          `Cứu tôi với! ${user?.fullName || 'Người cao tuổi'} đang cần giúp đỡ khẩn cấp${addr}. Xin hàng xóm giúp đỡ ngay!`
        );
        msg.lang = 'vi-VN';
        msg.rate = 0.92;
        msg.volume = 1;
        window.speechSynthesis.speak(msg);
      } catch {
        // ignore speech errors
      }
    };
    shout();
    const timer = setInterval(shout, 7500);
    return () => {
      clearInterval(timer);
      window.speechSynthesis.cancel();
    };
  }, [isEmergencyMode, distressVoiceOn, user?.fullName, user?.address]);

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
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full sm:w-auto">
                <button
                  onClick={() => setDistressVoiceOn((v) => !v)}
                  className="py-3.5 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-gray-900 font-extrabold text-sm shadow flex items-center justify-center gap-1.5"
                >
                  <BellRing className="w-5 h-5" /> {distressVoiceOn ? 'Tắt loa kêu cứu' : 'Phát loa kêu cứu'}
                </button>
                <button
                  onClick={openSos}
                  className="py-3.5 px-4 rounded-2xl bg-white text-red-700 font-extrabold text-sm shadow flex items-center justify-center gap-1.5"
                >
                  <PhoneCall className="w-5 h-5" /> Gọi người thân
                </button>
                <button
                  onClick={handleIAmOkay}
                  className="col-span-2 sm:col-span-1 py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow flex items-center justify-center gap-1.5"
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
        An Lão AI — Trợ lý Sống Độc Lập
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

      {/* Automatic Proactive Friendly Check-in Popup */}
      {proactivePrompt && !isEmergencyMode && !dueReminder && (
        <div className="fixed bottom-5 left-5 right-5 sm:left-auto sm:right-5 sm:max-w-sm z-40 bg-white rounded-3xl p-5 border-2 border-sage-400 shadow-2xl space-y-3 no-print">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <BellRing className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase text-sage-700">An Lão AI hỏi thăm bác</p>
              <p className="text-base font-bold text-gray-900 mt-0.5 leading-snug">{proactivePrompt}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                setProactivePrompt(null);
                navigate('/elderly/assistant');
              }}
              className="py-2.5 rounded-xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm"
            >
              Trò chuyện ngay
            </button>
            <button
              onClick={() => {
                if ('speechSynthesis' in window) window.speechSynthesis.cancel();
                setProactivePrompt(null);
              }}
              className="py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-sm"
            >
              Để sau
            </button>
          </div>
        </div>
      )}

      {/* Global Calendar Reminder Alarm Modal */}
      {dueReminder && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-7 text-center shadow-2xl border-4 border-amber-300 space-y-5">
            <div className="w-20 h-20 rounded-full bg-amber-100 text-amber-600 mx-auto flex items-center justify-center animate-bounce">
              <BellRing className="w-10 h-10" />
            </div>
            <div>
              <p className="text-sm font-extrabold uppercase text-amber-700">Đã đến giờ hẹn ({dueReminder.time})</p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1">{dueReminder.title}</h3>
              {dueReminder.location && (
                <p className="text-base text-gray-600 mt-1">Địa điểm: {dueReminder.location}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={handleSnoozeReminder}
                className="py-4 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-extrabold text-lg"
              >
                Nhắc lại 5 phút
              </button>
              <button
                onClick={() => {
                  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
                  setDueReminder(null);
                }}
                className="py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-lg shadow"
              >
                Đã rõ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
