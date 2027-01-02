import { MessageCircle, PhoneCall, ShieldAlert, Smartphone, Trash2, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';

export function ElderlyContacts() {
  const [contacts, setContacts] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', relation: 'Người thân', phone: '0815942244', isEmergency: false });
  const [saving, setSaving] = useState(false);
  const [zaloPhone, setZaloPhone] = useState(() => localStorage.getItem('anlao_zalo_family_phone') || '');
  const { showToast } = useToast();

  const handleZaloPhoneChange = (val) => {
    const clean = val.replace(/[^\d+]/g, '');
    setZaloPhone(clean);
    localStorage.setItem('anlao_zalo_family_phone', clean);
  };

  const contactsPickerSupported =
    typeof navigator !== 'undefined' && 'contacts' in navigator && 'select' in navigator.contacts;

  const loadContacts = useCallback(async () => {
    try {
      const res = await apiFetch('/api/contacts');
      setContacts(res.contacts || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const handleImportFromPhone = async () => {
    if (!contactsPickerSupported) {
      showToast('Thiết bị này chưa hỗ trợ mở danh bạ trực tiếp — bác bấm "Thêm số mới" nhé!', 'info');
      setShowAdd(true);
      return;
    }
    try {
      const selected = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      const person = selected?.[0];
      if (!person) return;
      const name = person.name?.[0] || 'Người thân';
      const phone = person.tel?.[0] || '';
      if (!phone) {
        showToast('Liên hệ này chưa có số điện thoại.', 'warning');
        return;
      }
      await apiFetch('/api/contacts', {
        method: 'POST',
        body: { name, phone, relation: 'Từ danh bạ điện thoại' },
      });
      await loadContacts();
      showToast(`Đã thêm ${name} từ danh bạ điện thoại!`, 'success');
    } catch {
      showToast('Chưa chọn được liên hệ từ danh bạ.', 'info');
    }
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/contacts', { method: 'POST', body: form });
      setForm({ name: '', relation: 'Người thân', phone: '', isEmergency: false });
      setShowAdd(false);
      await loadContacts();
      showToast('Đã lưu số điện thoại vào danh bạ gọi nhanh!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Xóa liên hệ "${c.name}" khỏi danh bạ gọi nhanh?`)) return;
    try {
      await apiFetch(`/api/contacts/${c.id}`, { method: 'DELETE' });
      setContacts((prev) => prev.filter((item) => item.id !== c.id));
      showToast(`Đã xóa ${c.name}.`, 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold text-gray-900">Gọi người thân & Danh bạ</h2>
          <p className="text-base text-gray-600 mt-1">
            Bấm nút xanh <strong>GỌI NGAY</strong> để quay số trực tiếp trên điện thoại ạ.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleImportFromPhone}
            className="px-4 py-3 rounded-2xl bg-blue-50 hover:bg-blue-100 text-blue-900 border-2 border-blue-200 font-bold text-sm flex items-center gap-2"
          >
            <Smartphone className="w-5 h-5" /> Lấy từ danh bạ máy
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="px-4 py-3 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm flex items-center gap-2 shadow"
          >
            <UserPlus className="w-5 h-5" /> Thêm số mới
          </button>
        </div>
      </div>

      {/* Quick Zalo Link Card (blank phone field for user to fill in) */}
      <div className="bg-blue-50 rounded-3xl p-6 border-2 border-blue-200 shadow-sm space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-blue-950">Gọi / Nhắn Zalo cho người thân</h3>
            <p className="text-sm text-blue-800">Nhập số điện thoại Zalo của người thân (để trống để tự chỉnh).</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="tel"
            value={zaloPhone}
            onChange={(e) => handleZaloPhoneChange(e.target.value)}
            placeholder="Nhập SĐT Zalo người thân..."
            className="flex-1 text-xl font-mono font-bold px-4 py-3.5 rounded-2xl border-2 border-blue-300 bg-white focus:outline-none focus:border-blue-600"
          />
          {zaloPhone.trim() ? (
            <a
              href={`https://zalo.me/${zaloPhone.replace(/[^\d]/g, '')}`}
              target="_blank"
              rel="noreferrer"
              className="px-6 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-lg shadow flex items-center justify-center gap-2 shrink-0"
            >
              <MessageCircle className="w-5 h-5" /> Mở Zalo ngay
            </a>
          ) : (
            <button
              type="button"
              onClick={() => showToast('Bác hãy nhập số điện thoại Zalo người thân trước nhé!', 'warning')}
              className="px-6 py-3.5 rounded-2xl bg-blue-300 text-blue-950 font-extrabold text-lg flex items-center justify-center gap-2 shrink-0"
            >
              <MessageCircle className="w-5 h-5" /> Mở Zalo ngay
            </button>
          )}
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddContact}
          className="bg-white rounded-3xl p-6 border-2 border-sage-200 shadow-sm space-y-4"
        >
          <h3 className="text-xl font-extrabold text-gray-900">Thêm số vào danh bạ gọi nhanh</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Tên (VD: Chị Lan)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="text-lg px-4 py-3 rounded-2xl border-2 border-sage-200 bg-cream"
            />
            <input
              placeholder="Quan hệ (VD: Con gái, Hàng xóm)"
              value={form.relation}
              onChange={(e) => setForm({ ...form, relation: e.target.value })}
              className="text-lg px-4 py-3 rounded-2xl border-2 border-sage-200 bg-cream"
            />
            <input
              required
              type="tel"
              placeholder="Số điện thoại"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="text-lg px-4 py-3 rounded-2xl border-2 border-sage-200 bg-cream"
            />
          </div>
          <label className="flex items-center gap-2.5 text-base font-semibold text-gray-700">
            <input
              type="checkbox"
              checked={form.isEmergency}
              onChange={(e) => setForm({ ...form, isEmergency: e.target.checked })}
              className="w-5 h-5 accent-red-600 rounded"
            />
            Đánh dấu là số liên hệ khẩn cấp (ưu tiên cao)
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-5 py-3 rounded-2xl bg-gray-100 font-bold text-gray-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-extrabold"
            >
              {saving ? 'Đang lưu...' : 'Lưu liên hệ'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {contacts.map((c) => (
          <div
            key={c.id}
            className={`bg-white rounded-3xl p-6 border-2 shadow-sm flex flex-col justify-between gap-4 ${
              c.phone === '115'
                ? 'border-red-300 bg-red-50/60'
                : c.isEmergency
                  ? 'border-amber-300'
                  : 'border-sage-100'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-2xl font-extrabold text-gray-900">{c.name}</h3>
                  {c.isEmergency && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-extrabold">
                      <ShieldAlert className="w-3.5 h-3.5" /> Khẩn cấp
                    </span>
                  )}
                </div>
                <p className="text-base text-gray-600 mt-1">{c.relation}</p>
                <p className="text-xl font-mono font-extrabold text-sage-800 mt-1">{c.phone}</p>
              </div>
              {c.phone !== '115' && (
                <button
                  type="button"
                  onClick={() => handleDelete(c)}
                  className="p-2 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50"
                  title="Xóa số"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={`tel:${c.phone}`}
                className={`w-full py-4 rounded-2xl font-extrabold text-lg shadow flex items-center justify-center gap-2 transition active:scale-95 ${
                  c.phone === '115'
                    ? 'sm:col-span-2 bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <PhoneCall className="w-5 h-5" /> GỌI ({c.phone})
              </a>
              {c.phone !== '115' && c.phone !== '19009068' && (
                <a
                  href={`https://zalo.me/${String(c.phone || '').replace(/[^\d]/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-lg shadow flex items-center justify-center gap-2 transition active:scale-95"
                >
                  <MessageCircle className="w-5 h-5" /> Mở Zalo
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
