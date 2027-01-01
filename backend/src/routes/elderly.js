import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb, saveDb, generateId, sanitizeUser } from '../db/store.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { broadcastToFamily } from '../services/events.js';

const router = Router();

// List elderly accounts managed by the logged-in caregiver
router.get('/', requireAuth, requireRole('caregiver'), (req, res) => {
  const db = getDb();
  const list = db.users
    .filter((u) => u.role === 'elderly' && u.caregiverId === req.user.id)
    .map((u) => {
      const openAlerts = db.alerts.filter((a) => a.elderlyId === u.id && a.status === 'open').length;
      return { ...sanitizeUser(u), openAlerts };
    });
  res.json({ accounts: list });
});

// Create a new elderly account (Caregiver Admin only)
router.post('/', requireAuth, requireRole('caregiver'), (req, res) => {
  const {
    fullName,
    nickname,
    phone,
    pin,
    birthYear,
    gender,
    address,
    conditions,
    allergies,
    bloodType,
    emergencyContact,
    cameraSensorEnabled,
  } = req.body || {};

  const cleanName = String(fullName || '').trim();
  const cleanPhone = String(phone || '').replace(/\s+/g, '');
  const cleanPin = String(pin || '').trim();

  if (!cleanName || !cleanPhone || !cleanPin) {
    return res.status(400).json({ error: 'Vui lòng nhập họ tên, số điện thoại và mã PIN cho người cao tuổi.' });
  }
  if (!/^\d{4,6}$/.test(cleanPin)) {
    return res.status(400).json({ error: 'Mã PIN cần gồm 4 đến 6 chữ số để người cao tuổi dễ nhớ.' });
  }

  const db = getDb();
  const duplicate = db.users.some(
    (u) => u.role === 'elderly' && u.phone.replace(/\s+/g, '') === cleanPhone
  );
  if (duplicate) {
    return res.status(409).json({ error: 'Số điện thoại này đã được cấp cho một tài khoản khác.' });
  }

  const newElderly = {
    id: generateId('el'),
    role: 'elderly',
    caregiverId: req.user.id,
    fullName: cleanName,
    nickname: nickname?.trim() || 'Bác',
    phone: cleanPhone,
    pinHash: bcrypt.hashSync(cleanPin, 10),
    birthYear: Number(birthYear) || 1955,
    gender: gender || 'Nam',
    address: address?.trim() || '',
    conditions: Array.isArray(conditions)
      ? conditions.filter(Boolean)
      : String(conditions || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    allergies: Array.isArray(allergies)
      ? allergies.filter(Boolean)
      : String(allergies || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    bloodType: bloodType || 'Chưa rõ',
    emergencyContact: {
      name: emergencyContact?.name || req.user.fullName,
      phone: emergencyContact?.phone || req.user.phone || '',
      secondaryName: emergencyContact?.secondaryName || 'Cấp cứu 115',
      secondaryPhone: emergencyContact?.secondaryPhone || '115',
    },
    safetyStatus: 'stable',
    safetyMessage: 'Tài khoản mới khởi tạo',
    lastCheckInAt: null,
    cameraSensorEnabled: Boolean(cameraSensorEnabled),
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  db.users.push(newElderly);
  saveDb();
  broadcastToFamily(req.user.id, 'accounts:updated', { elderlyId: newElderly.id });

  res.status(201).json({ account: sanitizeUser(newElderly) });
});

// Update elderly profile
router.put('/:id', requireAuth, requireRole('caregiver'), (req, res) => {
  const db = getDb();
  const elderly = db.users.find(
    (u) => u.id === req.params.id && u.role === 'elderly' && u.caregiverId === req.user.id
  );
  if (!elderly) {
    return res.status(404).json({ error: 'Không tìm thấy tài khoản người cao tuổi.' });
  }

  const {
    fullName,
    nickname,
    phone,
    birthYear,
    gender,
    address,
    conditions,
    allergies,
    bloodType,
    emergencyContact,
    cameraSensorEnabled,
    isActive,
  } = req.body || {};

  if (phone) {
    const cleanPhone = String(phone).replace(/\s+/g, '');
    const dup = db.users.some(
      (u) => u.role === 'elderly' && u.id !== elderly.id && u.phone.replace(/\s+/g, '') === cleanPhone
    );
    if (dup) {
      return res.status(409).json({ error: 'Số điện thoại đã được sử dụng.' });
    }
    elderly.phone = cleanPhone;
  }

  if (fullName !== undefined) elderly.fullName = String(fullName).trim();
  if (nickname !== undefined) elderly.nickname = String(nickname).trim();
  if (birthYear !== undefined) elderly.birthYear = Number(birthYear);
  if (gender !== undefined) elderly.gender = gender;
  if (address !== undefined) elderly.address = String(address).trim();
  if (bloodType !== undefined) elderly.bloodType = bloodType;
  if (conditions !== undefined) {
    elderly.conditions = Array.isArray(conditions)
      ? conditions.filter(Boolean)
      : String(conditions)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
  }
  if (allergies !== undefined) {
    elderly.allergies = Array.isArray(allergies)
      ? allergies.filter(Boolean)
      : String(allergies)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
  }
  if (emergencyContact !== undefined) {
    elderly.emergencyContact = { ...elderly.emergencyContact, ...emergencyContact };
  }
  if (cameraSensorEnabled !== undefined) elderly.cameraSensorEnabled = Boolean(cameraSensorEnabled);
  if (isActive !== undefined) elderly.isActive = Boolean(isActive);

  saveDb();
  broadcastToFamily(req.user.id, 'accounts:updated', { elderlyId: elderly.id });
  res.json({ account: sanitizeUser(elderly) });
});

// Reset elderly PIN
router.post('/:id/reset-pin', requireAuth, requireRole('caregiver'), (req, res) => {
  const { newPin } = req.body || {};
  const cleanPin = String(newPin || '').trim();
  if (!/^\d{4,6}$/.test(cleanPin)) {
    return res.status(400).json({ error: 'Mã PIN mới cần gồm 4 đến 6 chữ số.' });
  }

  const db = getDb();
  const elderly = db.users.find(
    (u) => u.id === req.params.id && u.role === 'elderly' && u.caregiverId === req.user.id
  );
  if (!elderly) {
    return res.status(404).json({ error: 'Không tìm thấy tài khoản người cao tuổi.' });
  }

  elderly.pinHash = bcrypt.hashSync(cleanPin, 10);
  saveDb();
  res.json({ ok: true, message: 'Đã đặt lại mã PIN thành công.' });
});

// Delete elderly account
router.delete('/:id', requireAuth, requireRole('caregiver'), (req, res) => {
  const db = getDb();
  const idx = db.users.findIndex(
    (u) => u.id === req.params.id && u.role === 'elderly' && u.caregiverId === req.user.id
  );
  if (idx === -1) {
    return res.status(404).json({ error: 'Không tìm thấy tài khoản người cao tuổi.' });
  }
  const removed = db.users.splice(idx, 1)[0];
  saveDb();
  broadcastToFamily(req.user.id, 'accounts:updated', { removedId: removed.id });
  res.json({ ok: true });
});

export default router;
