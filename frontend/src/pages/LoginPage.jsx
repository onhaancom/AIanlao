import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HeartHandshake,
  UserRound,
  ShieldCheck,
  Delete,
  ArrowRight,
  Info,
  Lock,
  Phone,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';

export function LoginPage() {
  const [roleTab, setRoleTab] = useState('elderly'); // 'elderly' | 'caregiver'
  const [caregiverMode, setCaregiverMode] = useState('login'); // 'login' | 'register'

  // Elderly fields
  const [phone, setPhone] = useState('0901234567');
  const [pin, setPin] = useState('');

  // Caregiver fields
  const [email, setEmail] = useState('minh@anlao.vn');
  const [password, setPassword] = useState('123456');
  const [fullName, setFullName] = useState('');
  const [cgPhone, setCgPhone] = useState('');
  const [relationshipLabel, setRelationshipLabel] = useState('Con cái / Người chăm sóc');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { loginElderly, loginCaregiver, registerCaregiver } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handlePinKey = (digit) => {
    setError('');
    setPin((prev) => (prev.length < 6 ? prev + digit : prev));
  };

  const handleElderlySubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await loginElderly(phone, pin);
      showToast(`Chào mừng ${user.nickname || user.fullName} đã trở lại!`, 'success');
      navigate('/elderly');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCaregiverSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (caregiverMode === 'login') {
        const loggedUser = await loginCaregiver(email, password);
        showToast(
          loggedUser?.role === 'medical_staff'
            ? 'Đăng nhập Cổng Bác sĩ / Y tế thành công!'
            : 'Đăng nhập Cổng Người thân thành công!',
          'success'
        );
        navigate(loggedUser?.role === 'medical_staff' ? '/admin/medical-summary' : '/admin');
      } else {
        await registerCaregiver({
          fullName,
          email,
          phone: cgPhone,
          password,
          relationshipLabel,
        });
        showToast('Tạo tài khoản Người thân thành công! Hãy tạo hồ sơ cho người cao tuổi nhé.', 'success');
        navigate('/admin');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickFillElderly = (demoPhone, demoPin) => {
    setPhone(demoPhone);
    setPin(demoPin);
    setError('');
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col justify-center py-8 px-4 sm:px-6">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Welcome Column */}
        <div className="lg:col-span-5 bg-gradient-to-br from-sage-700 via-sage-600 to-sage-800 text-white rounded-3xl p-8 flex flex-col justify-between shadow-xl">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center border border-white/25">
                <HeartHandshake className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight">An Lão AI</h1>
                <p className="text-sage-100 text-xs font-medium">Trợ lý Sống Độc Lập • UDA Đắk Lắk 2026</p>
              </div>
            </div>

            <h2 className="text-3xl font-extrabold leading-tight mb-4">
              Chăm sóc an toàn, gần gũi và chủ động mỗi ngày.
            </h2>
            <p className="text-sage-100 text-sm sm:text-base leading-relaxed mb-6">
              Nền tảng hai vai trò tách biệt: giao diện chữ to, giọng nói tiếng Việt cho{' '}
              <strong>Người cao tuổi</strong> và bảng điều khiển giám sát thời gian thực cho{' '}
              <strong>Người thân / Quản trị viên</strong>.
            </p>

            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-3 bg-white/10 rounded-2xl p-3.5">
                <span className="w-6 h-6 rounded-full bg-emerald-400/25 text-emerald-200 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  1
                </span>
                <p className="text-sage-50">
                  <strong>Không cần tự đăng ký</strong> cho người cao tuổi: người thân tạo tài khoản & cấp mã PIN 4 số.
                </p>
              </div>
              <div className="flex items-start gap-3 bg-white/10 rounded-2xl p-3.5">
                <span className="w-6 h-6 rounded-full bg-emerald-400/25 text-emerald-200 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  2
                </span>
                <p className="text-sage-50">
                  <strong>Đồng bộ tức thì</strong> giữa SOS, camera cảm biến mô phỏng, thuốc & chỉ số huyết áp.
                </p>
              </div>
              <div className="flex items-start gap-3 bg-white/10 rounded-2xl p-3.5">
                <span className="w-6 h-6 rounded-full bg-emerald-400/25 text-emerald-200 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  3
                </span>
                <p className="text-sage-50">
                  <strong>Guardrails AI an toàn</strong>: không tự chẩn đoán, cảnh báo lừa đảo & luôn có con người xác nhận.
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-sage-200/80 mt-8">
            Chủ đề: AI phục vụ cộng đồng • Dữ liệu demo lưu cục bộ trên máy chủ Node.js.
          </p>
        </div>

        {/* Right Login Form Card */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-sage-100 flex flex-col justify-center">
          {/* Role Selector Tabs */}
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-sage-50 rounded-2xl border border-sage-100 mb-6">
            <button
              type="button"
              onClick={() => {
                setRoleTab('elderly');
                setError('');
              }}
              className={`py-3.5 px-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition ${
                roleTab === 'elderly'
                  ? 'bg-sage-600 text-white shadow'
                  : 'text-sage-800 hover:bg-sage-100'
              }`}
            >
              <UserRound className="w-5 h-5" />
              <span>Người cao tuổi</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleTab('caregiver');
                setError('');
              }}
              className={`py-3.5 px-3 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition ${
                roleTab === 'caregiver'
                  ? 'bg-sage-600 text-white shadow'
                  : 'text-sage-800 hover:bg-sage-100'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              <span>Người thân / Chăm sóc</span>
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
              {error}
            </div>
          )}

          {/* ================= ELDERLY LOGIN (NO REGISTRATION) ================= */}
          {roleTab === 'elderly' ? (
            <form onSubmit={handleElderlySubmit} className="space-y-5">
              <div>
                <h3 className="text-2xl font-extrabold text-gray-900">Đăng nhập cho Bác</h3>
                <p className="text-base text-gray-600 mt-1">
                  Bác nhập số điện thoại và bấm <strong>mã PIN</strong> do con cháu cấp ạ.
                </p>
              </div>

              <div>
                <label className="block text-base font-bold text-gray-700 mb-2">
                  Số điện thoại của bác
                </label>
                <div className="relative">
                  <Phone className="w-5 h-5 text-sage-500 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ví dụ: 0901234567"
                    className="w-full text-xl font-semibold pl-12 pr-4 py-4 rounded-2xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-base font-bold text-gray-700">Mã PIN (4–6 số)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="w-32 text-center tracking-[0.4em] text-xl font-extrabold py-2 px-3 rounded-xl border-2 border-sage-200 bg-cream focus:outline-none focus:border-sage-500"
                    required
                  />
                </div>

                {/* Big Friendly Numeric Keypad */}
                <div className="grid grid-cols-3 gap-2.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => handlePinKey(digit)}
                      className="py-3.5 rounded-2xl bg-sage-50 hover:bg-sage-100 active:scale-95 text-2xl font-extrabold text-sage-900 border border-sage-200 transition"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPin('')}
                    className="py-3.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-sm font-bold text-gray-700 border border-gray-200"
                  >
                    Xóa hết
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePinKey('0')}
                    className="py-3.5 rounded-2xl bg-sage-50 hover:bg-sage-100 active:scale-95 text-2xl font-extrabold text-sage-900 border border-sage-200 transition"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => setPin((p) => p.slice(0, -1))}
                    className="py-3.5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold border border-amber-200 flex items-center justify-center"
                    aria-label="Xóa một số"
                  >
                    <Delete className="w-6 h-6" />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !phone || !pin}
                className="w-full py-4 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-extrabold text-xl shadow-lg flex items-center justify-center gap-2 transition active:scale-[0.99] disabled:opacity-60"
              >
                <span>{submitting ? 'Đang vào...' : 'VÀO TRANG CỦA BÁC'}</span>
                <ArrowRight className="w-6 h-6" />
              </button>

              {/* Notice: No self-registration for elderly */}
              <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-blue-50 border border-blue-100 text-blue-900 text-sm">
                <Info className="w-5 h-5 shrink-0 mt-0.5 text-blue-600" />
                <p>
                  Bác chưa có tài khoản hoặc quên mã PIN? Nhờ con cháu vào mục{' '}
                  <strong>Người thân / Chăm sóc</strong> để tạo tài khoản hoặc cấp lại mã PIN nhé!
                </p>
              </div>

              {/* Demo Quick Fill */}
              <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-gray-500">Tài khoản thử nghiệm:</span>
                <button
                  type="button"
                  onClick={() => quickFillElderly('0901234567', '1234')}
                  className="px-3 py-1.5 rounded-xl bg-sage-50 hover:bg-sage-100 text-sage-800 font-bold border border-sage-200"
                >
                  Ông Nguyễn Văn A (PIN: 1234)
                </button>
                <button
                  type="button"
                  onClick={() => quickFillElderly('0907654321', '5678')}
                  className="px-3 py-1.5 rounded-xl bg-sage-50 hover:bg-sage-100 text-sage-800 font-bold border border-sage-200"
                >
                  Bà Trần Thị B (PIN: 5678)
                </button>
              </div>
            </form>
          ) : (
            /* ================= CAREGIVER LOGIN / REGISTER ================= */
            <form onSubmit={handleCaregiverSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-2xl font-extrabold text-gray-900">
                    {caregiverMode === 'login' ? 'Đăng nhập Người thân' : 'Đăng ký tài khoản Người thân'}
                  </h3>
                  <p className="text-sm text-gray-600 mt-0.5">
                    Quản lý tài khoản người cao tuổi, lịch thuốc, cảnh báo & hồ sơ y tế.
                  </p>
                </div>
              </div>

              {caregiverMode === 'register' && (
                <>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Họ và tên</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="VD: Nguyễn Thị Hoa"
                      className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-cream focus:outline-none focus:border-sage-500"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">Số điện thoại</label>
                      <input
                        type="tel"
                        value={cgPhone}
                        onChange={(e) => setCgPhone(e.target.value)}
                        placeholder="09xxxxxxxx"
                        className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-cream focus:outline-none focus:border-sage-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">Vai trò / Quan hệ</label>
                      <input
                        type="text"
                        value={relationshipLabel}
                        onChange={(e) => setRelationshipLabel(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-cream focus:outline-none focus:border-sage-500"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Email</label>
                <div className="relative">
                  <Mail className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="minh@anlao.vn"
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-gray-300 bg-cream focus:outline-none focus:border-sage-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Mật khẩu</label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-gray-300 bg-cream focus:outline-none focus:border-sage-500"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-lg shadow-md flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                <span>
                  {submitting
                    ? 'Đang xử lý...'
                    : caregiverMode === 'login'
                      ? 'Đăng nhập Bảng điều khiển'
                      : 'Tạo tài khoản Người thân'}
                </span>
                <ArrowRight className="w-5 h-5" />
              </button>

              <div className="flex items-center justify-between pt-2 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setCaregiverMode((m) => (m === 'login' ? 'register' : 'login'));
                    setError('');
                  }}
                  className="text-sage-700 hover:text-sage-900 font-bold underline underline-offset-4"
                >
                  {caregiverMode === 'login'
                    ? 'Chưa có tài khoản Người thân? Đăng ký ngay'
                    : 'Đã có tài khoản? Quay lại đăng nhập'}
                </button>
              </div>

              {caregiverMode === 'login' && (
                <div className="pt-3 border-t border-gray-100 text-xs text-gray-600 flex flex-wrap items-center gap-2">
                  <span className="font-semibold">Tài khoản demo:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail('minh@anlao.vn');
                      setPassword('123456');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold border border-amber-200"
                  >
                    Người thân (minh@anlao.vn)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail('bacsi@anlao.vn');
                      setPassword('123456');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold border border-blue-200"
                  >
                    Bác sĩ / Y tế (bacsi@anlao.vn)
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
