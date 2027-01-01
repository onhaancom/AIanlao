/**
 * An Lão AI — Google Apps Script Web App (doGet / doPost)
 * Kết nối Web App An Lão AI với Google Sheets gồm 2 sheet:
 *   1) "Chi tiết" : Lưu từng bản ghi sự kiện (SOS, cảnh báo, huyết áp, nhật ký, hội thoại, lời dặn)
 *   2) "Tổng hợp" : Tự động tổng hợp KPI theo từng người cao tuổi
 *
 * Bảo vệ:
 *   - LockService.getScriptLock() chống ghi đè đồng thời (race condition)
 *   - Chống trùng ID theo cột A ("ID bản ghi") của sheet "Chi tiết"
 *   - Tùy chọn xác thực API_TOKEN qua Script Properties
 */

var SHEET_DETAIL_NAME = 'Chi tiết';
var SHEET_SUMMARY_NAME = 'Tổng hợp';

var DETAIL_HEADERS = [
  'ID bản ghi',
  'Thời gian (ISO)',
  'Ngày',
  'Giờ',
  'Mã NCT',
  'Họ tên NCT',
  'Loại dữ liệu',
  'Nhóm chức năng',
  'Mức rủi ro',
  'Tiêu đề / Tóm tắt',
  'Chi tiết / Chỉ số',
  'Trạng thái',
  'Nguồn',
];

var SUMMARY_HEADERS = [
  'Mã NCT',
  'Họ tên NCT',
  'Tổng bản ghi',
  'SOS / Khẩn cấp',
  'Cảnh báo cao',
  'Lượt đo chỉ số',
  'Huyết áp TB (mmHg)',
  'Ghi chú sức khỏe',
  'Lời dặn gia đình',
  'Cập nhật gần nhất',
];

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getExpectedToken() {
  return PropertiesService.getScriptProperties().getProperty('API_TOKEN') || '';
}

function isAuthorized(e, bodyObj) {
  var expected = getExpectedToken();
  if (!expected) return true; // Nếu chưa đặt API_TOKEN trong Script Properties thì cho phép chạy demo
  var fromQuery = (e && e.parameter && e.parameter.token) ? String(e.parameter.token) : '';
  var fromBody = (bodyObj && bodyObj.token) ? String(bodyObj.token) : '';
  return fromQuery === expected || fromBody === expected;
}

function ensureSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var detailSheet = ss.getSheetByName(SHEET_DETAIL_NAME);
  if (!detailSheet) {
    detailSheet = ss.insertSheet(SHEET_DETAIL_NAME);
    detailSheet.appendRow(DETAIL_HEADERS);
    var dh = detailSheet.getRange(1, 1, 1, DETAIL_HEADERS.length);
    dh.setFontWeight('bold').setBackground('#2E7D73').setFontColor('#FFFFFF');
    detailSheet.setFrozenRows(1);
  }

  var summarySheet = ss.getSheetByName(SHEET_SUMMARY_NAME);
  if (!summarySheet) {
    summarySheet = ss.insertSheet(SHEET_SUMMARY_NAME);
    summarySheet.appendRow(SUMMARY_HEADERS);
    var sh = summarySheet.getRange(1, 1, 1, SUMMARY_HEADERS.length);
    sh.setFontWeight('bold').setBackground('#1C514A').setFontColor('#FFFFFF');
    summarySheet.setFrozenRows(1);
  }

  return { ss: ss, detailSheet: detailSheet, summarySheet: summarySheet };
}

function parseJsonBody(e) {
  if (!e || !e.postData || !e.postData.contents) return {};
  try {
    return JSON.parse(e.postData.contents);
  } catch (err) {
    return {};
  }
}

/**
 * Rebuild sheet "Tổng hợp" from all rows in sheet "Chi tiết".
 * Must be called while holding the script lock.
 */
