import { getDb } from '../db/store.js';

export function getSheetsConfig() {
  return {
    url: (process.env.GOOGLE_SHEETS_WEBAPP_URL || '').trim(),
    token: (process.env.GOOGLE_SHEETS_API_TOKEN || '').trim(),
  };
}

/**
 * Collects records across An Lão AI collections with stable, deterministic IDs
 * so repeated syncs are safely deduplicated by Google Apps Script.
 */
export function buildSyncPayload(elderlyIdFilter = null) {
  const db = getDb();
  const usersById = Object.fromEntries(db.users.map((u) => [u.id, u]));
  const matches = (eid) => !elderlyIdFilter || eid === elderlyIdFilter;
  const records = [];

  for (const a of db.alerts || []) {
    if (!matches(a.elderlyId)) continue;
    records.push({
      id: a.id,
      createdAt: a.createdAt,
      elderlyId: a.elderlyId,
      elderlyName: usersById[a.elderlyId]?.fullName || '',
      type: a.source === 'sos' || a.source === 'wearable_sos' ? 'sos' : 'alert',
      domain: a.domain || 'Chăm sóc tại nhà',
      riskLevel: a.riskLevel || 'low',
      title: a.title || '',
      detail: a.description || '',
      status: a.status || 'open',
      source: a.source || 'alerts',
    });
  }

  for (const v of db.vitals || []) {
    if (!matches(v.elderlyId)) continue;
    records.push({
      id: v.id,
      createdAt: v.recordedAt,
      elderlyId: v.elderlyId,
      elderlyName: usersById[v.elderlyId]?.fullName || '',
      type: 'vital',
      domain: 'Dự phòng và bệnh mạn',
      riskLevel: v.status === 'critical' ? 'high' : v.status === 'elevated' ? 'medium' : 'low',
      title: `Đo chỉ số: ${v.systolic}/${v.diastolic} mmHg`,
      detail: `${v.systolic}/${v.diastolic} mmHg${v.heartRate ? ` | Nhịp tim ${v.heartRate}` : ''}${v.bloodSugar ? ` | Đường huyết ${v.bloodSugar} mmol/L` : ''}${v.note ? ` | ${v.note}` : ''}`,
      status: v.status || 'normal',
      source: v.recordedBy || 'vital',
    });
  }

  for (const j of db.journalEntries || []) {
    if (!matches(j.elderlyId)) continue;
    records.push({
      id: j.id,
      createdAt: j.createdAt,
      elderlyId: j.elderlyId,
      elderlyName: usersById[j.elderlyId]?.fullName || '',
      type: 'journal',
      domain: 'Dự phòng và bệnh mạn',
      riskLevel: (j.bp?.systolic >= 160) ? 'high' : 'low',
      title: j.source === 'ai_chat_extracted' ? 'Ghi chú sức khỏe (AI trích xuất)' : 'Nhật ký sức khỏe',
      detail: `${(j.symptoms || []).join(', ')}${j.bp ? ` | ${j.bp.systolic}/${j.bp.diastolic} mmHg` : ''}${j.note ? ` | ${j.note}` : ''}`,
      status: j.reviewed ? 'reviewed' : 'open',
      source: j.source || 'journal',
    });
  }

  for (const fn of db.familyNotes || []) {
    if (!matches(fn.elderlyId)) continue;
    records.push({
      id: fn.id,
      createdAt: fn.createdAt,
      elderlyId: fn.elderlyId,
      elderlyName: usersById[fn.elderlyId]?.fullName || '',
      type: 'family_note',
      domain: 'Tinh thần - xã hội',
      riskLevel: 'low',
      title: `Lời dặn từ ${fn.authorName || 'Người thân'}`,
      detail: fn.content || '',
      status: 'active',
      source: fn.category || 'family_note',
    });
  }

  return records;
}

export async function pushRecordsToGoogleSheets(records) {
  const { url, token } = getSheetsConfig();
  if (!url) {
    return {
      ok: false,
      configured: false,
      error: 'Chưa cấu hình GOOGLE_SHEETS_WEBAPP_URL trong backend/.env',
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify({
      token: token || undefined,
      records,
    }),
  });

  const data = await res.json().catch(() => ({}));
  return {
    configured: true,
    httpStatus: res.status,
    ...data,
  };
}

export async function fetchFromGoogleSheets(action = 'health', extraParams = {}) {
  const { url, token } = getSheetsConfig();
  if (!url) {
    return { ok: false, configured: false, error: 'Chưa cấu hình GOOGLE_SHEETS_WEBAPP_URL trong backend/.env' };
  }

  const qs = new URLSearchParams({ action, ...extraParams });
  if (token) qs.set('token', token);
  const fullUrl = `${url}${url.includes('?') ? '&' : '?'}${qs.toString()}`;

  const res = await fetch(fullUrl, { redirect: 'follow' });
  const data = await res.json().catch(() => ({}));
  return {
    configured: true,
    httpStatus: res.status,
    ...data,
  };
}
