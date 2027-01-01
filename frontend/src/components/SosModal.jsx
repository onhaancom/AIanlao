import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  PhoneCall,
  X,
  ShieldAlert,
  Watch,
  Smartphone,
  CheckCircle2,
  AlertOctagon,
} from 'lucide-react';
import { apiFetch, enqueueOfflineAction } from '../api/client.js';
import { useToast } from './Toast.jsx';

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 180);
  } catch {
    // ignore audio errors
  }
}

export function SosModal({ open, onClose, emergencyContact, onTriggered, initialAutoFall = false }) {
  const [sending, setSending] = useState(false);
  const [countdown, setCountdown] = useState(null); // number | null
  const [fallContext, setFallContext] = useState(null); // { sourceType, peakG, room }
  const timerRef = useRef(null);
  const { showToast } = useToast();

  const stopCountdown = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdown(null);
    setFallContext(null);
  }, []);

  const triggerHighestSos = useCallback(
    async (ctx = null) => {
      stopCountdown();
      setSending(true);
      try {
        if (ctx) {
          await apiFetch('/api/alerts/wearable-impact', {
            method: 'POST',
            body: {
              sourceType: ctx.sourceType || 'wearable',
              peakG: ctx.peakG || 3.8,
              stillnessSeconds: 15,
              userResponded: false,
              room: ctx.room || 'Trong nhà',
            },
          });
        } else {
          await apiFetch('/api/alerts/sos', {
            method: 'POST',
            body: { note: 'Người cao tuổi bấm nút GỌI KHẨN CẤP (SOS ưu tiên cao nhất).' },
          });
        }
        showToast('ĐÃ GỬI SOS ƯU TIÊN CAO NHẤT TỚI NGƯỜI THÂN!', 'danger', 6000);
        onTriggered?.();
        onClose();
      } catch (err) {
        if (!navigator.onLine || err.name === 'TypeError') {
          enqueueOfflineAction('/api/alerts/sos', 'POST', {
            note: 'SOS khẩn cấp (lưu khi mất mạng).',
          });
          showToast('Mất mạng — đã lưu SOS cục bộ, tự gửi ngay khi có sóng!', 'warning', 6000);
          onClose();
        } else {
          showToast(err.message, 'error');
        }
      } finally {
        setSending(false);
      }
    },
    [onClose, onTriggered, showToast, stopCountdown]
  );

  const startWearableCountdown = useCallback(
    (sourceType = 'wearable', peakG = 3.9, room = 'Phòng tắm') => {
      stopCountdown();
      setFallContext({ sourceType, peakG, room });
      setCountdown(15);
      playBeep();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(
          'Phát hiện va chạm mạnh! Nếu bác vẫn ổn, hãy bấm nút màu xanh Tôi vẫn ổn. Nếu không, con sẽ tự gọi khẩn cấp sau 15 giây.'
        );
        u.lang = 'vi-VN';
        u.rate = 0.9;
        window.speechSynthesis.speak(u);
      }
    },
    [stopCountdown]
  );

  // Start countdown immediately if opened by real DeviceMotion spike
  useEffect(() => {
    if (open && initialAutoFall) {
      startWearableCountdown('phone', 4.1, 'Điện thoại (gia tốc kế)');
    }
    if (!open) {
      stopCountdown();
    }
  }, [open, initialAutoFall, startWearableCountdown, stopCountdown]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      triggerHighestSos(fallContext);
      return;
    }
    timerRef.current = setTimeout(() => {
      if (countdown <= 5) playBeep();
      setCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [countdown, fallContext, triggerHighestSos]);

  const handleCancelSafe = async () => {
    const ctx = fallContext;
    stopCountdown();
    if (ctx) {
      try {
        await apiFetch('/api/alerts/wearable-impact', {
          method: 'POST',
          body: {
            sourceType: ctx.sourceType,
            peakG: ctx.peakG,
            stillnessSeconds: 2,
            userResponded: true,
            room: ctx.room,
          },
        });
        showToast('Đã hủy báo động — con ghi nhận bác vẫn an toàn!', 'success');
      } catch {
        // non-blocking
      }
    }
    onClose();
  };

  const simulatePhoneDrop = async () => {
    try {
      const res = await apiFetch('/api/alerts/wearable-impact', {
        method: 'POST',
        body: {
          sourceType: 'phone',
          peakG: 3.1,
          stillnessSeconds: 2,
          userResponded: false,
          room: 'Phòng khách',
        },
      });
      showToast(res.message || 'Đã lọc báo giả: Chỉ là rớt điện thoại!', 'success', 5500);
      onClose();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 text-center shadow-2xl border-4 border-red-300 relative">
        {countdown === null && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full text-gray-400 hover:bg-gray-100"
            aria-label="Đóng"
          >
            <X className="w-6 h-6" />
          </button>
        )}

        {countdown !== null ? (
          /* ========= 15s WEARABLE FALL GRACE COUNTDOWN ========= */
          <div className="space-y-5">
            <div className="w-28 h-28 rounded-full bg-red-600 text-white mx-auto flex flex-col items-center justify-center shadow-xl animate-pulse">
              <span className="text-5xl font-extrabold leading-none">{countdown}</span>
              <span className="text-xs font-bold uppercase mt-1">giây</span>
            </div>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-red-700">
              Phát hiện nghi té ngã!
            </h3>
            <p className="text-lg text-gray-700 leading-relaxed">
              Nếu bác <strong>chỉ rớt điện thoại</strong> hoặc vẫn bình thường, bấm nút màu xanh bên dưới để hủy báo động.
            </p>
            <div className="grid grid-cols-1 gap-3 pt-2">
              <button
                onClick={handleCancelSafe}
                className="py-5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-2xl shadow-lg flex items-center justify-center gap-3 active:scale-95 transition"
              >
                <CheckCircle2 className="w-8 h-8" /> TÔI VẪN ỔN — HỦY
              </button>
              <button
                onClick={() => triggerHighestSos(fallContext)}
                disabled={sending}
                className="py-5 px-6 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-2xl shadow-lg flex items-center justify-center gap-3 active:scale-95 transition"
              >
                <AlertOctagon className="w-8 h-8" /> GỌI KHẨN CẤP NGAY
              </button>
            </div>
          </div>
        ) : (
          /* ========= NORMAL HIGHEST-PRIORITY SOS MODAL ========= */
          <div className="space-y-4">
            <div className="w-20 h-20 rounded-full bg-red-100 text-red-600 mx-auto flex items-center justify-center animate-bounce">
              <PhoneCall className="w-10 h-10" />
            </div>

            <h3 className="text-2xl sm:text-3xl font-extrabold text-red-700">
              GỌI KHẨN CẤP (SOS)
            </h3>
            <p className="text-base sm:text-lg text-gray-700 leading-relaxed">
              <strong>Quyền ưu tiên cao nhất:</strong> Gửi báo động đỏ trực tiếp tới{' '}
              <strong className="text-gray-900">{emergencyContact?.name || 'Người thân'}</strong>
              {emergencyContact?.phone ? ` (${emergencyContact.phone})` : ''} ngay cả khi đang gom nhóm thông báo.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                onClick={() => triggerHighestSos(null)}
                disabled={sending}
                className="py-5 px-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xl shadow-lg flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-60"
              >
                <PhoneCall className="w-6 h-6" /> {sending ? 'Đang gửi...' : 'BÁO SOS NGAY'}
              </button>
              <a
                href="tel:115"
                className="py-5 px-4 rounded-2xl bg-gray-900 hover:bg-black text-white font-extrabold text-xl shadow-lg flex items-center justify-center gap-2 transition"
              >
                GỌI 115
              </a>
            </div>

            {/* Smart Phone Drop vs Wearable Fall Sensor Test */}
            <div className="pt-4 border-t border-gray-200 space-y-2 text-left">
              <p className="text-xs font-extrabold uppercase text-gray-500">
                Kiểm tra cảm biến gia tốc (Vòng tay vs Rớt điện thoại):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={simulatePhoneDrop}
                  className="p-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold flex items-center gap-2"
                >
                  <Smartphone className="w-4 h-4 shrink-0" /> Thử: Rớt điện thoại (tự lọc)
                </button>
                <button
                  type="button"
                  onClick={() => startWearableCountdown('wearable', 4.2, 'Phòng tắm')}
                  className="p-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-2"
                >
                  <Watch className="w-4 h-4 shrink-0" /> Thử: Vòng tay ngã (15s)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-left">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Cơ chế chống báo giả: Chỉ tự phát SOS khi có va chạm mạnh kèm bất động hoặc bác không bấm hủy trong 15 giây.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
