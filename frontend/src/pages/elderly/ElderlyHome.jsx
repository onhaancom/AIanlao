import React, { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  PhoneCall,
  Mic,
  HeartPulse,
  Users,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../components/Toast.jsx';

function formatGreeting(name) {
  const h = new Date().getHours();
  if (h < 11) return `Chào buổi sáng ${name}!`;
  if (h < 14) return `Chào buổi trưa ${name}!`;
  if (h < 18) return `Chào buổi chiều ${name}!`;
  return `Chào buổi tối ${name}!`;
}

export function ElderlyHome() {
  const { user, refreshMe } = useAuth();
  const { openSos } = useOutletContext();
  const { showToast } = useToast();
  const [dateStr, setDateStr] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      setDateStr(
        `${days[now.getDay()]}, ${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`
      );
    };
    update();
  }, []);

  const handleCheckIn = async () => {
    setCheckingIn(true);
    try {
      await apiFetch('/api/alerts/check-in', { method: 'POST' });
      showToast('Con đã báo "Bác ổn" tới người thân rồi ạ!', 'success');
      refreshMe();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Simple Warm Greeting */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sage-600 font-bold text-base">{dateStr}</p>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-sage-900 mt-1">
            {formatGreeting(user?.nickname || 'bác')}
          </h2>
        </div>
        <button
          onClick={handleCheckIn}
          disabled={checkingIn}
          className="px-6 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-extrabold text-lg shadow-md flex items-center justify-center gap-2 shrink-0 transition"
        >
          <CheckCircle2 className="w-6 h-6" />
          <span>{checkingIn ? 'Đang gửi...' : 'Bác vẫn ổn'}</span>
        </button>
      </div>

      {/* ONLY 5 GIANT BUTTONS FOR ELDERLY USERS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {/* Button 1: SOS (Full width, highest priority!) */}
        <button
          onClick={openSos}
          className="sm:col-span-2 w-full py-9 px-8 rounded-3xl bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white shadow-xl flex flex-col sm:flex-row items-center justify-center gap-4 border-4 border-red-300 transition"
        >
          <div className="w-20 h-20 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <PhoneCall className="w-11 h-11" />
          </div>
          <div className="text-center sm:text-left">
            <span className="block text-3xl sm:text-4xl font-extrabold tracking-tight">
              GỌI KHẨN CẤP (SOS)
            </span>
            <span className="block text-base sm:text-lg text-red-100 font-semibold mt-1">
              Ưu tiên cao nhất • Cảm biến vòng tay & báo ngay người thân
            </span>
          </div>
        </button>

        {/* Button 2: Voice Assistant */}
        <Link
          to="/elderly/assistant"
          className="p-8 rounded-3xl bg-sage-600 hover:bg-sage-700 active:scale-[0.98] text-white shadow-lg flex flex-col items-center justify-center text-center gap-3 min-h-[190px] transition"
        >
          <div className="w-18 h-18 p-4 rounded-2xl bg-white/15">
            <Mic className="w-11 h-11" />
          </div>
          <span className="text-2xl sm:text-3xl font-extrabold">Trợ lý giọng nói</span>
          <span className="text-sm sm:text-base text-sage-100 font-medium">
            Hỏi báo VnExpress, đặt lịch & báo uống thuốc
          </span>
        </Link>

        {/* Button 3: Medications & Health Journal */}
        <Link
          to="/elderly/medications"
          className="p-8 rounded-3xl bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white shadow-lg flex flex-col items-center justify-center text-center gap-3 min-h-[190px] transition"
        >
          <div className="p-4 rounded-2xl bg-white/15">
            <HeartPulse className="w-11 h-11" />
          </div>
          <span className="text-2xl sm:text-3xl font-extrabold">Thuốc & Nhật ký sức khỏe</span>
          <span className="text-sm sm:text-base text-teal-100 font-medium">
            Đánh dấu uống thuốc, đo huyết áp & lịch khám
          </span>
        </Link>

        {/* Button 4: Linked Contacts / Quick Call */}
        <Link
          to="/elderly/contacts"
          className="p-8 rounded-3xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white shadow-lg flex flex-col items-center justify-center text-center gap-3 min-h-[190px] transition"
        >
          <div className="p-4 rounded-2xl bg-white/15">
            <Users className="w-11 h-11" />
          </div>
          <span className="text-2xl sm:text-3xl font-extrabold">Gọi người thân</span>
          <span className="text-sm sm:text-base text-blue-100 font-medium">
            Danh bạ gọi nhanh con cháu, bác sĩ & 115
          </span>
        </Link>

        {/* Button 5: Utilities, Safety & Settings */}
        <Link
          to="/elderly/more"
          className="p-8 rounded-3xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white shadow-lg flex flex-col items-center justify-center text-center gap-3 min-h-[190px] transition"
        >
          <div className="p-4 rounded-2xl bg-white/20">
            <ShieldCheck className="w-11 h-11" />
          </div>
          <span className="text-2xl sm:text-3xl font-extrabold">An toàn & Cài đặt</span>
          <span className="text-sm sm:text-base text-amber-50 font-medium">
            Lừa đảo, BHYT, đố vui, cỡ chữ & quyền riêng tư
          </span>
        </Link>
      </div>
    </div>
  );
}
