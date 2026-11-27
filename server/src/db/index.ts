import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from '../config.js';
import { hashPassword } from './crypto.js';
import type { SafeUser, UserRow } from '../types.js';

const dbPath = path.join(config.dataDir, 'syncwatch.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    can_access_local_media INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS openlist_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    label TEXT NOT NULL,
    base_url TEXT NOT NULL,
    auth_type TEXT NOT NULL DEFAULT 'password' CHECK (auth_type IN ('password', 'token')),
    username TEXT,
    secret_encrypted TEXT NOT NULL,
    root_path TEXT NOT NULL DEFAULT '/',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    host_id INTEGER NOT NULL,
    password_hash TEXT,
    control_mode TEXT NOT NULL DEFAULT 'all' CHECK (control_mode IN ('all', 'host_only')),
    current_item_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (host_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS room_member_permissions (
    room_id TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    is_muted INTEGER NOT NULL DEFAULT 0,
    is_banned INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (room_id, user_id),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS playlist_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('openlist', 'local', 'web')),
    title TEXT NOT NULL,
    source_ref TEXT NOT NULL,
    openlist_account_id INTEGER,
    added_by_user_id INTEGER NOT NULL,
    meta_json TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (openlist_account_id) REFERENCES openlist_accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (added_by_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_playlist_room_order ON playlist_items(room_id, sort_order, id);
  CREATE INDEX IF NOT EXISTS idx_openlist_user ON openlist_accounts(user_id);
  CREATE INDEX IF NOT EXISTS idx_rooms_host ON rooms(host_id);
`);

function initDefaults() {
  const insertSetting = db.prepare('INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)');
  insertSetting.run('allow_registration', config.allowRegistrationDefault ? 'true' : 'false');
  insertSetting.run('default_local_media_access', config.defaultLocalMediaAccessDefault ? 'true' : 'false');
  insertSetting.run('require_captcha', 'true');

  const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  if (userCount === 0 && config.adminUsername && config.adminPassword) {
    db.prepare(
      `INSERT INTO users (username, display_name, password_hash, role, can_access_local_media, is_active)
       VALUES (?, ?, ?, 'admin', 1, 1)`
    ).run(config.adminUsername, config.adminUsername, hashPassword(config.adminPassword));
  }
}

initDefaults();

export function toSafeUser(row: UserRow): SafeUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    canAccessLocalMedia: row.can_access_local_media === 1 || row.role === 'admin',
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO system_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

export function closeDb(): void {
  try {
    db.close();
  } catch {
    // ignore if already closed
  }
}
