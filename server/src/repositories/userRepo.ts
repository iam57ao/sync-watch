import { db, toSafeUser } from '../db/index.js';
import type { SafeUser, UserRole, UserRow } from '../types.js';

export const userRepo = {
  count(): number {
    return (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  },

  countActiveAdmins(): number {
    return (
      db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin' AND is_active = 1").get() as { cnt: number }
    ).cnt;
  },

  findById(id: number): UserRow | undefined {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
  },

  findByUsername(username: string): UserRow | undefined {
    return db.prepare('SELECT * FROM users WHERE username = ?').get(username) as UserRow | undefined;
  },

  listAllSafe(): SafeUser[] {
    const rows = db.prepare('SELECT * FROM users ORDER BY id ASC').all() as UserRow[];
    return rows.map(toSafeUser);
  },

  create(input: {
    username: string;
    displayName: string;
    passwordHash: string;
    role: UserRole;
    canAccessLocalMedia: boolean;
  }): UserRow {
    const info = db
      .prepare(
        `INSERT INTO users (username, display_name, password_hash, role, can_access_local_media, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`
      )
      .run(input.username, input.displayName, input.passwordHash, input.role, input.canAccessLocalMedia ? 1 : 0);
    return this.findById(Number(info.lastInsertRowid))!;
  },

  updateProfile(id: number, fields: { displayName?: string; passwordHash?: string }): UserRow {
    if (fields.displayName !== undefined) {
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(fields.displayName, id);
    }
    if (fields.passwordHash !== undefined) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(fields.passwordHash, id);
    }
    return this.findById(id)!;
  },

  updateAdminFields(
    id: number,
    fields: { role: UserRole; isActive: boolean; canAccessLocalMedia: boolean; displayName: string }
  ): UserRow {
    db.prepare(
      'UPDATE users SET role = ?, is_active = ?, can_access_local_media = ?, display_name = ? WHERE id = ?'
    ).run(fields.role, fields.isActive ? 1 : 0, fields.canAccessLocalMedia ? 1 : 0, fields.displayName, id);
    return this.findById(id)!;
  },

  deleteById(id: number): boolean {
    return db.prepare('DELETE FROM users WHERE id = ?').run(id).changes > 0;
  },
};
