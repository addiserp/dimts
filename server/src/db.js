import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(path.join(config.dataDir, 'recordings'), { recursive: true });
export const db = new DatabaseSync(path.join(config.dataDir, 'dimts.db'));
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`);

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT NOT NULL, username TEXT UNIQUE NOT NULL,
  pin_hash TEXT NOT NULL, token TEXT UNIQUE, language TEXT, dialect TEXT, region TEXT, age_range TEXT, gender TEXT,
  consent_version TEXT, consent_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY, a_user TEXT NOT NULL REFERENCES users(id), b_user TEXT NOT NULL REFERENCES users(id),
  language TEXT NOT NULL, mode TEXT NOT NULL, created_at TEXT NOT NULL, started_at TEXT, ended_at TEXT,
  duration_sec REAL DEFAULT 0, status TEXT NOT NULL, end_reason TEXT, qc_json TEXT, license_id TEXT
);
-- append-only: one row per speaker decision; never updated
CREATE TABLE IF NOT EXISTS consent_records (
  id TEXT PRIMARY KEY, call_id TEXT NOT NULL REFERENCES calls(id), user_id TEXT NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL, at TEXT NOT NULL, form_version TEXT, screen_version TEXT, device TEXT
);
CREATE TABLE IF NOT EXISTS recordings (
  id TEXT PRIMARY KEY, call_id TEXT NOT NULL REFERENCES calls(id), user_id TEXT NOT NULL REFERENCES users(id),
  path TEXT NOT NULL, mime TEXT, bytes INTEGER, client_duration_sec REAL, wav_path TEXT, qc_json TEXT, uploaded_at TEXT NOT NULL,
  UNIQUE(call_id, user_id)
);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id), amount REAL NOT NULL,
  kind TEXT NOT NULL, ref TEXT, note TEXT, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS withdrawals (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), amount REAL NOT NULL, phone TEXT NOT NULL,
  status TEXT NOT NULL, provider TEXT NOT NULL, provider_ref TEXT, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS licenses (
  id TEXT PRIMARY KEY, buyer TEXT NOT NULL, language TEXT NOT NULL, exclusive INTEGER NOT NULL DEFAULT 0,
  rate_per_hour REAL NOT NULL, call_count INTEGER NOT NULL, hours REAL NOT NULL, speakers_paid REAL NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS call_diag (
  id INTEGER PRIMARY KEY AUTOINCREMENT, call_id TEXT NOT NULL, user_id TEXT NOT NULL, stage TEXT, json TEXT NOT NULL, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
`);

// migrations for databases created by earlier test builds
function addCols(table, cols) {
  const have = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name));
  for (const [name, type] of cols) if (!have.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
}
addCols('users', [['about', "TEXT DEFAULT ''"], ['personality', "TEXT DEFAULT ''"], ['style', "TEXT DEFAULT ''"], ['topics', "TEXT DEFAULT '[]'"], ['consent_language', "TEXT DEFAULT 'English'"]]);
addCols('consent_records', [['consent_language', 'TEXT']]);
addCols('calls', [['topics_json', 'TEXT']]);

export const now = () => new Date().toISOString();
export function nextId(prefix) {
  const r = db.prepare(`INSERT INTO counters(name,value) VALUES(?,1) ON CONFLICT(name) DO UPDATE SET value=value+1 RETURNING value`).get(prefix);
  return `${prefix}-${String(r.value).padStart(6, '0')}`;
}
export const one = (sql, ...a) => db.prepare(sql).get(...a);
export const all = (sql, ...a) => db.prepare(sql).all(...a);
export const run = (sql, ...a) => db.prepare(sql).run(...a);
export function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
export function balance(userId) {
  const r = one(`SELECT COALESCE(SUM(amount),0) AS b FROM ledger WHERE user_id=?`, userId);
  return Math.round(r.b * 100) / 100;
}
