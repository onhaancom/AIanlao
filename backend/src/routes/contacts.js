import { Router } from 'express';
import { getDb, saveDb, generateId } from '../db/store.js';
import { requireAuth, resolveElderlyAccess } from '../middleware/auth.js';

const router = Router();

function getDefaultContacts(elderly) {
  const ec = elderly?.emergencyContact || {};
  return [
    {
      id: `cnt_primary_${elderly.id}`,
      elderlyId: elderly.id,
      name: ec.name || 'Anh Minh (Con trai)',
      relation: 'Người thân chính',
      phone: ec.phone || '0912345678',
      isEmergency: true,
      priority: 1,
    },
    {
      id: `cnt_secondary_${elderly.id}`,
      elderlyId: elderly.id,
      name: ec.secondaryName || 'Trạm Y tế P. Tân Lợi',
      relation: 'Y tế cơ sở',
      phone: ec.secondaryPhone || '02623855115',
      isEmergency: true,
      priority: 2,
    },
    {
      id: `cnt_doctor_${elderly.id}`,
      elderlyId: elderly.id,
      name: 'BS. Lê Thị Lan',
      relation: 'Bác sĩ gia đình',
      phone: '0987001122',
      isEmergency: false,
      priority: 3,
    },
    {
      id: `cnt_115_${elderly.id}`,
      elderlyId: elderly.id,
      name: 'Cấp cứu 115',
      relation: 'Khẩn cấp toàn quốc',
      phone: '115',
      isEmergency: true,
      priority: 0,
    },
    {
      id: `cnt_bhxh_${elderly.id}`,
      elderlyId: elderly.id,
      name: 'Tổng đài BHXH Việt Nam',
      relation: 'Hỗ trợ BHYT / Lương hưu',
      phone: '19009068',
      isEmergency: false,
      priority: 4,
    },
  ];
}

router.get('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const db = getDb();
  if (!Array.isArray(db.contacts)) db.contacts = [];
  let list = db.contacts.filter((c) => c.elderlyId === elderly.id);
  if (list.length === 0) {
    list = getDefaultContacts(elderly);
    db.contacts.push(...list);
    saveDb();
  }
  list.sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9));
  res.json({ contacts: list });
});

router.post('/', requireAuth, (req, res) => {
  const elderly = resolveElderlyAccess(req, res);
  if (!elderly) return;

  const { name, relation = 'Người thân', phone, isEmergency = false } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanPhone = String(phone || '').replace(/[^\d+]/g, '');

  if (!cleanName || !cleanPhone) {
    return res.status(400).json({ error: 'Vui lòng nhập tên và số điện thoại.' });
  }

  const db = getDb();
  if (!Array.isArray(db.contacts)) db.contacts = [];
  const contact = {
    id: generateId('cnt'),
    elderlyId: elderly.id,
    name: cleanName,
    relation: String(relation || 'Người thân').trim(),
    phone: cleanPhone,
    isEmergency: Boolean(isEmergency),
    priority: isEmergency ? 1 : 5,
    createdAt: new Date().toISOString(),
  };
  db.contacts.push(contact);
  saveDb();

  res.status(201).json({ contact });
});

router.delete('/:id', requireAuth, (req, res) => {
  const db = getDb();
  if (!Array.isArray(db.contacts)) db.contacts = [];
  const idx = db.contacts.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy liên hệ.' });

  const item = db.contacts[idx];
  const elderly = resolveElderlyAccess(req, res, item.elderlyId);
  if (!elderly) return;

  db.contacts.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
});

export default router;
