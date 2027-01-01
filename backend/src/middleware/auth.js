import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { getDb } from '../db/store.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      fullName: user.fullName,
    },
    config.jwtSecret,
    { expiresIn: '7d' }
  );
}

export function requireAuth(req, res, next) {
  let token = null;
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  } else if (req.query && req.query.token) {
    token = String(req.query.token);
  }

  if (!token) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const db = getDb();
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Tài khoản không tồn tại hoặc đã bị tạm khóa.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }
    next();
  };
}

/**
 * Resolves the target elderlyId for the request and verifies authorization:
 * - Elderly users can ONLY access their own ID.
 * - Caregivers can access any elderly profile they manage (caregiverId === req.user.id).
 * - Medical staff can access elderly profiles linked via assignedCaregiverId === u.caregiverId.
 */
export function resolveElderlyAccess(req, res, explicitElderlyId) {
  const db = getDb();
  if (req.user.role === 'elderly') {
    if (explicitElderlyId && explicitElderlyId !== req.user.id) {
      res.status(403).json({ error: 'Không thể truy cập dữ liệu của người dùng khác.' });
      return null;
    }
    return req.user;
  }

  const targetId =
    explicitElderlyId ||
    req.query.elderlyId ||
    req.body?.elderlyId ||
    req.params?.elderlyId;

  const ownerCaregiverId =
    req.user.role === 'medical_staff' ? req.user.assignedCaregiverId : req.user.id;

  const managed = db.users.filter(
    (u) => u.role === 'elderly' && (ownerCaregiverId ? u.caregiverId === ownerCaregiverId : true)
  );

  if (managed.length === 0) {
    res.status(404).json({ error: 'Chưa có tài khoản người cao tuổi nào được liên kết.' });
    return null;
  }

  const elderly = targetId ? managed.find((u) => u.id === targetId) : managed[0];

  if (!elderly) {
    res.status(403).json({ error: 'Không tìm thấy hoặc không có quyền truy cập hồ sơ người cao tuổi này.' });
    return null;
  }
  return elderly;
}
