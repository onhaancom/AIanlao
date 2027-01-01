import { getDb, saveDb, generateId, getTodayStr } from '../db/store.js';
import { normalizeVi } from '../rag/retriever.js';
import { broadcastToFamily } from './events.js';

function dateOffsetStr(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateVi(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function parseRelativeDateVi(text) {
  const norm = normalizeVi(text);
  const today = new Date();

  if (norm.includes('ngay kia') || norm.includes('ngay mot') || /\bmot\b/.test(norm)) {
    return dateOffsetStr(2);
  }
  if (norm.includes('ngay mai') || /\bmai\b/.test(norm)) {
    return dateOffsetStr(1);
  }
  if (norm.includes('hom nay') || norm.includes('sang nay') || norm.includes('trua nay') || norm.includes('chieu nay') || norm.includes('toi nay')) {
    return dateOffsetStr(0);
  }

  // Explicit dd/mm or dd/mm/yyyy
  const dmyMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{4}))?\b/);
  if (dmyMatch) {
    const day = String(Math.min(31, Number(dmyMatch[1]))).padStart(2, '0');
    const month = String(Math.min(12, Number(dmyMatch[2]))).padStart(2, '0');
    const year = dmyMatch[3] ? Number(dmyMatch[3]) : today.getFullYear();
    return `${year}-${month}-${day}`;
  }

  // Vietnamese spoken "ngày 25 tháng 12" or "25 tháng 12"
  const spokenDmMatch = norm.match(/(?:ngay\s+)?(\d{1,2})\s+thang\s+(\d{1,2})(?:\s+nam\s+(\d{4}))?/);
  if (spokenDmMatch) {
    const day = String(Math.min(31, Number(spokenDmMatch[1]))).padStart(2, '0');
    const month = String(Math.min(12, Number(spokenDmMatch[2]))).padStart(2, '0');
    const year = spokenDmMatch[3] ? Number(spokenDmMatch[3]) : today.getFullYear();
    return `${year}-${month}-${day}`;
  }

  // Vietnamese spoken "ngày 26" (day of current month)
  const spokenDayOnly = norm.match(/ngay\s+(\d{1,2})\b/);
  if (spokenDayOnly) {
    const dayNum = Number(spokenDayOnly[1]);
    if (dayNum >= 1 && dayNum <= 31) {
      const month = String(today.getMonth() + 1).padStart(2, '0');
      const day = String(dayNum).padStart(2, '0');
      return `${today.getFullYear()}-${month}-${day}`;
    }
  }

  // Vietnamese day of week (thu hai .. chu nhat)
  const dowMap = [
    { kw: 'chu nhat', dow: 0 },
    { kw: 'thu hai', dow: 1 },
    { kw: 'thu 2', dow: 1 },
    { kw: 'thu ba', dow: 2 },
    { kw: 'thu 3', dow: 2 },
    { kw: 'thu tu', dow: 3 },
    { kw: 'thu 4', dow: 3 },
    { kw: 'thu nam', dow: 4 },
    { kw: 'thu 5', dow: 4 },
    { kw: 'thu sau', dow: 5 },
    { kw: 'thu 6', dow: 5 },
    { kw: 'thu bay', dow: 6 },
    { kw: 'thu 7', dow: 6 },
  ];
  for (const item of dowMap) {
    if (norm.includes(item.kw)) {
      const currentDow = today.getDay();
      let diff = (item.dow - currentDow + 7) % 7;
      if (diff === 0) diff = 7;
      return dateOffsetStr(diff);
    }
  }

  return null;
}

