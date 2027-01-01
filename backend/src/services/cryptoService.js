import crypto from 'crypto';
import { config } from '../config.js';
import { getDb, saveDb, generateId } from '../db/store.js';

// Derive a 32-byte key from ENCRYPTION_KEY env var (in production, use KMS/Vault — never hardcode secrets)
const RAW_KEY = process.env.ENCRYPTION_KEY || `${config.jwtSecret}::an-lao-ai-demo-aes-2026`;
const KEY = crypto.createHash('sha256').update(RAW_KEY).digest();
const PREFIX = 'enc:v1:';
const GENESIS_HASH = '0'.repeat(64);

function computeAuditHash(entry, prevHash) {
  const canonical = JSON.stringify({
    prevHash,
    id: entry.id,
    actorId: entry.actorId,
    elderlyId: entry.elderlyId,
    action: entry.action,
    resource: entry.resource,
    detail: entry.detail,
    createdAt: entry.createdAt,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function encryptField(plain) {
  if (plain === null || plain === undefined || plain === '') return plain;
  const text = typeof plain === 'string' ? plain : JSON.stringify(plain);
  if (text.startsWith(PREFIX)) return text;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptField(value) {
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return value;
  try {
    const rest = value.slice(PREFIX.length);
    const [ivB64, tagB64, dataB64] = rest.split(':');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      KEY,
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '[Không thể giải mã]';
  }
}

export function isEncryptedValue(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

export function logAudit({ actor, elderlyId, action, resource, detail = '' }) {
  try {
    const db = getDb();
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    const prevHash = db.auditLogs[0]?.entryHash || GENESIS_HASH;
    const entry = {
      id: generateId('aud'),
      actorId: actor?.id || 'system',
      actorName: actor?.fullName || 'Hệ thống',
      actorRole: actor?.role || 'system',
      elderlyId: elderlyId || null,
      action,
      resource,
      detail,
      createdAt: new Date().toISOString(),
      prevHash,
    };
    entry.entryHash = computeAuditHash(entry, prevHash);
    db.auditLogs.unshift(entry);
    if (db.auditLogs.length > 200) db.auditLogs = db.auditLogs.slice(0, 200);
    saveDb();
  } catch {
    // non-fatal
  }
}

/**
 * Verifies the SHA-256 hash chain across stored audit logs to detect tampering.
 */
export function verifyAuditChain() {
  const db = getDb();
  const logs = db.auditLogs || [];
  if (logs.length === 0) return { valid: true, checkedCount: 0, message: 'Chưa có bản ghi nhật ký.' };

  // Logs are stored newest-first, so walk oldest-first
  const ordered = [...logs].reverse();
  let expectedPrev = ordered[0].prevHash || GENESIS_HASH;
  for (let i = 0; i < ordered.length; i++) {
    const item = ordered[i];
    if (!item.entryHash) {
      // Legacy entry before hash-chain was enabled
      continue;
    }
    if (i > 0 && ordered[i - 1].entryHash && item.prevHash !== ordered[i - 1].entryHash) {
      return {
        valid: false,
        checkedCount: ordered.length,
        brokenAtId: item.id,
        message: `Phát hiện chuỗi băm bị đứt tại bản ghi ${item.id}.`,
      };
    }
    const recomputed = computeAuditHash(item, item.prevHash || expectedPrev);
    if (recomputed !== item.entryHash) {
      return {
        valid: false,
        checkedCount: ordered.length,
        brokenAtId: item.id,
        message: `Nội dung bản ghi ${item.id} không khớp mã băm toàn vẹn.`,
      };
    }
    expectedPrev = item.entryHash;
  }

  return {
    valid: true,
    checkedCount: ordered.length,
    latestHash: logs[0]?.entryHash?.slice(0, 16) || null,
    message: 'Chuỗi băm nhật ký (SHA-256 Hash Chain) nguyên vẹn — không phát hiện sửa xóa.',
  };
}

export function getDefaultConsent() {
  return {
    shareCameraSensor: true,
    shareMoodLogs: true,
    shareChatWithCaregiver: true,
    shareChatWithDoctor: false,
    shareMedicalWithDoctor: true,
    shareEmergencyLocation: true,
    updatedAt: new Date().toISOString(),
    history: [
      {
        at: new Date().toISOString(),
        actor: 'Hệ thống khởi tạo (mặc định an toàn)',
        summary: 'Đã bật chia sẻ y tế & vị trí khẩn cấp; tắt chia sẻ hội thoại riêng tư với bác sĩ.',
      },
    ],
  };
}

export function getDefaultThresholds() {
  return {
    bpHighSys: 140,
    bpHighDia: 90,
    bpCritSys: 160,
    bpCritDia: 100,
    inactivityHours: 4,
    fallSensitivity: 0.75, // 0.5 (low sensitivity / fewer false positives) -> 0.95 (high sensitivity / fewer misses)
    missedMedMinutes: 60,
  };
}
