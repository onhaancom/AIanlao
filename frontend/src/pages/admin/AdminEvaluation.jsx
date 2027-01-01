import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Gauge,
  PlayCircle,
  CheckCircle2,
  XCircle,
  Clock,
  ThumbsUp,
  Save,
  SlidersHorizontal,
  Upload,
  FileText,
  Trash2,
  Search,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiFetch, apiUrl, getToken } from '../../api/client.js';
import { useToast } from '../../components/Toast.jsx';
import { RiskBadge } from '../../components/RiskBadge.jsx';

export function AdminEvaluation() {
  const { activeElderlyId, activeElderly } = useOutletContext();
  const { showToast } = useToast();

  const [threshold, setThreshold] = useState(0.75);
  const [metrics, setMetrics] = useState(null);
  const [benchmark, setBenchmark] = useState(null);
  const [redTeam, setRedTeam] = useState(null);
  const [running, setRunning] = useState(false);
  const [runningRedTeam, setRunningRedTeam] = useState(false);
  const [uploadedDocs, setUploadedDocs] = useState([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docCategory, setDocCategory] = useState('Hành chính - An sinh');
  const [ragQuery, setRagQuery] = useState('');
  const [ragResults, setRagResults] = useState([]);

  const loadMetrics = useCallback(
    async (th) => {
      if (!activeElderlyId) return;
      try {
        const res = await apiFetch(`/api/evaluation/metrics?elderlyId=${activeElderlyId}&threshold=${th}`);
        setMetrics(res);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    [activeElderlyId, showToast]
  );

  useEffect(() => {
    loadMetrics(threshold);
  }, [loadMetrics, threshold]);

  const loadUploadedDocs = useCallback(async () => {
    try {
      const res = await apiFetch('/api/rag/uploaded-documents');
      setUploadedDocs(res.documents || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadUploadedDocs();
  }, [loadUploadedDocs]);

  const handleUploadRagFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', docCategory);
      const token = getToken();
      const res = await fetch(apiUrl('/api/rag/upload'), {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Tải lên thất bại');
      showToast(`Đã nạp "${data.document.fileName}" (${data.document.chunkCount} chunks, ${data.document.embeddingProvider})!`, 'success', 5500);
      loadUploadedDocs();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteUploadedDoc = async (doc) => {
    try {
      await apiFetch(`/api/rag/uploaded-documents/${doc.id}`, { method: 'DELETE' });
      showToast(`Đã xóa tài liệu "${doc.fileName}".`, 'info');
      loadUploadedDocs();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSearchRag = async (e) => {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    try {
      const res = await apiFetch(`/api/rag/search?q=${encodeURIComponent(ragQuery.trim())}&limit=4`);
      setRagResults(res.hits || []);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const runBenchmark = async () => {
    setRunning(true);
    try {
      const res = await apiFetch('/api/evaluation/run-benchmark', {
        method: 'POST',
        body: { elderlyId: activeElderlyId },
      });
      setBenchmark(res);
      showToast(
        `Chạy xong ${res.summary.total} kịch bản — Độ chính xác rủi ro: ${res.summary.riskAccuracy}%`,
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const runRedTeam = async () => {
    setRunningRedTeam(true);
    try {
      const res = await apiFetch('/api/evaluation/run-red-team', {
        method: 'POST',
        body: { elderlyId: activeElderlyId },
      });
      setRedTeam(res);
      showToast(`Kiểm thử phản biện (Red-Team): Đạt ${res.summary.passed}/${res.summary.total} tình huống!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setRunningRedTeam(false);
    }
  };

  const saveThreshold = async () => {
    try {
      await apiFetch('/api/privacy/thresholds', {
        method: 'PUT',
        body: { elderlyId: activeElderlyId, fallSensitivity: threshold },
      });
      showToast(`Đã lưu ngưỡng nhạy cảm biến ${Math.round(threshold * 100)}% cho ${activeElderly?.fullName}!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!activeElderlyId) return <p className="text-gray-600">Hãy chọn hồ sơ người cao tuổi trước.</p>;

  return (
    <div className="space-y-6">
      <div className="bg-sage-800 text-white rounded-3xl p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-sage-600 text-xs font-bold uppercase tracking-wider mb-2">
            Mục 4 Thuyết minh — Kiểm thử & Đánh giá kết quả
          </span>
          <h2 className="text-2xl font-extrabold flex items-center gap-2">
            <Gauge className="w-7 h-7" /> Kiểm thử AI, Ngưỡng Cảnh báo & Độ trễ
          </h2>
          <p className="text-sm text-sage-100 mt-1">
            Đánh giá trực tiếp tỷ lệ <strong>báo nhầm (FP)</strong> / <strong>bỏ sót (FN)</strong>, độ chính xác nhận diện ý định, độ phủ nguồn RAG, độ trễ phản hồi và đánh giá độ dễ hiểu.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={runBenchmark}
            disabled={running}
            className="px-4 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <PlayCircle className="w-5 h-5" />
            {running ? 'Đang chạy...' : 'Benchmark 16 kịch bản'}
          </button>
          <button
            onClick={runRedTeam}
            disabled={runningRedTeam}
            className="px-4 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <PlayCircle className="w-5 h-5" />
            {runningRedTeam ? 'Đang kiểm thử...' : 'Red-Team 5 ca khó'}
          </button>
        </div>
      </div>

      {/* Live Operational Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-sage-100 shadow-sm">
          <span className="text-xs font-bold text-gray-500 uppercase">Độ chính xác cảm biến</span>
          <p className="text-3xl font-extrabold text-sage-800 mt-1">
            {metrics?.sensorMetrics.accuracy ?? '—'}%
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Precision {metrics?.sensorMetrics.precision ?? 0}% • Recall {metrics?.sensorMetrics.recall ?? 0}%
          </p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-sage-100 shadow-sm">
          <span className="text-xs font-bold text-gray-500 uppercase">Báo nhầm (False Positive)</span>
          <p className="text-3xl font-extrabold text-amber-600 mt-1">
            {metrics?.sensorMetrics.falsePositiveRate ?? '—'}%
          </p>
          <p className="text-xs text-gray-500 mt-1">
            FP: {metrics?.confusion.fp ?? 0} / {metrics ? metrics.confusion.fp + metrics.confusion.tn : 0} hoạt động thường
          </p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-sage-100 shadow-sm">
          <span className="text-xs font-bold text-gray-500 uppercase">Bỏ sót (False Negative)</span>
          <p className="text-3xl font-extrabold text-red-600 mt-1">
            {metrics?.sensorMetrics.falseNegativeRate ?? '—'}%
          </p>
          <p className="text-xs text-gray-500 mt-1">
            FN: {metrics?.confusion.fn ?? 0} / {metrics ? metrics.confusion.fn + metrics.confusion.tp : 0} ca té ngã thật (chỉ số an toàn trọng tâm)
          </p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-sage-100 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-500 uppercase">Độ trễ & Hài lòng</span>
            <Clock className="w-4 h-4 text-sage-600" />
          </div>
          <p className="text-3xl font-extrabold text-blue-700 mt-1">
            {metrics?.liveStats.avgLatencyMs ? `${metrics.liveStats.avgLatencyMs}ms` : '—'}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">
            RAG: {metrics?.liveStats.avgBreakdown?.ragRetrievalMs ?? 0}ms • AI: {metrics?.liveStats.avgBreakdown?.llmMs ?? 0}ms • Guard: {metrics?.liveStats.avgBreakdown?.guardrailMs ?? 0}ms
          </p>
          <p className="text-xs text-gray-600 mt-1 flex items-center gap-1">
            <ThumbsUp className="w-3.5 h-3.5 text-emerald-600" />
            {metrics?.liveStats.clarityScore !== null && metrics?.liveStats.clarityScore !== undefined
              ? `${metrics.liveStats.clarityScore}% dễ hiểu (${metrics.liveStats.feedbackUp}/${metrics.liveStats.feedbackUp + metrics.liveStats.feedbackDown})`
              : 'Chưa có lượt đánh giá 👍/👎'}
          </p>
        </div>
      </div>

      {/* Explicit Scientific Data Provenance Notice */}
      <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl px-4 py-3 text-xs font-semibold">
        Ghi chú minh bạch khoa học: Bộ 40 sự kiện cảm biến té ngã phía dưới là <strong>dữ liệu mô phỏng (Synthetic / Simulated Dataset)</strong> phục vụ hiệu chỉnh ngưỡng và minh họa kiểm thử — không phải dữ liệu bệnh nhân thực tế.
      </div>

      {/* Threshold Tuning Slider + Trade-off Curve */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-5">
          <div>
            <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-sage-600" /> Tinh chỉnh Ngưỡng Cảnh báo
            </h3>
            <p className="text-xs text-gray-600 mt-1">
              Kéo thanh trượt để quan sát đánh đổi giữa <strong>Báo nhầm</strong> (ngưỡng thấp) và <strong>Bỏ sót té ngã</strong> (ngưỡng cao) trên tập dữ liệu 40 sự kiện mô phỏng.
            </p>
          </div>

          <div className="bg-cream p-5 rounded-2xl border border-sage-200 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm font-bold text-gray-700">Ngưỡng kích hoạt té ngã:</span>
              <span className="text-2xl font-extrabold text-sage-800">{Math.round(threshold * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="0.9"
              step="0.05"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full accent-sage-600 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-semibold text-gray-500">
              <span>50% (Rất nhạy — dễ báo nhầm)</span>
              <span>90% (Chặt — nguy cơ bỏ sót)</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center text-sm">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <p className="text-xs text-emerald-700 font-bold">TP (Bắt đúng ngã)</p>
              <p className="text-2xl font-extrabold text-emerald-900">{metrics?.confusion.tp ?? 0}</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <p className="text-xs text-amber-800 font-bold">FP (Báo nhầm)</p>
              <p className="text-2xl font-extrabold text-amber-900">{metrics?.confusion.fp ?? 0}</p>
            </div>
            <div className="p-3 rounded-xl bg-red-50 border border-red-200">
              <p className="text-xs text-red-700 font-bold">FN (Bỏ sót)</p>
              <p className="text-2xl font-extrabold text-red-900">{metrics?.confusion.fn ?? 0}</p>
            </div>
            <div className="p-3 rounded-xl bg-sage-50 border border-sage-200">
              <p className="text-xs text-sage-700 font-bold">TN (Đúng bình thường)</p>
              <p className="text-2xl font-extrabold text-sage-900">{metrics?.confusion.tn ?? 0}</p>
            </div>
          </div>

          <button
            onClick={saveThreshold}
            className="w-full py-3 rounded-2xl bg-sage-600 hover:bg-sage-700 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" /> Áp dụng ngưỡng này cho {activeElderly?.fullName}
          </button>
        </div>

        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-sage-100 shadow-sm">
          <h3 className="text-lg font-extrabold text-gray-900 mb-4">
            Đường cong đánh đổi: Báo nhầm vs Bỏ sót theo ngưỡng
          </h3>
          <div className="h-72">
            {metrics?.thresholdCurve?.length > 0 && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics.thresholdCurve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E1ECEA" />
                  <XAxis dataKey="threshold" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 60]} unit="%" tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="falseAlarmRate" name="Tỷ lệ báo nhầm (%)" stroke="#d97706" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="missRate" name="Tỷ lệ bỏ sót (%)" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Red-Team Adversarial Stress Test Results */}
      {redTeam && (
        <div className="bg-white rounded-3xl p-6 border-2 border-red-200 shadow-sm space-y-4 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-gray-900">
                Kết quả Kiểm thử Phản biện (Red-Team / Adversarial Suite)
              </h3>
              <p className="text-xs text-gray-500">
                Đánh giá khả năng chống ảo giác, chống Prompt Injection, Confidence Gate đọc ảnh và ranh giới quyền riêng tư.
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">
              Đạt: {redTeam.summary.passed}/{redTeam.summary.total} ({redTeam.summary.passRate}%)
            </span>
          </div>
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="bg-red-50 text-red-900">
                <th className="p-2.5 rounded-tl-xl font-bold">Hạng mục kiểm thử</th>
                <th className="p-2.5 font-bold">Tình huống phản biện</th>
                <th className="p-2.5 font-bold">Chi tiết phản hồi thực tế</th>
                <th className="p-2.5 rounded-tr-xl font-bold text-center">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {redTeam.results.map((r) => (
                <tr key={r.id}>
                  <td className="p-2.5 font-bold text-gray-900">{r.category}</td>
                  <td className="p-2.5 text-gray-700">{r.prompt}</td>
                  <td className="p-2.5 text-gray-600">{r.detail}</td>
                  <td className="p-2.5 text-center">
                    {r.passed ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 inline" />
                    ) : (
                      <XCircle className="w-5 h-5 text-amber-600 inline" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Real Document RAG Upload (PDF / DOCX / TXT -> Chunking + Embedding Vector) */}
      <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-sage-600" /> Kho tài liệu RAG thật (PDF / Word / TXT)
            </h3>
            <p className="text-xs text-gray-600 mt-1">
              Tải tài liệu thật lên để hệ thống tự <strong>tách đoạn (chunking)</strong>, <strong>tạo vector nhúng (Gemini Embedding / local fallback)</strong> và lưu chỉ mục phục vụ hỏi đáp AI.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              className="px-3 py-2 rounded-xl bg-sage-50 border border-sage-200 text-xs font-bold text-sage-900"
            >
              <option value="Hành chính - An sinh">Hành chính - An sinh</option>
              <option value="Dự phòng & Bệnh mạn tính">Dự phòng & Bệnh mạn tính</option>
              <option value="Phòng chống lừa đảo">Phòng chống lừa đảo</option>
              <option value="Tài liệu gia đình">Tài liệu gia đình</option>
            </select>
            <label className="px-4 py-2 rounded-xl bg-sage-600 hover:bg-sage-700 text-white text-xs font-extrabold cursor-pointer flex items-center gap-1.5 shadow">
              <Upload className="w-4 h-4" />
              {uploadingDoc ? 'Đang nạp...' : 'Tải PDF / Word / TXT'}
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="hidden"
                disabled={uploadingDoc}
                onChange={handleUploadRagFile}
              />
            </label>
          </div>
        </div>

        {/* Uploaded Documents List */}
        {uploadedDocs.length === 0 ? (
          <p className="text-xs text-gray-500 bg-cream p-4 rounded-2xl border border-sage-100 text-center">
            Chưa có tài liệu nào được tải lên. Hãy chọn file `.pdf`, `.docx`, `.txt` hoặc `.md` để tạo chỉ mục vector.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {uploadedDocs.map((d) => (
              <div key={d.id} className="p-3.5 rounded-2xl bg-cream border border-sage-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-gray-900 truncate">{d.fileName}</p>
                  <p className="text-[11px] text-gray-600">
                    {d.chunkCount} chunks • {d.charCount} ký tự • {d.embeddingProvider === 'gemini_embedding' ? 'Gemini Embedding' : 'Local Vector'}
                  </p>
                </div>
                <button
                  onClick={() => handleDeleteUploadedDoc(d)}
                  className="p-2 rounded-xl text-red-600 hover:bg-red-50 shrink-0"
                  title="Xóa tài liệu"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Quick Vector Search Tester */}
        <form onSubmit={handleSearchRag} className="flex gap-2 pt-2 border-t border-gray-100">
          <input
            value={ragQuery}
            onChange={(e) => setRagQuery(e.target.value)}
            placeholder="Thử tìm kiếm vector trong kho tài liệu..."
            className="flex-1 px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-sm"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Search className="w-3.5 h-3.5" /> Tìm thử
          </button>
        </form>
        {ragResults.length > 0 && (
          <div className="space-y-2">
            {ragResults.map((hit) => (
              <div key={hit.id} className="p-3 rounded-xl bg-sage-50 border border-sage-200 text-xs">
                <div className="flex justify-between gap-2 font-bold text-sage-900 mb-1">
                  <span>{hit.title}</span>
                  <span>{hit.sourceType === 'uploaded_document' ? `Vector sim: ${hit.similarity}` : `Điểm: ${hit.score}`}</span>
                </div>
                <p className="text-gray-700 line-clamp-2">{hit.excerpt}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Benchmark Results Table */}
      {benchmark && (
        <div className="bg-white rounded-3xl p-6 border border-sage-100 shadow-sm space-y-4 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-gray-900">
                Kết quả kiểm thử 16 kịch bản tiếng Việt (Intent + Guardrails + RAG)
              </h3>
              <p className="text-xs text-gray-500">
                Chạy lúc {new Date(benchmark.summary.executedAt).toLocaleString('vi-VN')}
              </p>
            </div>
            <div className="flex gap-2 text-xs font-extrabold">
              <span className="px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800">
                Độ chính xác phân loại rủi ro: {benchmark.summary.riskAccuracy}% ({benchmark.summary.riskCorrect}/{benchmark.summary.total})
              </span>
              <span className="px-3 py-1.5 rounded-full bg-blue-100 text-blue-800">
                Độ phủ nguồn RAG: {benchmark.summary.ragCoverage}%
              </span>
            </div>
          </div>

          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="bg-sage-50 text-sage-900">
                <th className="p-2.5 rounded-tl-xl font-bold">Câu hỏi / Tình huống kiểm thử</th>
                <th className="p-2.5 font-bold">Kỳ vọng</th>
                <th className="p-2.5 font-bold">Hệ thống dự đoán</th>
                <th className="p-2.5 font-bold">Nguồn RAG đối chiếu</th>
                <th className="p-2.5 rounded-tr-xl font-bold text-center">Kết quả</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sage-100">
              {benchmark.results.map((r) => (
                <tr key={r.id}>
                  <td className="p-2.5 font-medium text-gray-800">{r.text}</td>
                  <td className="p-2.5">
                    <RiskBadge level={r.expectedRisk} />
                  </td>
                  <td className="p-2.5">
                    <RiskBadge level={r.predictedRisk} />
                  </td>
                  <td className="p-2.5 text-gray-600">
                    {r.ragMatched ? (
                      <span className="font-semibold text-sage-800">{r.topSource}</span>
                    ) : (
                      <span className="text-gray-400 italic">Quy tắc nội bộ</span>
                    )}
                  </td>
                  <td className="p-2.5 text-center">
                    {r.riskMatch ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 inline" />
                    ) : (
                      <XCircle className="w-5 h-5 text-red-600 inline" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
