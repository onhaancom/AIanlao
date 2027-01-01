import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  MessageSquarePlus,
  UserRoundPen,
  HeartPulse,
  Trash2,
  CheckCircle2,
  Save,
  NotebookPen,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../components/Toast.jsx';

const NOTE_CATEGORIES = {
  message: { label: 'Lời nhắn gia đình', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  visit: { label: 'Lịch về thăm', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  health_instruction: { label: 'Dặn dò sức khỏe', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
  diet: { label: 'Ăn uống / Sinh hoạt', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
};

export function AdminFamilyNotes() {
  const { activeElderlyId, activeElderly, refreshTick, triggerRefresh } = useOutletContext();
  const { user, refreshMe } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState({
    fullName: '',
    phone: '',
    relationshipLabel: '',
    workplace: '',
    visitSchedule: '',
    familyBioNote: '',
  });
  const [familyNotes, setFamilyNotes] = useState([]);
  const [extractedNotes, setExtractedNotes] = useState([]);
  const [noteForm, setNoteForm] = useState({ content: '', category: 'message' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeElderlyId) return;
    try {
      const res = await apiFetch(`/api/family-bridge?elderlyId=${activeElderlyId}`);
      if (res.caregiver) {
        setProfile({
          fullName: res.caregiver.fullName || '',
          phone: res.caregiver.phone || '',
          relationshipLabel: res.caregiver.relationshipLabel || '',
          workplace: res.caregiver.workplace || '',
          visitSchedule: res.caregiver.visitSchedule || '',
          familyBioNote: res.caregiver.familyBioNote || '',
        });
      }
      setFamilyNotes(res.familyNotes || []);
      setExtractedNotes(res.extractedHealthNotes || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }, [activeElderlyId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch('/api/family-bridge/profile', { method: 'PUT', body: profile });
      showToast('Đã cập nhật thông tin người thân — AI sẽ dựa vào đây khi trò chuyện với bác!', 'success');
      refreshMe?.();
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteForm.content.trim()) return;
    setSavingNote(true);
    try {
      await apiFetch('/api/family-bridge/notes', {
        method: 'POST',
        body: { elderlyId: activeElderlyId, ...noteForm },
      });
      setNoteForm({ content: '', category: 'message' });
      showToast('Đã lưu lời dặn! Khi bác hỏi chuyện, AI sẽ nhắc lại đúng lời bạn dặn.', 'success');
      await loadData();
      triggerRefresh();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (id) => {
    try {
      await apiFetch(`/api/family-bridge/notes/${id}`, { method: 'DELETE' });
      showToast('Đã xóa lời dặn.', 'info');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReviewHealthNote = async (id) => {
    try {
      await apiFetch(`/api/family-bridge/health-notes/${id}/review`, {
        method: 'PATCH',
        body: { caregiverReply: 'Đã xem và nắm tình hình sức khỏe của bác.' },
      });
      showToast('Đã đánh dấu đã xem ghi chú sức khỏe!', 'success');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!activeElderlyId) return <p className="text-gray-600">Hãy chọn hồ sơ người cao tuổi trước.</p>;

  const isCaregiver = user?.role === 'caregiver';

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
        <h2 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
          <NotebookPen className="w-7 h-7 text-sage-600" /> Nhật ký Gia đình & Giao tiếp hai chiều với AI
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          Thông tin thật & lời dặn bạn ghi ở đây sẽ được <strong>An Lão AI dùng trực tiếp</strong> khi trò chuyện với{' '}
          <strong>{activeElderly?.fullName}</strong>. Ngược lại, mọi thông tin sức khỏe bác kể với AI cũng tự động xuất về mục bên phải!
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* LEFT: Caregiver Real Profile + Family Diary Notes -> AI */}
        <div className="xl:col-span-6 space-y-6">
          {isCaregiver && (
            <form
              onSubmit={handleSaveProfile}
              className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-3"
            >
              <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
                <UserRoundPen className="w-5 h-5 text-sage-600" /> Thông tin thật của người thân
              </h3>
              <p className="text-xs text-gray-500">
                Giúp AI trả lời chính xác khi bác hỏi “Con trai làm gì?”, “Bao giờ về thăm?”, “Số điện thoại con là gì?”.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700">Họ và tên</label>
                  <input
                    value={profile.fullName}
                    onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2 rounded-xl border border-gray-300 bg-cream text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700">Số điện thoại</label>
                  <input
                    value={profile.phone}
                    onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                    className="w-full mt-1 px-3.5 py-2 rounded-xl border border-gray-300 bg-cream text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700">Quan hệ với bác</label>
                  <input
                    value={profile.relationshipLabel}
                    onChange={(e) => setProfile({ ...profile, relationshipLabel: e.target.value })}
                    placeholder="VD: Con trai trưởng"
                    className="w-full mt-1 px-3.5 py-2 rounded-xl border border-gray-300 bg-cream text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-gray-700">Công việc / Nơi làm việc</label>
                  <input
                    value={profile.workplace}
                    onChange={(e) => setProfile({ ...profile, workplace: e.target.value })}
                    placeholder="VD: Kỹ sư tại Buôn Ma Thuột"
                    className="w-full mt-1 px-3.5 py-2 rounded-xl border border-gray-300 bg-cream text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700">Lịch về thăm bác thường xuyên</label>
                <input
                  value={profile.visitSchedule}
                  onChange={(e) => setProfile({ ...profile, visitSchedule: e.target.value })}
                  placeholder="VD: Tối thứ 6 hàng tuần về ăn cơm cùng bác"
                  className="w-full mt-1 px-3.5 py-2 rounded-xl border border-gray-300 bg-cream text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700">Ghi chú gia đình thêm cho AI</label>
                <textarea
                  rows={2}
                  value={profile.familyBioNote}
                  onChange={(e) => setProfile({ ...profile, familyBioNote: e.target.value })}
                  placeholder="VD: Cháu nội tên Bi 7 tuổi rất thích nghe ông kể chuyện cũ..."
                  className="w-full mt-1 px-3.5 py-2 rounded-xl border border-gray-300 bg-cream text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" /> {savingProfile ? 'Đang lưu...' : 'Lưu thông tin người thân'}
              </button>
            </form>
          )}

          {/* Family Diary Notes for AI */}
          <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-4">
            <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
              <MessageSquarePlus className="w-5 h-5 text-blue-600" /> Nhật ký lời dặn (AI đọc để nhắn lại bác)
            </h3>

            {isCaregiver && (
              <form onSubmit={handleAddNote} className="bg-cream p-4 rounded-2xl border border-sage-100 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {Object.entries(NOTE_CATEGORIES).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setNoteForm({ ...noteForm, category: k })}
                      className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        noteForm.category === k ? 'bg-sage-600 text-white border-sage-600' : 'bg-white text-gray-700 border-gray-200'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  required
                  value={noteForm.content}
                  onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                  placeholder="VD: Chiều nay 18h30 con mua phở bò mang về ăn tối cùng bác nhé!"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-sm"
                />
                <button
                  type="submit"
                  disabled={savingNote}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm"
                >
                  {savingNote ? 'Đang gửi cho AI...' : 'Ghi lời dặn vào nhật ký'}
                </button>
              </form>
            )}

            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {familyNotes.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-6">Chưa có lời dặn nào cho AI.</p>
              ) : (
                familyNotes.map((n) => {
                  const meta = NOTE_CATEGORIES[n.category] || NOTE_CATEGORIES.message;
                  return (
                    <div key={n.id} className="p-3.5 rounded-2xl bg-sage-50/70 border border-sage-100 flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.cls}`}>
                            {meta.label}
                          </span>
                          <span className="text-[11px] text-gray-500">
                            {new Date(n.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <p className="text-sm text-gray-900 font-medium">{n.content}</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">— {n.authorName}</p>
                      </div>
                      {isCaregiver && (
                        <button
                          onClick={() => handleDeleteNote(n.id)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Health Info Auto-Extracted from Elderly ↔ AI Conversations */}
        <div className="xl:col-span-6 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-4">
          <div>
            <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-rose-600" /> Ghi chú sức khỏe từ hội thoại AI & Nhật ký bác
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              Mỗi khi bác nói với AI về huyết áp, đường huyết, giấc ngủ hoặc triệu chứng (đau đầu, chóng mặt, mất ngủ...), hệ thống tự động tách thành ghi chú sức khỏe ở đây.
            </p>
          </div>

          <div className="space-y-3 max-h-[700px] overflow-y-auto pr-1">
            {extractedNotes.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-10">
                Chưa có ghi chú sức khỏe nào từ hội thoại AI. Khi bác chia sẻ tình trạng sức khỏe với Trợ lý AI, thông tin sẽ tự hiện ở đây!
              </p>
            ) : (
              extractedNotes.map((entry) => (
                <div
                  key={entry.id}
                  className={`p-4 rounded-2xl border space-y-2 ${
                    entry.source === 'ai_chat_extracted'
                      ? 'bg-rose-50/50 border-rose-200'
                      : 'bg-cream border-sage-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        entry.source === 'ai_chat_extracted'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-sage-100 text-sage-800'
                      }`}
                    >
                      {entry.source === 'ai_chat_extracted' && <Sparkles className="w-3 h-3" />}
                      {entry.source === 'ai_chat_extracted' ? 'AI trích xuất từ trò chuyện' : 'Bác tự ghi nhật ký'}
                    </span>
                    <span className="text-xs text-gray-500">
                      {new Date(entry.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {entry.bp && (
                      <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-xs font-bold">
                        HA: {entry.bp.systolic}/{entry.bp.diastolic} mmHg
                      </span>
                    )}
                    {entry.bloodSugar !== null && entry.bloodSugar !== undefined && (
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-xs font-bold">
                        Đường huyết: {entry.bloodSugar} mmol/L
                      </span>
                    )}
                    {(entry.symptoms || []).map((sym) => (
                      <span
                        key={sym}
                        className="px-2.5 py-0.5 rounded-full bg-white border border-gray-300 text-gray-800 text-xs font-semibold"
                      >
                        {sym}
                      </span>
                    ))}
                    {entry.sleepQuality && entry.sleepQuality !== 'Chưa ghi nhận' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-semibold">
                        Ngủ: {entry.sleepQuality}
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-gray-800 leading-relaxed">{entry.note}</p>

                  <div className="flex items-center justify-between pt-2 border-t border-black/5">
                    {entry.reviewed ? (
                      <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> Đã xem bởi {entry.reviewedBy}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleReviewHealthNote(entry.id)}
                        className="px-3 py-1.5 rounded-xl bg-sage-600 hover:bg-sage-700 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đánh dấu đã nắm thông tin
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