function parseTimeVi(text) {
  const norm = normalizeVi(text);
  const isAfternoon = norm.includes('chieu');
  const isEvening = norm.includes('toi') || norm.includes('dem');
  const isNoon = norm.includes('trua');

  // Match "8 giờ 30", "8h30", "8:30", "8 giờ rưỡi", "4 giờ chiều"
  const m = norm.match(/(\d{1,2})\s*(?:gio|h|:)\s*(\d{1,2}|ruoi)?/);
  if (m) {
    let hour = Number(m[1]);
    let minute = 0;
    if (m[2] === 'ruoi') minute = 30;
    else if (m[2]) minute = Math.min(59, Number(m[2]));

    if ((isAfternoon || isEvening) && hour >= 1 && hour <= 11) {
      hour += 12;
    } else if (isNoon && hour >= 1 && hour <= 2) {
      hour += 12;
    }
    if (hour >= 0 && hour <= 23) {
      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    }
  }

  if (isAfternoon) return '15:00';
  if (isEvening) return '19:00';
  if (isNoon) return '12:00';
  if (norm.includes('sang')) return '08:00';
  return null;
}

function inferCategory(text) {
  const norm = normalizeVi(text);
  if (norm.includes('kham') || norm.includes('bac si') || norm.includes('benh vien') || norm.includes('xet nghiem') || norm.includes('tram y te') || norm.includes('tai kham')) {
    return 'medical';
  }
  if (norm.includes('clb') || norm.includes('cau lac bo') || norm.includes('duong sinh') || norm.includes('co tuong') || norm.includes('van hoa') || norm.includes('sinh hoat')) {
    return 'club';
  }
  if (norm.includes('goi') || norm.includes('tham') || norm.includes('con trai') || norm.includes('con gai') || norm.includes('chau') || norm.includes('gia dinh') || norm.includes('video')) {
    return 'family';
  }
  return 'routine';
}

function extractLocation(rawText) {
  const m = rawText.match(/(?:tại|ở)\s+([^,.!?;\n]{3,60})/i);
  return m ? m[1].trim() : '';
}

function formatDateTimeFromSeconds(secondsOffset) {
  const target = new Date(Date.now() + secondsOffset * 1000);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return {
    date: `${y}-${m}-${d}`,
    time: `${hh}:${mm}`,
    dueAtIso: target.toISOString(),
  };
}

function parseRelativeOffsetSeconds(text) {
  const norm = normalizeVi(text);
  if (norm.includes('nua tieng') || norm.includes('nua gio')) return 30 * 60;
  if (norm.includes('vai giay')) return 10;
  if (norm.includes('vai phut')) return 5 * 60;
  if (norm.includes('vai tieng') || norm.includes('vai gio')) return 120 * 60;

  const hourHalf = norm.match(/(\d{1,2})\s*(?:tieng|gio)\s*ruoi\s*(?:nua|sau)?/);
  if (hourHalf) return (Number(hourHalf[1]) * 60 + 30) * 60;

  const wordNumMap = { mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, muoi: 10, lam: 15 };
  const secMatch = norm.match(/(\d{1,3}|muoi|lam|nam)\s*giay\s*(?:nua|sau)/);
  if (secMatch) {
    const val = Number(secMatch[1]) || wordNumMap[secMatch[1]] || 10;
    return val;
  }

  const hrMatch = norm.match(/(\d{1,2}|mot|hai|ba|bon|nam|sau)\s*(?:tieng|gio)\s*(?:nua|sau)/);
  if (hrMatch) {
    const val = Number(hrMatch[1]) || wordNumMap[hrMatch[1]] || 1;
    return val * 3600;
  }

  const minMatch = norm.match(/(\d{1,3}|mot|hai|ba|bon|nam|muoi|lam)\s*phut\s*(?:nua|sau)/);
  if (minMatch) {
    const val = Number(minMatch[1]) || wordNumMap[minMatch[1]] || 5;
    return val * 60;
  }

  return null;
}

