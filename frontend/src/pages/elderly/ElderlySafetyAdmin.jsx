import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  FileText,
  Volume2,
  SearchCheck,
  ImagePlus,
  ExternalLink,
  BookOpen,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../../api/client.js';
import { useSpeech } from '../../hooks/useSpeech.js';
import { useToast } from '../../components/Toast.jsx';
import { RiskBadge } from '../../components/RiskBadge.jsx';

const SCAM_SAMPLES = [
  'Thông báo từ Công an: Tài khoản của ông/bà liên quan vụ án, vui lòng chuyển tiền xác minh và đọc mã OTP.',
  'Chúc mừng bác trúng thưởng 50 triệu! Bấm vào đường link và nạp 500.000đ phí nhận quà.',
  'Cán bộ BHYT gọi yêu cầu đọc mã OTP để nâng cấp thẻ bảo hiểm y tế miễn phí.',
];

const BHYT_FAQ = [
  'Đi khám BHYT đúng tuyến cần mang theo giấy tờ gì?',
  'Thủ tục cấp lại thẻ BHYT bị mất hoặc hỏng như thế nào?',
  'Điều kiện hưởng trợ cấp hưu trí xã hội cho người cao tuổi?',
  'Cho bác địa chỉ bệnh viện đa khoa vùng Tây Nguyên và tổng đài BHXH?',
];

