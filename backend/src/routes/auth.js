import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb, saveDb, generateId, sanitizeUser } from '../db/store.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { logAudit } from '../services/cryptoService.js';

const router = Router();

// Elderly login: phone + PIN (NO self-registration for elderly!)
router.post('/login-elderly', (req, res) => {
  const { phone, pin } = req.body || {};
  const cleanPhone = String(phone || '').replace(/\s+/g, '');
  const cleanPin = String(pin || '').trim();

  if (!cleanPhone || !cleanPin) {
    return res.status(400).json({ error: 'Bác vui lòng nhập số điện thoại và mã PIN nhé.' });
  }

  const db = getDb();
  const user = db.users.find(
    (u) => u.role === 'elderly' && u.phone.replace(/\s+/g, '') === cleanPhone
  );
  if (!user) {
    return res.status(401).json({
      error: 'Không tìm thấy số điện thoại này. Bác nhờ người thân tạo tài khoản giúp nhé!',
    });
  }
  if (!user.isActive) {
    return res.status(403).json({ error: 'Tài khoản đang tạm khóa. Vui lòng liên hệ người thân.' });
  }

  const match = bcrypt.compareSync(cleanPin, user.pinHash);
  if (!match) {
    return res.status(401).json({ error: 'Mã PIN chưa đúng. Bác thử nhập lại nhé!' });
  }

  const caregiver = db.users.find((u) => u.id === user.caregiverId);
  const token = signToken(user);
  logAudit({ actor: user, elderlyId: user.id, action: 'LOGIN', resource: 'auth', detail: 'Đăng nhập bằng SĐT + PIN' });

  res.json({
    token,
    user: {
      ...sanitizeUser(user),
      caregiverName: caregiver?.fullName || 'Người thân',
      caregiverPhone: caregiver?.phone || '',
    },
  });
});

// Caregiver/Admin OR Medical Staff login: email + password
router.post('/login-caregiver', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu.' });
  }

  const db = getDb();
  const user = db.users.find(
    (u) => (u.role === 'caregiver' || u.role === 'medical_staff') && u.email?.toLowerCase() === cleanEmail
  );
  if (!user || !bcrypt.compareSync(String(password), user.passwordHash)) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
  }

  const token = signToken(user);
  const ownerCgId = user.role === 'medical_staff' ? user.assignedCaregiverId : user.id;
  const managedElderly = db.users
    .filter((u) => u.role === 'elderly' && u.caregiverId === ownerCgId)
    .map(sanitizeUser);

  logAudit({
    actor: user,
    elderlyId: managedElderly[0]?.id || null,
    action: 'LOGIN',
    resource: 'auth',
    detail: `Đăng nhập vai trò ${user.role}`,
  });

  res.json({
    token,
    user: sanitizeUser(user),
    managedElderly,
  });
});

// Caregiver/Admin registration (ONLY caregivers can self-register)
router.post('/register-caregiver', (req, res) => {
  const { fullName, email, phone, password, relationshipLabel } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(fullName || '').trim();
  const cleanPhone = String(phone || '').replace(/\s+/g, '');

  if (!cleanName || !cleanEmail || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ họ tên, email và mật khẩu.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Mật khẩu cần ít nhất 6 ký tự.' });
  }

  const db = getDb();
  const exists = db.users.some((u) => u.email?.toLowerCase() === cleanEmail);
  if (exists) {
    return res.status(409).json({ error: 'Email này đã được đăng ký trước đó.' });
  }

  const newCaregiver = {
    id: generateId('cg'),
    role: 'caregiver',
    fullName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    passwordHash: bcrypt.hashSync(String(password), 10),
    relationshipLabel: relationshipLabel || 'Người thân / Quản trị gia đình',
    hospitalAffiliation: 'Tài khoản gia đình mới',
    createdAt: new Date().toISOString(),
    isActive: true,
  };

  db.users.push(newCaregiver);
  saveDb();

  const token = signToken(newCaregiver);
  res.status(201).json({
    token,
    user: sanitizeUser(newCaregiver),
    managedElderly: [],
  });
});

// Current session info
router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  if (req.user.role === 'caregiver' || req.user.role === 'medical_staff') {
    const ownerCgId = req.user.role === 'medical_staff' ? req.user.assignedCaregiverId : req.user.id;
    const managedElderly = db.users
      .filter((u) => u.role === 'elderly' && u.caregiverId === ownerCgId)
      .map(sanitizeUser);
    return res.json({
      user: sanitizeUser(req.user),
      managedElderly,
    });
  }
  const caregiver = db.users.find((u) => u.id === req.user.caregiverId);
  return res.json({
    user: {
      ...sanitizeUser(req.user),
      caregiverName: caregiver?.fullName || 'Người thân',
      caregiverPhone: caregiver?.phone || '',
    },
  });
});

export default router;