function extractCleanEventTitle(rawText) {
  const stopBoundary = '(?<=^|\\s)';
  const endBoundary = '(?=\\s|$|[,.!?;])';
  let t = rawText
    .replace(new RegExp(`${stopBoundary}(?:đặt lịch|tạo lịch|tao lich|thêm lịch|nhắc bác|nhắc tôi|ghi lịch|hẹn lịch|giúp bác|giúp tôi|cho bác|cho tôi|hãy|làm ơn|nhé|ạ|cần làm|cần)${endBoundary}`, 'gi'), ' ')
    .replace(new RegExp(`${stopBoundary}(?:tại|ở)\\s+[^,.!?;\\n]{3,60}`, 'gi'), ' ')
    .replace(new RegExp(`${stopBoundary}(?:nửa tiếng|nửa giờ|vài giây|vài phút|vài tiếng|vài giờ|\\d{1,3}\\s*(?:giây|phút|tiếng|giờ)(?:\\s*rưỡi)?)\\s*(?:nữa|sau)?${endBoundary}`, 'gi'), ' ')
    .replace(new RegExp(`${stopBoundary}(?:lúc|vào lúc)?\\s*\\d{1,2}\\s*(?:giờ|h|:)\\s*(?:\\d{1,2}|rưỡi)?\\s*(?:sáng|trưa|chiều|tối|đêm)?${endBoundary}`, 'gi'), ' ')
    .replace(new RegExp(`${stopBoundary}(?:ngày\\s+\\d{1,2}\\s+tháng\\s+\\d{1,2}|ngày\\s+\\d{1,2}|ngày mai|ngày kia|ngày mốt|hôm nay|sáng nay|trưa nay|chiều nay|tối nay|thứ\\s+(?:hai|ba|tư|năm|sáu|bảy|\\d)|chủ nhật)${endBoundary}`, 'gi'), ' ')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{4})?\b/g, ' ')
    .replace(new RegExp(`${stopBoundary}(?:vào|đi|buổi sáng|buổi trưa|buổi chiều|buổi tối)${endBoundary}`, 'gi'), ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .trim();

  if (!t || t.length < 3) return 'Lịch hẹn mới';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Detects and executes (or prepares) a voice command for:
 * 1) Marking medication as taken
 * 2) Scheduling a new calendar event
 */
