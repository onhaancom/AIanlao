import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { MessageSquareHeart, Smile, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { RiskBadge } from '../../components/RiskBadge.jsx';

export function AdminInsights() {
  const { activeElderlyId, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [interactions, setInteractions] = useState([]);
  const [restrictedMsg, setRestrictedMsg] = useState('');
  const [moods, setMoods] = useState([]);
  const [riskMatrix, setRiskMatrix] = useState([]);

  useEffect(() => {
    if (!activeElderlyId) return;
    Promise.all([
      apiFetch(`/api/ai/interactions?elderlyId=${activeElderlyId}`),
      apiFetch(`/api/wellness/moods?elderlyId=${activeElderlyId}`),
      apiFetch(`/api/dashboard/overview?elderlyId=${activeElderlyId}`),
    ])
      .then(([intRes, moodRes, ovRes]) => {
        setInteractions(intRes.interactions || []);
        setRestrictedMsg(intRes.restrictedByConsent ? intRes.message : '');
        setMoods(moodRes.moods || []);
        setRiskMatrix(ovRes.riskMatrix || []);
      })
      .catch((err) => showToast(err.message, 'error'));
  }, [activeElderlyId, refreshTick, showToast]);

  if (!activeElderlyId) return <p className="text-gray-600">Hãy tạo hồ sơ người cao tuổi trước.</p>;

  return (
    <div className="space-y-6">
      {/* Risk Matrix */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm overflow-x-auto">
        <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-4">
          <ShieldCheck className="w-6 h-6 text-sage-600" /> Ma trận Rủi ro & Trách nhiệm (4 nhóm chức năng)
        </h2>
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="bg-sage-50 text-sage-900">
              <th className="p-3 rounded-tl-xl font-bold border-b border-sage-200">Nhóm chức năng</th>
              <th className="p-3 font-bold border-b border-sage-200">Mức rủi ro</th>
              <th className="p-3 font-bold border-b border-sage-200">Biện pháp kiểm soát</th>
              <th className="p-3 rounded-tr-xl font-bold border-b border-sage-200">Người chịu trách nhiệm</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sage-100">
            {riskMatrix.map((row) => (
              <tr key={row.domain}>
                <td className="p-3 font-bold text-gray-900">{row.domain}</td>
                <td className="p-3">
                  <RiskBadge level={row.level} />
                </td>
                <td className="p-3 text-gray-700">{row.control}</td>
                <td className="p-3 text-sage-800 font-semibold">{row.owner}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Interactions + Mood Screening */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2 mb-4">
            <MessageSquareHeart className="w-5 h-5 text-sage-600" /> Nhật ký tương tác AI
          </h3>
          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {restrictedMsg ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-semibold">
                {restrictedMsg}
              </div>
            ) : interactions.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">Chưa có cuộc trò chuyện nào.</p>
            ) : (
              interactions.map((i) => (
                <div key={i.id} className="p-4 rounded-2xl bg-cream border border-sage-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <RiskBadge level={i.riskLevel} />
                      <span className="text-xs font-bold text-sage-700">{i.domain}</span>
                    </div>
                    <span className="text-xs text-gray-500">
                      {new Date(i.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <p className="text-sm text-gray-800">
                    <strong className="text-gray-900">Bác hỏi:</strong> {i.userMessage}
                  </p>
                  <p className="text-sm text-sage-900 bg-white p-3 rounded-xl border border-sage-100">
                    <strong>AI trả lời:</strong> {i.aiReply}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2 mb-4">
            <Smile className="w-5 h-5 text-amber-500" /> Tín hiệu tinh thần gần đây
          </h3>
          <div className="space-y-3">
            {moods.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">Chưa có ghi nhận tâm trạng.</p>
            ) : (
              moods.map((m) => (
                <div
                  key={m.id}
                  className={`p-3.5 rounded-2xl border ${
                    m.mood === 'lonely' || m.mood === 'tired'
                      ? 'bg-amber-50 border-amber-200'
                      : 'bg-emerald-50 border-emerald-200'
                  }`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-sm text-gray-900">{m.label}</span>
                    <span className="text-xs text-gray-500">
                      {new Date(m.createdAt).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                  {m.note && <p className="text-xs text-gray-700">{m.note}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
