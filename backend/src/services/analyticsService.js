import { getDb, getTodayStr } from '../db/store.js';
import { getDefaultThresholds } from './cryptoService.js';

const CONFOUNDING_KEYWORDS = [
  { kw: 'van dong', label: 'vừa vận động / đi bộ' },
  { kw: 'di bo', label: 'vừa đi bộ' },
  { kw: 'leo cau thang', label: 'vừa leo cầu thang' },
  { kw: 'thoi tiet', label: 'đổi thời tiết' },
  { kw: 'troi lanh', label: 'trời lạnh' },
  { kw: 'dau', label: 'có cơn đau cấp' },
  { kw: 'mat ngu', label: 'mất ngủ đêm trước' },
  { kw: 'ca phe', label: 'vừa dùng cà phê/trà' },
  { kw: 'lo lang', label: 'tâm lý căng thẳng/lo lắng' },
];

function stripDiacritics(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function detectConfounders(note = '') {
  const norm = stripDiacritics(note);
  if (!norm) return [];
  return CONFOUNDING_KEYWORDS.filter((c) => norm.includes(c.kw)).map((c) => c.label);
}

/**
 * Compute personalized 14–30 day baseline from the elderly user's own readings.
 */
export function computePersonalBaseline(elderly) {
  const db = getDb();
  const thirtyDaysAgo = Date.now() - 30 * 24 * 3600 * 1000;
  const vitals = db.vitals
    .filter((v) => v.elderlyId === elderly.id && new Date(v.recordedAt).getTime() >= thirtyDaysAgo)
    .sort((a, b) => new Date(a.recordedAt) - new Date(b.recordedAt));

  const bpBaseline =
    vitals.length >= 2
      ? {
          sampleCount: vitals.length,
          avgSystolic: Math.round(vitals.reduce((s, v) => s + v.systolic, 0) / vitals.length),
          avgDiastolic: Math.round(vitals.reduce((s, v) => s + v.diastolic, 0) / vitals.length),
          windowDays: 30,
        }
      : null;

  const quizzes = db.quizAttempts
    .filter((q) => q.elderlyId === elderly.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const cognitiveBaseline =
    quizzes.length >= 2
      ? {
          sampleCount: quizzes.length,
          avgScore: Math.round(quizzes.reduce((s, q) => s + q.score, 0) / quizzes.length),
        }
      : null;

  return { bpBaseline, cognitiveBaseline };
}

export function buildActivityTimeline(elderly) {
  const thresholds = { ...getDefaultThresholds(), ...(elderly.alertThresholds || {}) };
  const nowHour = new Date().getHours();
  const basePattern = [
    2, 1, 1, 1, 2, 18, 52, 74, 65, 48, 36, 58,
    42, 15, 22, 46, 68, 55, 44, 38, 25, 14, 6, 3,
  ];
  const shift = elderly.id.charCodeAt(elderly.id.length - 1) % 7;
  const isCritical = elderly.safetyStatus === 'critical';

  return basePattern.map((val, hour) => {
    let activity = Math.max(0, Math.min(100, val + ((hour + shift) % 5) - 2));
    let anomaly = false;
    if (isCritical && hour >= Math.max(0, nowHour - 2) && hour <= nowHour) {
      activity = 2;
      anomaly = true;
    } else if (hour === 13 && thresholds.inactivityHours <= 2) {
      anomaly = true;
    }
    return {
      hour: `${String(hour).padStart(2, '0')}:00`,
      activity,
      isFuture: hour > nowHour,
      anomaly,
      status: anomaly ? 'Bất thường' : activity >= 35 ? 'Hoạt động tốt' : activity >= 12 ? 'Nghỉ nhẹ' : 'Ngủ / Yên tĩnh',
    };
  });
}

/**
 * Time-series trend & anomaly detection using personalized baseline + confounding factors.
 * Pass excludeChatDerived: true when serving medical_staff without shareChatWithDoctor consent.
 */
export function detectTrendsAndAnomalies(elderly, options = {}) {
  const { excludeChatDerived = false } = options;
  const db = getDb();
  const thresholds = { ...getDefaultThresholds(), ...(elderly.alertThresholds || {}) };
  const { bpBaseline, cognitiveBaseline } = computePersonalBaseline(elderly);
  const anomalies = [];

  // 1. Blood pressure trend vs personal baseline + confounders
  const vitals = db.vitals
    .filter((v) => v.elderlyId === elderly.id)
    .sort((a, b) => new Date(a.recordedAt) - new Date(b.recordedAt));

  if (vitals.length >= 3) {
    const last3 = vitals.slice(-3);
    const latest = last3[2];
    const confounders = detectConfounders(latest.note);
    const strictlyRising =
      last3[0].systolic < last3[1].systolic && last3[1].systolic < last3[2].systolic;
    const baselineDelta = bpBaseline ? latest.systolic - bpBaseline.avgSystolic : 0;
    const highCount = last3.filter(
      (v) => v.systolic >= thresholds.bpHighSys || v.diastolic >= thresholds.bpHighDia
    ).length;

    const confounderText =
      confounders.length > 0
        ? ` (Lưu ý yếu tố gây nhiễu ghi nhận: ${confounders.join(', ')})`
        : '';

    if (strictlyRising && (latest.systolic >= thresholds.bpHighSys - 5 || baselineDelta >= 12)) {
      anomalies.push({
        id: 'trend_bp_rising',
        severity: confounders.length > 0 ? 'medium' : 'high',
        domain: 'Dự phòng và bệnh mạn',
        derivedFromChat: false,
        confounders,
        baselineRef: bpBaseline ? `${bpBaseline.avgSystolic}/${bpBaseline.avgDiastolic} mmHg (${bpBaseline.sampleCount} lần)` : null,
        title: `Xu hướng huyết áp tăng dần 3 lần đo liên tiếp${baselineDelta >= 12 ? ` (+${baselineDelta} so với nền cá nhân)` : ''}`,
        detail: `${last3.map((v) => `${v.systolic}/${v.diastolic}`).join(' → ')} mmHg.${confounderText} Đề xuất nghỉ ngơi đo lại và hỏi bác sĩ.`,
      });
    } else if (highCount >= 2 || baselineDelta >= 18) {
      anomalies.push({
        id: 'trend_bp_elevated',
        severity: 'medium',
        domain: 'Dự phòng và bệnh mạn',
        derivedFromChat: false,
        confounders,
        baselineRef: bpBaseline ? `${bpBaseline.avgSystolic}/${bpBaseline.avgDiastolic} mmHg` : null,
        title: `${highCount}/3 lần đo gần nhất vượt ngưỡng ${thresholds.bpHighSys}/${thresholds.bpHighDia} mmHg`,
        detail: `Huyết áp gần nhất: ${latest.systolic}/${latest.diastolic} mmHg.${confounderText} Khuyến nghị nhắc bác đo đúng tư thế.`,
      });
    }
  }

  // 2. Repeated missed medication check
  const meds = db.medications.filter((m) => m.elderlyId === elderly.id && m.active !== false);
  let missedTotal = 0;
  for (let i = 1; i <= 3; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    missedTotal += meds.filter((m) => !m.logs?.[key]).length;
  }
  const today = getTodayStr();
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const overdueToday = meds.filter((m) => {
    if (m.logs?.[today]) return false;
    const [hh, mm] = String(m.time).split(':').map(Number);
    return nowMin - (hh * 60 + mm) >= thresholds.missedMedMinutes;
  });

  if (overdueToday.length > 0) {
    anomalies.push({
      id: 'trend_med_overdue',
      severity: 'medium',
      domain: 'Dự phòng và bệnh mạn',
      derivedFromChat: false,
      title: `Quá giờ ${overdueToday.length} cữ thuốc hôm nay (> ${thresholds.missedMedMinutes} phút)`,
      detail: overdueToday.map((m) => `${m.time} ${m.name}`).join(', ') + '. Nên gọi nhắc bác uống thuốc.',
    });
  } else if (missedTotal >= 3) {
    anomalies.push({
      id: 'trend_med_missed',
      severity: 'medium',
      domain: 'Dự phòng và bệnh mạn',
      derivedFromChat: false,
      title: `Bỏ lỡ ${missedTotal} lượt thuốc trong 3 ngày qua`,
      detail: 'Cần kiểm tra xem bác có quên giờ, gặp tác dụng phụ hoặc khó mở vỉ thuốc không.',
    });
  }

  // 3. Separate Crisis vs Loneliness signals (filtered if excludeChatDerived!)
  if (!excludeChatDerived) {
    const sevenDaysAgo = Date.now() - 7 * 24 * 3600 * 1000;
    const recentChats = db.interactions.filter(
      (i) => i.elderlyId === elderly.id && new Date(i.createdAt).getTime() >= sevenDaysAgo
    );
    const crisisChats = recentChats.filter((i) => i.containsSelfHarmCrisis).length;
    if (crisisChats > 0) {
      anomalies.push({
        id: 'trend_safety_crisis',
        severity: 'critical',
        domain: 'Chăm sóc tại nhà',
        derivedFromChat: true,
        title: `KHẨN CẤP AN TOÀN: ${crisisChats} tín hiệu nguy cơ tự làm hại bản thân`,
        detail: 'Phải liên hệ trực tiếp người thân và hỗ trợ y tế ngay lập tức — KHÔNG gom vào bản tin định kỳ.',
      });
    }

    const lonelyChats = recentChats.filter((i) => i.containsLonelySignal).length;
    const negativeMoods = db.moodLogs.filter(
      (m) =>
        m.elderlyId === elderly.id &&
        (m.mood === 'lonely' || m.mood === 'tired') &&
        new Date(m.createdAt).getTime() >= sevenDaysAgo
    ).length;

    if (lonelyChats >= 1 || negativeMoods >= 2) {
      anomalies.push({
        id: 'trend_loneliness',
        severity: 'medium',
        domain: 'Tinh thần - xã hội',
        derivedFromChat: true,
        title: 'Tín hiệu sàng lọc cô đơn / giảm năng lượng tinh thần',
        detail: `Ghi nhận ${lonelyChats} cuộc trò chuyện và ${negativeMoods} lần tâm trạng buồn/mệt trong 7 ngày qua. Gợi ý người thân gọi video hoặc rủ bác đi CLB. (Không thay thế chẩn đoán tâm lý).`,
      });
    }
  }

  // 4. Cognitive quiz trend relative to personal baseline
  const quizzes = db.quizAttempts
    .filter((q) => q.elderlyId === elderly.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  if (quizzes.length >= 2) {
    const latestQuiz = quizzes[quizzes.length - 1];
    const avg = cognitiveBaseline?.avgScore ?? Math.round(quizzes.reduce((s, q) => s + q.score, 0) / quizzes.length);
    if (avg < 60 || (cognitiveBaseline && latestQuiz.score <= avg - 30)) {
      anomalies.push({
        id: 'trend_cognitive',
        severity: 'low',
        domain: 'Tinh thần - xã hội',
        derivedFromChat: false,
        title: `Điểm bài tập nhận thức giảm so với mức nền cá nhân (${latestQuiz.score} vs TB ${avg}/100)`,
        detail: 'Có thể hỏi thăm thêm khả năng tập trung, thị lực khi đọc chữ hoặc trao đổi nhẹ nhàng cùng bác sĩ.',
      });
    }
  }

  return anomalies;
}

/**
 * Smart Alert Digest: groups low/medium alerts to reduce alert fatigue,
 * while ALWAYS surfacing critical/high and bypassDigest (self-harm crisis) alerts immediately.
 */
export function buildAlertDigest(alerts = []) {
  const open = alerts.filter((a) => a.status === 'open');
  const urgent = open.filter(
    (a) => a.bypassDigest || a.riskLevel === 'critical' || a.riskLevel === 'high'
  );
  const routine = open.filter(
    (a) => !a.bypassDigest && (a.riskLevel === 'medium' || a.riskLevel === 'low')
  );

  const groupedByDomain = {};
  for (const a of routine) {
    if (!groupedByDomain[a.domain]) groupedByDomain[a.domain] = [];
    groupedByDomain[a.domain].push(a);
  }

  return {
    urgentCount: urgent.length,
    routineCount: routine.length,
    urgentAlerts: urgent,
    routineGroups: Object.entries(groupedByDomain).map(([domain, items]) => ({
      domain,
      count: items.length,
      latestTitle: items[0]?.title,
      items,
    })),
    fatiguePrevented: routine.length >= 2,
  };
}