function rebuildSummarySheet(detailSheet, summarySheet) {
  var lastRow = detailSheet.getLastRow();
  var groups = {};

  if (lastRow >= 2) {
    var rows = detailSheet.getRange(2, 1, lastRow - 1, DETAIL_HEADERS.length).getValues();
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var createdAt = String(r[1] || '');
      var elderlyId = String(r[4] || 'unknown');
      var elderlyName = String(r[5] || 'Chưa rõ');
      var type = String(r[6] || '');
      var risk = String(r[8] || '').toLowerCase();
      var detailText = String(r[10] || '');

      if (!groups[elderlyId]) {
        groups[elderlyId] = {
          elderlyId: elderlyId,
          elderlyName: elderlyName,
          total: 0,
          criticalCount: 0,
          highCount: 0,
          vitalsCount: 0,
          bpSysSum: 0,
          bpDiaSum: 0,
          bpCount: 0,
          journalCount: 0,
          familyNoteCount: 0,
          latestAt: '',
        };
      }

      var g = groups[elderlyId];
      g.total += 1;
      if (risk === 'critical' || type === 'sos') g.criticalCount += 1;
      if (risk === 'high') g.highCount += 1;
      if (type === 'vital') g.vitalsCount += 1;
      if (type === 'journal') g.journalCount += 1;
      if (type === 'family_note') g.familyNoteCount += 1;

      var bpMatch = detailText.match(/(\d{2,3})\s*\/\s*(\d{2,3})\s*mmHg/i);
      if (bpMatch) {
        g.bpSysSum += Number(bpMatch[1]);
        g.bpDiaSum += Number(bpMatch[2]);
        g.bpCount += 1;
      }

      if (createdAt && (!g.latestAt || createdAt > g.latestAt)) {
        g.latestAt = createdAt;
      }
    }
  }

  // Clear old summary rows and rewrite
  summarySheet.clearContents();
  summarySheet.appendRow(SUMMARY_HEADERS);
  summarySheet.getRange(1, 1, 1, SUMMARY_HEADERS.length)
    .setFontWeight('bold')
    .setBackground('#1C514A')
    .setFontColor('#FFFFFF');
  summarySheet.setFrozenRows(1);

  var keys = Object.keys(groups);
  if (keys.length === 0) return [];

  var outRows = keys.map(function (k) {
    var g = groups[k];
    var bpAvg = g.bpCount > 0
      ? Math.round(g.bpSysSum / g.bpCount) + '/' + Math.round(g.bpDiaSum / g.bpCount)
      : '—';
    return [
      g.elderlyId,
      g.elderlyName,
      g.total,
      g.criticalCount,
      g.highCount,
      g.vitalsCount,
      bpAvg,
      g.journalCount,
      g.familyNoteCount,
      g.latestAt,
    ];
  });

  summarySheet.getRange(2, 1, outRows.length, SUMMARY_HEADERS.length).setValues(outRows);
  return outRows;
}

/**
 * GET endpoint:
 *   ?action=health
 *   ?action=detail&elderlyId=xxx&limit=50
 *   ?action=summary
 */
