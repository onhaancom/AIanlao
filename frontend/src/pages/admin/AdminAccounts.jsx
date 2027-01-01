import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { UserPlus, KeyRound, Power, Edit3, Trash2, X, Check } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';

const EMPTY_FORM = {
  fullName: '',
  nickname: 'Bác',
  phone: '',
  pin: '1234',
  birthYear: 1953,
  gender: 'Nam',
  address: '',
  conditions: '',
  allergies: '',
  bloodType: 'O+',
  emergencyName: '',
  emergencyPhone: '',
  cameraSensorEnabled: true,
};

export function AdminAccounts() {
  const { refreshAccounts, setActiveElderlyId } = useOutletContext() || {};
  const { showToast } = useToast();

  const [accounts, setAccounts] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [pinModal, setPinModal] = useState(null); // { id, fullName }
  const [newPin, setNewPin] = useState('');

  const loadAccounts = useCallback(async () => {
    try {
      const res = await apiFetch('/api/elderly-accounts');
      setAccounts(res.accounts || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (acc) => {
    setEditingId(acc.id);
    setForm({
      fullName: acc.fullName || '',
      nickname: acc.nickname || 'Bác',
      phone: acc.phone || '',
      pin: '',
      birthYear: acc.birthYear || 1953,
      gender: acc.gender || 'Nam',
      address: acc.address || '',
      conditions: (acc.conditions || []).join(', '),
      allergies: (acc.allergies || []).join(', '),
      bloodType: acc.bloodType || 'O+',
      emergencyName: acc.emergencyContact?.name || '',
      emergencyPhone: acc.emergencyContact?.phone || '',
      cameraSensorEnabled: Boolean(acc.cameraSensorEnabled),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      fullName: form.fullName,
      nickname: form.nickname,
      phone: form.phone,
      birthYear: Number(form.birthYear),
      gender: form.gender,
      address: form.address,
      conditions: form.conditions,
      allergies: form.allergies,
      bloodType: form.bloodType,
      emergencyContact: {
        name: form.emergencyName,
        phone: form.emergencyPhone,
      },
      cameraSensorEnabled: form.cameraSensorEnabled,
    };
    try {
      if (editingId) {
        await apiFetch(`/api/elderly-accounts/${editingId}`, { method: 'PUT', body: payload });
        showToast('Đã cập nhật hồ sơ người cao tuổi!', 'success');
      } else {
        await apiFetch('/api/elderly-accounts', {
          method: 'POST',
          body: { ...payload, pin: form.pin },
        });
        showToast(`Đã tạo tài khoản! Bác đăng nhập bằng SĐT ${form.phone} và PIN ${form.pin}.`, 'success', 5500);
      }
      setModalOpen(false);
      await loadAccounts();
      refreshAccounts?.();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleResetPin = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/elderly-accounts/${pinModal.id}/reset-pin`, {
        method: 'POST',
        body: { newPin },
      });
      showToast(`Đã đổi mã PIN mới (${newPin}) cho ${pinModal.fullName}!`, 'success');
      setPinModal(null);
      setNewPin('');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const toggleActive = async (acc) => {
    try {
      await apiFetch(`/api/elderly-accounts/${acc.id}`, {
        method: 'PUT',
        body: { isActive: !acc.isActive },
      });
      showToast(!acc.isActive ? 'Đã kích hoạt lại tài khoản' : 'Đã tạm khóa tài khoản', 'info');
      await loadAccounts();
      refreshAccounts?.();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (acc) => {
    if (!window.confirm(`Bạn chắc chắn muốn xóa tài khoản ${acc.fullName}?`)) return;
    try {
      await apiFetch(`/api/elderly-accounts/${acc.id}`, { method: 'DELETE' });
      showToast('Đã xóa tài khoản.', 'info');
      await loadAccounts();
      refreshAccounts?.();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-gray-900">Quản lý Tài khoản Người cao tuổi</h2>
          <p className="text-sm text-gray-600 mt-1">
            Người thân (Admin) tạo tài khoản, cấp số điện thoại & mã PIN 4–6 số cho người cao tuổi đăng nhập dễ dàng.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="px-5 py-3 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm shadow flex items-center justify-center gap-2 shrink-0"
        >
          <UserPlus className="w-5 h-5" /> Tạo tài khoản mới
        </button>
      </div>

      {accounts.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 border border-sage-100 text-center text-gray-500">
          Chưa có tài khoản người cao tuổi nào. Hãy nhấn <strong>Tạo tài khoản mới</strong>.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className={`bg-white rounded-3xl p-6 border-2 shadow-sm flex flex-col justify-between ${
                acc.isActive ? 'border-sage-100' : 'border-gray-200 opacity-70'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <h3 className="text-xl font-extrabold text-gray-900">
                      {acc.fullName}{' '}
                      <span className="text-sm font-semibold text-sage-600">({acc.nickname})</span>
                    </h3>
                    <p className="text-sm text-gray-600 mt-0.5">
                      {acc.gender} • {new Date().getFullYear() - (acc.birthYear || 1952)} tuổi • Nhóm máu:{' '}
                      <strong>{acc.bloodType || '—'}</strong>
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                      acc.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-700'
                    }`}
                  >
                    {acc.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                  </span>
                </div>

                <div className="space-y-1.5 text-sm text-gray-700 bg-cream p-4 rounded-2xl border border-sage-100">
                  <p>
                    <strong>SĐT đăng nhập:</strong>{' '}
                    <span className="font-mono font-bold text-sage-800">{acc.phone}</span>
                  </p>
                  <p>
                    <strong>Bệnh nền:</strong> {(acc.conditions || []).join(', ') || 'Chưa ghi nhận'}
                  </p>
                  <p>
                    <strong>Địa chỉ:</strong> {acc.address || 'Chưa cập nhật'}
                  </p>
                  <p>
                    <strong>Liên hệ khẩn cấp:</strong> {acc.emergencyContact?.name || '—'}{' '}
                    {acc.emergencyContact?.phone ? `(${acc.emergencyContact.phone})` : ''}
                  </p>
                  <p>
                    <strong>Camera cảm biến:</strong> {acc.cameraSensorEnabled ? 'Đang bật (mô phỏng)' : 'Tắt'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-gray-100">
                <button
                  onClick={() => openEdit(acc)}
                  className="px-3 py-2 rounded-xl bg-sage-50 hover:bg-sage-100 text-sage-800 text-xs font-bold flex items-center gap-1 border border-sage-200"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Sửa hồ sơ
                </button>
                <button
                  onClick={() => {
                    setPinModal(acc);
                    setNewPin('');
                  }}
                  className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center gap-1 border border-amber-200"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Đặt lại PIN
                </button>
                <button
                  onClick={() => toggleActive(acc)}
                  className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold flex items-center gap-1"
                >
                  <Power className="w-3.5 h-3.5" /> {acc.isActive ? 'Khóa' : 'Mở khóa'}
                </button>
                <button
                  onClick={() => handleDelete(acc)}
                  className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 ml-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h3 className="text-xl font-extrabold text-gray-900">
                {editingId ? 'Cập nhật hồ sơ người cao tuổi' : 'Tạo tài khoản người cao tuổi mới'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-2 rounded-full hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-gray-700">Họ và tên *</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700">Cách xưng hô thân mật</label>
                <input
                  value={form.nickname}
                  onChange={(e) => setForm({ ...form, nickname: e.target.value })}
                  placeholder="VD: Bác Ba, Ông Nội, Cô Tư"
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700">Số điện thoại đăng nhập *</label>
                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
                />
              </div>
              {!editingId && (
                <div>
                  <label className="text-xs font-bold text-gray-700">Mã PIN đăng nhập (4–6 số) *</label>
                  <input
                    required
                    pattern="\d{4,6}"
                    value={form.pin}
                    onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, '') })}
                    placeholder="1234"
                    className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream font-mono font-bold"
                  />
                </div>
              )}
              <div>
                <label className="text-xs font-bold text-gray-700">Năm sinh</label>
                <input
                  type="number"
                  value={form.birthYear}
                  onChange={(e) => setForm({ ...form, birthYear: e.target.value })}
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700">Giới tính / Nhóm máu</label>
                <div className="flex gap-2 mt-1">
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="flex-1 px-3 py-2.5 rounded-xl border border-gray-300 bg-cream"
                  >
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                  </select>
                  <input
                    value={form.bloodType}
                    onChange={(e) => setForm({ ...form, bloodType: e.target.value })}
                    placeholder="O+"
                    className="w-20 px-3 py-2.5 rounded-xl border border-gray-300 bg-cream"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700">Địa chỉ nhà</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-gray-700">Bệnh nền (ngăn cách dấu phẩy)</label>
                <input
                  value={form.conditions}
                  onChange={(e) => setForm({ ...form, conditions: e.target.value })}
                  placeholder="Tăng huyết áp, Đái tháo đường"
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700">Dị ứng</label>
                <input
                  value={form.allergies}
                  onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                  placeholder="Không ghi nhận"
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700">Tên người liên hệ khẩn cấp</label>
                <input
                  value={form.emergencyName}
                  onChange={(e) => setForm({ ...form, emergencyName: e.target.value })}
                  placeholder="Anh Minh (Con trai)"
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-gray-700">SĐT khẩn cấp</label>
                <input
                  value={form.emergencyPhone}
                  onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
                  placeholder="0912345678"
                  className="w-full mt-1 px-3.5 py-2.5 rounded-xl border border-gray-300 bg-cream"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm font-semibold text-gray-700 pt-1">
              <input
                type="checkbox"
                checked={form.cameraSensorEnabled}
                onChange={(e) => setForm({ ...form, cameraSensorEnabled: e.target.checked })}
                className="w-5 h-5 accent-sage-600 rounded"
              />
              Bật giám sát camera cảm biến mô phỏng tại nhà
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-gray-100 font-bold text-gray-700 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" /> {editingId ? 'Lưu thay đổi' : 'Tạo tài khoản'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset PIN Modal */}
      {pinModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleResetPin} className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-extrabold text-gray-900">Đặt lại mã PIN cho {pinModal.fullName}</h3>
            <input
              required
              pattern="\d{4,6}"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Nhập 4–6 chữ số"
              className="w-full text-center tracking-[0.4em] text-2xl font-extrabold py-3 px-4 rounded-xl border-2 border-sage-200 bg-cream"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPinModal(null)} className="px-4 py-2 rounded-xl bg-gray-100 font-bold text-sm">
                Hủy
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm">
                Cập nhật PIN
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
