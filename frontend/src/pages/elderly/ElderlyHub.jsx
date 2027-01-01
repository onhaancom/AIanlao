import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Smile, Lock, CalendarDays, Contrast, Volume2 } from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext.jsx';

export function ElderlyHub() {
  const { fontScale, highContrast, autoTts, updateSettings } = useAccessibility();

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
        <h2 className="text-3xl font-extrabold text-gray-900">An toàn & Cài đặt</h2>
        <p className="text-base text-gray-600 mt-1">
          Chọn mục bác cần xem bên dưới hoặc chỉnh cỡ chữ to hơn cho dễ đọc ạ.
        </p>
      </div>

      {/* Simple Large Shortcut Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <Link
          to="/elderly/safety-admin"
          className="p-7 rounded-3xl bg-white hover:border-blue-400 border-2 border-sage-100 shadow-sm flex items-start gap-4 transition"
        >
          <div className="p-4 rounded-2xl bg-blue-100 text-blue-700 shrink-0">
            <ShieldCheck className="w-9 h-9" />
          </div>
          <div>
            <h3 className="text-2xl font-extrabold text-gray-900">BHYT & Kiểm tra lừa đảo</h3>
            <p className="text-base text-gray-600 mt-1">
              Kiểm tra tin nhắn đáng ngờ, tải ảnh SMS & xem thủ tục bảo hiểm y tế.
            </p>
          </div>
        </Link>

        <Link
          to="/elderly/calendar"
          className="p-7 rounded-3xl bg-white hover:border-sage-400 border-2 border-sage-100 shadow-sm flex items-start gap-4 transition"
        >
          <div className="p-4 rounded-2xl bg-sage-100 text-sage-700 shrink-0">
            <CalendarDays className="w-9 h-9" />
          </div>
          <div>
            <h3 className="text-2xl font-extrabold text-gray-900">Lịch khám & Sinh hoạt</h3>
            <p className="text-base text-gray-600 mt-1">
              Xem, đặt, sửa hoặc xóa lịch hẹn bằng nút bấm hoặc giọng nói.
            </p>
          </div>
        </Link>

        <Link
          to="/elderly/wellness"
          className="p-7 rounded-3xl bg-white hover:border-amber-400 border-2 border-sage-100 shadow-sm flex items-start gap-4 transition"
        >
          <div className="p-4 rounded-2xl bg-amber-100 text-amber-700 shrink-0">
            <Smile className="w-9 h-9" />
          </div>
          <div>
            <h3 className="text-2xl font-extrabold text-gray-900">Tinh thần & Đố vui</h3>
            <p className="text-base text-gray-600 mt-1">
              Bài tập luyện trí nhớ nhẹ nhàng và chia sẻ tâm trạng hôm nay.
            </p>
          </div>
        </Link>

        <Link
          to="/elderly/privacy"
          className="p-7 rounded-3xl bg-white hover:border-emerald-400 border-2 border-sage-100 shadow-sm flex items-start gap-4 transition"
        >
          <div className="p-4 rounded-2xl bg-emerald-100 text-emerald-700 shrink-0">
            <Lock className="w-9 h-9" />
          </div>
          <div>
            <h3 className="text-2xl font-extrabold text-gray-900">Quyền riêng tư của bác</h3>
            <p className="text-base text-gray-600 mt-1">
              Tự bật hoặc tắt quyền chia sẻ dữ liệu với người thân và bác sĩ.
            </p>
          </div>
        </Link>
      </div>

      {/* Accessibility Settings */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-4">
        <h3 className="text-xl font-extrabold text-gray-900">Cỡ chữ & Hỗ trợ nhìn rõ</h3>
        <div className="flex flex-wrap gap-3">
          {[
            { id: 'normal', label: 'Chữ vừa (A)' },
            { id: 'large', label: 'Chữ lớn (A+)' },
            { id: 'xlarge', label: 'Rất lớn (A++)' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => updateSettings({ fontScale: s.id })}
              className={`px-5 py-3.5 rounded-2xl font-extrabold text-base border-2 transition ${
                fontScale === s.id
                  ? 'bg-sage-600 text-white border-sage-600 shadow'
                  : 'bg-cream text-gray-800 border-sage-200 hover:bg-sage-50'
              }`}
            >
              {s.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => updateSettings({ highContrast: !highContrast })}
            className={`px-5 py-3.5 rounded-2xl font-extrabold text-base border-2 flex items-center gap-2 transition ${
              highContrast
                ? 'bg-gray-900 text-yellow-300 border-gray-900'
                : 'bg-cream text-gray-800 border-sage-200 hover:bg-sage-50'
            }`}
          >
            <Contrast className="w-5 h-5" /> Tương phản cao: {highContrast ? 'BẬT' : 'TẮT'}
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ autoTts: !autoTts })}
            className={`px-5 py-3.5 rounded-2xl font-extrabold text-base border-2 flex items-center gap-2 transition ${
              autoTts
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-cream text-gray-800 border-sage-200 hover:bg-sage-50'
            }`}
          >
            <Volume2 className="w-5 h-5" /> Tự đọc to: {autoTts ? 'BẬT' : 'TẮT'}
          </button>
        </div>
      </div>
    </div>
  );
}