export function ElderlySafetyAdmin() {
  const [scamText, setScamText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [ragHits, setRagHits] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [catFilter, setCatFilter] = useState('all');
  const fileRef = useRef(null);

  const { speak } = useSpeech();
  const { showToast } = useToast();

  useEffect(() => {
    apiFetch('/api/rag/documents')
      .then((res) => {
        setDocuments(res.documents || []);
        setCategories(res.categories || []);
      })
      .catch(() => {});
  }, []);

  const checkScam = async (customText) => {
    const content = String(customText ?? scamText).trim();
    if (!content) {
      showToast('Bác hãy dán hoặc chọn một tin nhắn cần kiểm tra nhé!', 'warning');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/api/ai/scam-check', {
        method: 'POST',
        body: { content },
      });
      setResult(res.structured);
      setRagHits(res.ragHits || []);
      speak(res.structured.spoken_reply_vi);
      showToast('Đã phân tích xong tin nhắn nghi ngờ!', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleScamImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = async () => {
      setLoading(true);
      try {
        const res = await apiFetch('/api/ai/analyze-image', {
          method: 'POST',
          body: { imageBase64: reader.result, mimeType: file.type || 'image/jpeg', mode: 'scam' },
        });
        setResult(res.structured);
        setRagHits(res.ragHits || []);
        speak(res.structured.spoken_reply_vi);
        showToast('Đã kiểm tra ảnh chụp tin nhắn nghi lừa đảo!', 'info');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const askAdminFaq = async (question) => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        body: { message: question, contextLabel: 'scam_insurance' },
      });
      setResult(res.structured);
      setRagHits(res.ragHits || []);
      speak(res.structured.spoken_reply_vi);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const requestSupport = async (topic) => {
    try {
      await apiFetch('/api/rag/request-support', {
        method: 'POST',
        body: { topic, details: scamText || topic, targetRole: 'Người thân / Cán bộ phường' },
      });
      showToast('Đã gửi yêu cầu nhờ người thân / cán bộ hỗ trợ trực tiếp!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const visibleDocs = catFilter === 'all' ? documents : documents.filter((d) => d.category === catFilter);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Scam Detector */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-7 border border-sage-100 shadow-sm space-y-4">
          <div>
            <h2 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
              <ShieldAlert className="w-7 h-7 text-blue-600" /> Kiểm tra tin nhắn / ảnh nghi lừa đảo
            </h2>
            <p className="text-base text-gray-600 mt-1">
              Dán chữ hoặc <strong>tải ảnh chụp màn hình</strong> tin nhắn Zalo/SMS đáng ngờ để con kiểm tra giúp nhé!
            </p>
          </div>

          <textarea
            rows={4}
            value={scamText}
            onChange={(e) => setScamText(e.target.value)}
            placeholder="Dán nội dung tin nhắn hoặc gõ lại lời người gọi..."
            className="w-full text-lg p-4 rounded-2xl border-2 border-blue-200 bg-cream focus:outline-none focus:border-blue-500"
          />

          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleScamImage} />

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => checkScam()}
              disabled={loading}
              className="flex-1 py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-lg shadow flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <SearchCheck className="w-6 h-6" />
              {loading ? 'Đang kiểm tra...' : 'KIỂM TRA LỪA ĐẢO'}
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={loading}
              className="py-4 px-5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border-2 border-amber-300 font-bold text-base flex items-center justify-center gap-2"
            >
              <ImagePlus className="w-5 h-5" /> Tải ảnh SMS/Zalo
            </button>
          </div>

          <div>
            <p className="text-xs font-bold text-gray-500 uppercase mb-2">Thử nhanh tình huống thường gặp:</p>
            <div className="space-y-2">
              {SCAM_SAMPLES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setScamText(sample);
                    checkScam(sample);
                  }}
                  className="w-full text-left text-sm p-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 transition"
                >
                  “{sample}”
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* BHYT & Official Procedures */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 sm:p-7 border border-sage-100 shadow-sm space-y-4">
          <h2 className="text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <FileText className="w-7 h-7 text-sage-600" /> Thủ tục BHYT & An sinh
          </h2>
          <p className="text-sm text-gray-600">
            Câu trả lời đối chiếu trực tiếp từ <strong>Kho tri thức RAG</strong> chính thống (BHXH VN, Cổng DVC, Bộ Y tế).
          </p>

          <div className="space-y-2.5">
            {BHYT_FAQ.map((q) => (
              <button
                key={q}
                onClick={() => askAdminFaq(q)}
                className="w-full text-left p-3.5 rounded-2xl bg-sage-50 hover:bg-sage-100 text-sage-900 font-bold text-sm sm:text-base border border-sage-200 transition"
              >
                {q}
              </button>
            ))}
          </div>

          <button
            onClick={() => requestSupport('Cần hỗ trợ thủ tục BHYT / An sinh xã hội')}
            className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-base shadow flex items-center justify-center gap-2"
          >
            <UserCheck className="w-5 h-5" /> Chuyển cán bộ / người thân hỗ trợ
          </button>
        </div>
      </div>

      {/* Analysis Result Card */}
      {result && (
        <div
          className={`rounded-3xl p-6 sm:p-7 border-2 shadow-md space-y-4 ${
            result.risk_level === 'high' || result.risk_level === 'critical'
              ? 'bg-red-50 border-red-300 text-red-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {result.risk_level === 'high' || result.risk_level === 'critical' ? (
                <ShieldAlert className="w-7 h-7 text-red-600" />
              ) : (
                <ShieldCheck className="w-7 h-7 text-emerald-600" />
              )}
              <h3 className="text-xl font-extrabold">Kết quả phân tích từ An Lão AI</h3>
              <RiskBadge level={result.risk_level} />
            </div>
            <button
              onClick={() => speak(result.spoken_reply_vi)}
              className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-gray-800 text-sm font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Volume2 className="w-4 h-4" /> Đọc to
            </button>
          </div>
          <p className="text-xl leading-relaxed font-semibold">{result.spoken_reply_vi}</p>

          {ragHits.length > 0 && (
            <div className="bg-white/90 rounded-2xl p-4 border border-black/10 space-y-2">
              <p className="text-xs font-extrabold uppercase text-sage-800">Tài liệu chính thống trích dẫn (RAG):</p>
              {ragHits.map((h) => (
                <div key={h.id} className="text-sm text-gray-800 flex flex-wrap justify-between gap-2">
                  <span>
                    <strong>{h.sourceName}:</strong> {h.title}
                  </span>
                  <a
                    href={h.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 font-bold text-xs hover:underline"
                  >
                    Mở trang chính thức <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          )}

          <p className="text-sm opacity-90 pt-2 border-t border-black/10">
            <strong>Lưu ý an toàn:</strong> {result.safety_disclaimer}
          </p>
        </div>
      )}

      {/* Official RAG Knowledge Base & Local Services Directory */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-sage-100 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-xl font-extrabold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-sage-600" /> Kho tài liệu chuẩn & Danh bạ dịch vụ (Đắk Lắk)
          </h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setCatFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                catFilter === 'all' ? 'bg-sage-600 text-white' : 'bg-sage-50 text-sage-800'
              }`}
            >
              Tất cả ({documents.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCatFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                  catFilter === cat ? 'bg-sage-600 text-white' : 'bg-sage-50 text-sage-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleDocs.map((doc) => (
            <div key={doc.id} className="p-4 rounded-2xl bg-cream border border-sage-100 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sage-100 text-sage-800">
                    {doc.category}
                  </span>
                  <span className="text-[11px] text-gray-500">Cập nhật: {doc.updatedAt}</span>
                </div>
                <h4 className="font-extrabold text-gray-900 text-base mb-1">{doc.title}</h4>
                <p className="text-sm text-gray-700 whitespace-pre-line leading-relaxed">{doc.excerpt}</p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-sage-200/60 text-xs">
                <span className="font-semibold text-gray-600">{doc.sourceName}</span>
                <a
                  href={doc.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 font-bold hover:underline shrink-0"
                >
                  Nguồn gốc <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
