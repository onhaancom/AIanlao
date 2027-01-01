import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config.js';
import { createSeedData } from './seed.js';

let db = null;

export function generateId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadDb() {
  if (db) return db;
  const dir = path.dirname(config.dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(config.dbPath)) {
    db = createSeedData();
    saveDb();
    return db;
  }
  try {
    const raw = fs.readFileSync(config.dbPath, 'utf-8');
    db = JSON.parse(raw);
    ensureMigrations(db);
  } catch (err) {
    console.warn('[DB] Failed to read db.json, recreating seed:', err.message);
    db = createSeedData();
    saveDb();
  }
  return db;
}

function ensureMigrations(database) {
  let dirty = false;
  if (!Array.isArray(database.auditLogs)) {
    database.auditLogs = [];
    dirty = true;
  }
  if (!Array.isArray(database.feedbackLogs)) {
    database.feedbackLogs = [];
    dirty = true;
  }
  if (!Array.isArray(database.doctorNotes)) {
    database.doctorNotes = [];
    dirty = true;
  }
  // Ensure seeded medical_staff account exists if upgrading from older db.json
  const hasDoctor = database.users?.some((u) => u.role === 'medical_staff');
  if (!hasDoctor && Array.isArray(database.users)) {
    const seed = createSeedData();
    const docUser = seed.users.find((u) => u.role === 'medical_staff');
    const cg = database.users.find((u) => u.role === 'caregiver');
    if (docUser) {
      if (cg) docUser.assignedCaregiverId = cg.id;
      database.users.push(docUser);
      dirty = true;
    }
  }
  if (dirty) {
    saveDb();
  }
}

export function getDb() {
  if (!db) return loadDb();
  return db;
}

export function saveDb() {
  if (!db) return;
  const dir = path.dirname(config.dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${config.dbPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, config.dbPath);
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, pinHash, ...rest } = user;
  return rest;
}