function doGet(e) {
  try {
    if (!isAuthorized(e, null)) {
      return jsonResponse({ ok: false, error: 'Unauthorized: sai API_TOKEN' });
    }

    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'health';
    var sheets = ensureSheets();

    if (action === 'health') {
      return jsonResponse({
        ok: true,
        service: 'An Lão AI Google Sheets Web App',
        detailRows: Math.max(0, sheets.detailSheet.getLastRow() - 1),
        summaryRows: Math.max(0, sheets.summarySheet.getLastRow() - 1),
        time: new Date().toISOString(),
      });
    }

    if (action === 'summary') {
      var lastSumRow = sheets.summarySheet.getLastRow();
      var summaryData = [];
      if (lastSumRow >= 2) {
        var sRows = sheets.summarySheet.getRange(2, 1, lastSumRow - 1, SUMMARY_HEADERS.length).getValues();
        summaryData = sRows.map(function (r) {
          var obj = {};
          for (var i = 0; i < SUMMARY_HEADERS.length; i++) obj[SUMMARY_HEADERS[i]] = r[i];
          return obj;
        });
      }
      return jsonResponse({ ok: true, sheet: SHEET_SUMMARY_NAME, count: summaryData.length, data: summaryData });
    }

    if (action === 'detail') {
      var filterElderlyId = (e && e.parameter && e.parameter.elderlyId) ? String(e.parameter.elderlyId) : '';
      var limit = Math.min(200, Math.max(1, Number((e && e.parameter && e.parameter.limit) || 50)));
      var lastRow = sheets.detailSheet.getLastRow();
      var items = [];
      if (lastRow >= 2) {
        var rows = sheets.detailSheet.getRange(2, 1, lastRow - 1, DETAIL_HEADERS.length).getValues();
        for (var j = rows.length - 1; j >= 0 && items.length < limit; j--) {
          var row = rows[j];
          if (filterElderlyId && String(row[4]) !== filterElderlyId) continue;
          var rec = {};
          for (var c = 0; c < DETAIL_HEADERS.length; c++) rec[DETAIL_HEADERS[c]] = row[c];
          items.push(rec);
        }
      }
      return jsonResponse({ ok: true, sheet: SHEET_DETAIL_NAME, count: items.length, data: items });
    }

    return jsonResponse({ ok: false, error: 'Action không hợp lệ. Dùng: health | detail | summary' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

/**
 * POST endpoint:
 *   Body JSON:
 *     { token?: "...", records: [ { id, createdAt, elderlyId, elderlyName, type, domain, riskLevel, title, detail, status, source } ] }
 *     hoặc gửi 1 bản ghi trực tiếp { id, ... }
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  var hasLock = false;

  try {
    var body = parseJsonBody(e);
    if (!isAuthorized(e, body)) {
      return jsonResponse({ ok: false, error: 'Unauthorized: sai API_TOKEN' });
    }

    // Chờ tối đa 10 giây để tránh ghi đồng thời
    hasLock = lock.tryLock(10000);
    if (!hasLock) {
      return jsonResponse({ ok: false, error: 'Hệ thống đang bận ghi dữ liệu, vui lòng thử lại sau.' });
    }

    var sheets = ensureSheets();
    var detailSheet = sheets.detailSheet;
    var summarySheet = sheets.summarySheet;

    var incoming = Array.isArray(body.records)
      ? body.records
      : (body.record ? [body.record] : (body.id ? [body] : []));

    if (incoming.length === 0) {
      return jsonResponse({ ok: false, error: 'Không có bản ghi nào (thiếu trường id hoặc records).' });
    }

    // 1) Đọc toàn bộ ID hiện có ở cột A để CHỐNG TRÙNG ID
    var existingIds = {};
    var lastRow = detailSheet.getLastRow();
    if (lastRow >= 2) {
      var idValues = detailSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < idValues.length; i++) {
        var existingId = String(idValues[i][0] || '').trim();
        if (existingId) existingIds[existingId] = true;
      }
    }

    // 2) Lọc bản ghi mới (bỏ qua ID đã tồn tại hoặc trùng ngay trong batch)
    var toInsert = [];
    var skippedIds = [];
    var insertedIds = [];

    for (var k = 0; k < incoming.length; k++) {
      var rec = incoming[k] || {};
      var recId = String(rec.id || '').trim();
      if (!recId) {
        skippedIds.push('(missing_id)');
        continue;
      }
      if (existingIds[recId]) {
        skippedIds.push(recId);
        continue;
      }

      existingIds[recId] = true;
      insertedIds.push(recId);

      var iso = rec.createdAt ? String(rec.createdAt) : new Date().toISOString();
      var datePart = iso.slice(0, 10);
      var timePart = iso.length >= 16 ? iso.slice(11, 16) : '';

      toInsert.push([
        recId,
        iso,
        datePart,
        timePart,
        String(rec.elderlyId || ''),
        String(rec.elderlyName || ''),
        String(rec.type || 'event'),
        String(rec.domain || ''),
        String(rec.riskLevel || 'low'),
        String(rec.title || ''),
        String(rec.detail || ''),
        String(rec.status || 'active'),
        String(rec.source || 'an_lao_ai_webapp'),
      ]);
    }

    // 3) Ghi hàng loạt (batch append) để nhanh và an toàn
    if (toInsert.length > 0) {
      detailSheet.getRange(detailSheet.getLastRow() + 1, 1, toInsert.length, DETAIL_HEADERS.length).setValues(toInsert);
      rebuildSummarySheet(detailSheet, summarySheet);
    }

    SpreadsheetApp.flush();

    return jsonResponse({
      ok: true,
      inserted: insertedIds.length,
      skipped: skippedIds.length,
      insertedIds: insertedIds,
      skippedIds: skippedIds,
      totalDetailRows: Math.max(0, detailSheet.getLastRow() - 1),
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    if (hasLock) {
      lock.releaseLock();
    }
  }
}