export function tryExecuteVoiceAction(text, elderly, contextLabel = 'general') {
  if (!text || !elderly) return null;
  const norm = normalizeVi(text);
  const db = getDb();
  const today = getTodayStr();

  // -----------------------------------------------------------
  // ACTION 1: MARK MEDICATION AS TAKEN
  // -----------------------------------------------------------
  const isMedReport =
    norm.includes('thuoc') &&
    (norm.includes('uong roi') ||
      norm.includes('da uong') ||
      norm.includes('uong xong') ||
      norm.includes('moi uong') ||
      norm.includes('vua uong') ||
      norm.includes('bao uong') ||
      norm.includes('danh dau'));

  const isAskingAboutMed =
    norm.includes('?') ||
    norm.includes('may gio') ||
    norm.includes('co sao khong') ||
    norm.includes('quen') ||
    norm.includes('chua uong');

  if (isMedReport && !isAskingAboutMed) {
    const meds = db.medications
      .filter((m) => m.elderlyId === elderly.id && m.active !== false)
      .sort((a, b) => a.time.localeCompare(b.time));

    if (meds.length === 0) {
      return {
        type: 'medication_not_found',
        executed: false,
        spoken_reply_vi: 'Dạ bác chưa có lịch thuốc nào hôm nay để đánh dấu. Bác nhờ người thân thêm cữ thuốc giúp nhé!',
      };
    }

    // Match by medication name, purpose keywords, or session
    let matched = [];
    const sessionFilter =
      norm.includes('sang') ? 'morning'
        : norm.includes('trua') ? 'noon'
          : norm.includes('toi') || norm.includes('dem') ? 'evening'
            : null;

    // 1. Direct name or purpose token match (ignore generic words like "thuoc", "vien", "uong")
    const ignoreMedWords = new Set(['thuoc', 'vien', 'uong', 'loai', 'lieu', 'benh', 'ho', 'tro', 'bo', 'sung']);
    for (const m of meds) {
      const mText = normalizeVi(`${m.name} ${m.purpose}`);
      const tokens = mText.split(' ').filter((w) => w.length >= 3 && !ignoreMedWords.has(w));
      if (tokens.some((tk) => norm.includes(tk))) {
        matched.push(m);
      }
    }

    // 2. Fallback to session match
    if (matched.length === 0 && sessionFilter) {
      matched = meds.filter((m) => m.session === sessionFilter);
    }

    // 3. Fallback to first untaken medication of the day (or current session)
    if (matched.length === 0) {
      const untaken = meds.filter((m) => !m.logs?.[today]);
      if (untaken.length > 0) {
        matched = [untaken[0]];
      }
    }

    if (matched.length === 0) {
      return {
        type: 'medication_already_taken',
        executed: false,
        spoken_reply_vi: 'Dạ tuyệt vời quá! Hôm nay bác đã đánh dấu uống đầy đủ tất cả các cữ thuốc rồi ạ!',
      };
    }

    const updated = [];
    for (const med of matched) {
      if (!med.logs) med.logs = {};
      if (!med.logMeta) med.logMeta = {};
      med.logs[today] = true;
      med.logMeta[today] = {
        updatedAt: new Date().toISOString(),
        source: 'voice_command',
      };
      updated.push({ id: med.id, name: med.name, time: med.time, purpose: med.purpose });
    }
    saveDb();

    broadcastToFamily(elderly.caregiverId, 'meds:updated', {
      elderlyId: elderly.id,
      voiceReported: true,
      meds: updated,
      date: today,
    });

    const names = updated.map((m) => `${m.name} (${m.time})`).join(', ');
    return {
      type: 'medication_marked_taken',
      executed: true,
      date: today,
      medications: updated,
      spoken_reply_vi: `Dạ con đã đánh dấu bác uống xong: ${names} hôm nay rồi ạ! Con cũng đã cập nhật ngay để ${elderly.emergencyContact?.name || 'người thân'} yên tâm nhé.`,
      structured: {
        intent: 'voice_mark_medication_taken',
        domain: 'Dự phòng và bệnh mạn',
        risk_level: 'low',
        confidence: 0.96,
        action_required: 'none',
        source_citation: 'Lịch thuốc cá nhân An Lão AI',
        human_in_the_loop_required: false,
        safety_disclaimer: 'Nếu con đánh dấu nhầm thuốc, bác bấm nút "Hoàn tác" ngay bên dưới nhé.',
        spoken_reply_vi: `Dạ con đã đánh dấu bác uống xong: ${names} hôm nay rồi ạ!`,
      },
    };
  }

  // -----------------------------------------------------------
  // ACTION 2A: UPDATE / RESCHEDULE EXISTING CALENDAR EVENT
  // -----------------------------------------------------------
  const explicitUpdateVerb =
    norm.includes('doi lich') ||
    norm.includes('sua lich') ||
    norm.includes('chinh lich') ||
    norm.includes('chuyen lich') ||
    norm.includes('chuyen xuong') ||
    norm.includes('chuyen sang') ||
    norm.includes('chuyen gio') ||
    norm.includes('doi gio') ||
    norm.includes('doi ngay') ||
    norm.includes('doi sang') ||
    norm.includes('doi hen') ||
    norm.includes('lui lich') ||
    norm.includes('lui xuong') ||
    norm.includes('lui sang') ||
    norm.includes('chinh gio') ||
    norm.includes('sua gio') ||
    norm.includes('thay doi') ||
    norm.includes('cap nhat') ||
    (norm.includes('khong ') && norm.includes(' nua'));

  const isCreateVerb =
    norm.includes('dat lich') ||
    norm.includes('tao lich') ||
    norm.includes('them lich') ||
    norm.includes('hen lich');

  if (explicitUpdateVerb || (contextLabel === 'calendar_voice' && !isCreateVerb)) {
    const events = db.calendarEvents
      .filter((e) => e.elderlyId === elderly.id)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

    if (events.length === 0) {
      return {
        type: 'calendar_event_not_found',
        executed: false,
        spoken_reply_vi: 'Dạ bác chưa có lịch hẹn nào để sửa ạ. Bác có thể nói "Đặt lịch ..." để tạo lịch mới nhé!',
      };
    }

    const parsedDate = parseRelativeDateVi(text);
    const parsedTime = parseTimeVi(text);
    const ignoreEvtWords = new Set([
      'lich', 'doi', 'sua', 'chinh', 'chuyen', 'xuong', 'sang', 'thanh', 'qua', 'luc', 'vao',
      'ngay', 'mai', 'kia', 'mot', 'hom', 'nay', 'gio', 'ruoi', 'chieu', 'toi', 'trua',
      'thang', 'nam', 'thu', 'hai', 'sau', 'bay', 'chu', 'nhat', 'tai', 'cho', 'bac', 'giup',
      'khong', 'nua', 'cung', 'thay', 'cap', 'nhat', 'nhac', 'con',
    ]);

    const scored = events
      .map((evt) => {
        const eNorm = normalizeVi(`${evt.title} ${evt.notes || ''} ${evt.location || ''}`);
        const tokens = [...new Set(eNorm.split(' ').filter((w) => w.length >= 2 && !ignoreEvtWords.has(w)))];
        let hits = tokens.filter((tk) => norm.includes(tk)).length;
        // Strong bonus when the spoken date matches the existing event's date!
        if (parsedDate && evt.date === parsedDate) hits += 3;
        return { evt, hits };
      })
      .sort((a, b) => b.hits - a.hits);

    const best = scored[0];
    // If on calendar page with no explicit update verb and zero match, fall through to create
    if (!explicitUpdateVerb && (!best || best.hits < 2)) {
      // fall through to Action 2B
    } else {
      const target = best?.hits > 0 ? best.evt : events.find((e) => e.date >= today) || events[0];
      const previousEvent = { ...target };

      const newLocation = extractLocation(text);
      // Only change event date if the spoken text has a destination date (e.g. "sang ngày ...", "qua ngày ...")
      const destDateMatch = text.match(/(?:sang|qua|đến|chuyển sang|đổi sang|dời sang)\s+([^,.!?;]+)/i);
      const destDate = destDateMatch ? parseRelativeDateVi(destDateMatch[1]) : null;

      if (destDate) target.date = destDate;
      else if (parsedDate && parsedDate !== target.date && (norm.includes('doi ngay') || norm.includes('chuyen ngay') || norm.includes('sang '))) {
        target.date = parsedDate;
      }

      if (parsedTime) target.time = parsedTime;
      if (newLocation) target.location = newLocation;

      // Handle note edits like "không tập dưỡng sinh nữa"
      const negateMatch = text.match(/không\s+([^,.!?;]+?)\s+nữa/i);
      if (negateMatch) {
        const noteUpdate = `Đã cập nhật: không ${negateMatch[1].trim()} nữa.`;
        target.notes = target.notes ? `${target.notes} • ${noteUpdate}` : noteUpdate;
      }

      saveDb();
      broadcastToFamily(elderly.caregiverId, 'calendar:updated', {
        elderlyId: elderly.id,
        event: target,
        viaVoice: true,
      });

      const dateVi = formatDateVi(target.date);
      return {
        type: 'calendar_event_updated',
        executed: true,
        event: { ...target },
        previousEvent,
        spoken_reply_vi: `Dạ con đã cập nhật lịch "${target.title}" (ngày ${dateVi} lúc ${target.time})${negateMatch ? `: không ${negateMatch[1].trim()} nữa` : ''}${target.location ? ` tại ${target.location}` : ''} rồi ạ!`,
        structured: {
          intent: 'voice_update_calendar_event',
          domain: 'Chăm sóc tại nhà',
          risk_level: 'low',
          confidence: 0.94,
          action_required: 'none',
          source_citation: 'Lịch sinh hoạt An Lão AI',
          human_in_the_loop_required: false,
          safety_disclaimer: 'Nếu thông tin chưa đúng, bác bấm "Hoàn tác" hoặc nút "Sửa" trên thẻ lịch để chỉnh lại nhé.',
          spoken_reply_vi: `Dạ con đã cập nhật lịch "${target.title}" (ngày ${dateVi} lúc ${target.time}) rồi ạ!`,
        },
      };
    }
  }

  // -----------------------------------------------------------
  // ACTION 2B: SCHEDULE NEW CALENDAR EVENT (supports relative offset + "ngày X tháng Y")
  // -----------------------------------------------------------
  const offsetSeconds = parseRelativeOffsetSeconds(text);
  const hasExplicitDateOrMonth = /\bngay\s+\d{1,2}\s+thang\s+\d{1,2}\b/.test(norm) || /\b\d{1,2}[\/\-]\d{1,2}\b/.test(text);
  const isScheduleCommand =
    offsetSeconds !== null ||
    hasExplicitDateOrMonth ||
    norm.includes('dat lich') ||
    norm.includes('tao lich') ||
    norm.includes('them lich') ||
    norm.includes('hen lich') ||
    norm.includes('ghi lich') ||
    ((norm.includes('nhac bac') || norm.includes('nhac toi') || norm.includes('nhac con')) &&
      !norm.includes('uong thuoc'));

  if (isScheduleCommand) {
    const offsetDT = offsetSeconds !== null ? formatDateTimeFromSeconds(offsetSeconds) : null;
    const parsedDate = offsetDT?.date || parseRelativeDateVi(text) || dateOffsetStr(1);
    const parsedTime = offsetDT?.time || parseTimeVi(text) || '08:00';
    const location = extractLocation(text);
    const category = inferCategory(text);
    const title = extractCleanEventTitle(text);

    const newEvent = {
      id: generateId('evt'),
      elderlyId: elderly.id,
      title,
      category,
      date: parsedDate,
      time: parsedTime,
      dueAtIso: offsetDT?.dueAtIso || null,
      location,
      notes: `Đặt bằng giọng nói: "${text}"`,
      createdBy: elderly.id,
      createdVia: 'voice',
    };

    db.calendarEvents.push(newEvent);
    saveDb();

    broadcastToFamily(elderly.caregiverId, 'calendar:updated', {
      elderlyId: elderly.id,
      event: newEvent,
      viaVoice: true,
    });

    const dateVi = formatDateVi(parsedDate);
    return {
      type: 'calendar_event_created',
      executed: true,
      event: newEvent,
      spoken_reply_vi: `Dạ con đã đặt lịch "${title}" vào ngày ${dateVi} lúc ${parsedTime}${location ? ` tại ${location}` : ''} rồi ạ! Con cũng đã đồng bộ lên lịch của ${elderly.emergencyContact?.name || 'người thân'} rồi nhé.`,
      structured: {
        intent: 'voice_schedule_calendar_event',
        domain: 'Chăm sóc tại nhà',
        risk_level: 'low',
        confidence: 0.94,
        action_required: 'none',
        source_citation: 'Lịch sinh hoạt An Lão AI',
        human_in_the_loop_required: false,
        safety_disclaimer: 'Nếu ngày giờ chưa đúng, bác có thể bấm "Hoàn tác / Xóa" ngay bên dưới hoặc nói lại ạ.',
        spoken_reply_vi: `Dạ con đã đặt lịch "${title}" vào ngày ${dateVi} lúc ${parsedTime} rồi ạ!`,
      },
    };
  }

  return null;
}
