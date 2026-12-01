// Database layer: opens the local SQLite file and creates tables if missing.
// Uses the SQLite engine built into Node.js (node:sqlite): nothing extra to install or compile.
const origEmit = process.emitWarning;                       // hide Node's "experimental" notice for node:sqlite
process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : origEmit.call(process, w, ...a));
const { DatabaseSync } = require('node:sqlite');
process.emitWarning = origEmit;
const path = require('path');
const fs = require('fs');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  decision_date TEXT NOT NULL,
  selected_option TEXT NOT NULL,
  reasons TEXT NOT NULL,
  expected_outcome TEXT NOT NULL,
  alternatives TEXT NOT NULL DEFAULT '',
  evidence TEXT NOT NULL DEFAULT '',
  assumptions TEXT NOT NULL DEFAULT '',
  confidence INTEGER CHECK (confidence BETWEEN 1 AND 5),
  risk INTEGER CHECK (risk BETWEEN 1 AND 5),
  mood TEXT,
  premortem TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  review_date TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_decisions_user ON decisions(user_id, decision_date);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  decision_id INTEGER NOT NULL REFERENCES decisions(id) ON DELETE CASCADE,
  review_date TEXT NOT NULL,
  actual_outcome TEXT NOT NULL,
  match TEXT NOT NULL CHECK (match IN ('matched','partial','not_matched')),
  lessons TEXT NOT NULL,
  assumptions_correct TEXT CHECK (assumptions_correct IN ('yes','partly','no')),
  factors TEXT NOT NULL DEFAULT '',
  observations TEXT NOT NULL DEFAULT '',
  recalled_reasoning TEXT NOT NULL DEFAULT '',
  process_rating INTEGER CHECK (process_rating BETWEEN 1 AND 5),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reviews_decision ON reviews(decision_id);
CREATE TABLE IF NOT EXISTS reflections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  decision_id INTEGER NOT NULL REFERENCES decisions(id) ON DELETE CASCADE,
  review_id INTEGER REFERENCES reviews(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('decision','review')),
  prompt_key TEXT NOT NULL,
  answer TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reflections_decision ON reflections(decision_id);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  // additive migrations: new optional columns for the redesigned decision + review flow
  const addCol = (table, col, def) => { if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`); };
  addCol('decisions', 'confidence_pct', 'INTEGER CHECK (confidence_pct BETWEEN 0 AND 100)');
  addCol('decisions', 'rejected_reasons', "TEXT NOT NULL DEFAULT ''");
  addCol('decisions', 'timeframe', "TEXT NOT NULL DEFAULT ''");
  addCol('reviews', 'wrong_assumptions', "TEXT NOT NULL DEFAULT ''");
  addCol('reviews', 'biases', "TEXT NOT NULL DEFAULT ''");
  addCol('users', 'role', "TEXT NOT NULL DEFAULT 'user'");
  addCol('users', 'disabled', 'INTEGER NOT NULL DEFAULT 0');
  addCol('users', 'last_seen', 'TEXT');
  // Small helper: run several statements as one all-or-nothing transaction.
  db.transaction = (fn) => (...args) => {
    db.exec('BEGIN');
    try { const r = fn(...args); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  return db;
}
module.exports = { openDb };
