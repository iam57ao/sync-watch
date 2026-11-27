import { db } from '../db/index.js';
import type { OpenListAccountRow } from '../types.js';

export const openlistRepo = {
  listByUser(userId: number): OpenListAccountRow[] {
    return db
      .prepare('SELECT * FROM openlist_accounts WHERE user_id = ? ORDER BY id ASC')
      .all(userId) as OpenListAccountRow[];
  },

  findById(id: number): OpenListAccountRow | undefined {
    return db.prepare('SELECT * FROM openlist_accounts WHERE id = ?').get(id) as OpenListAccountRow | undefined;
  },

  findByIdForUser(id: number, userId: number): OpenListAccountRow | undefined {
    return db
      .prepare('SELECT * FROM openlist_accounts WHERE id = ? AND user_id = ?')
      .get(id, userId) as OpenListAccountRow | undefined;
  },

  create(input: {
    userId: number;
    label: string;
    baseUrl: string;
    authType: 'password' | 'token';
    username: string | null;
    secretEncrypted: string;
    rootPath: string;
  }): OpenListAccountRow {
    const info = db
      .prepare(
        `INSERT INTO openlist_accounts (user_id, label, base_url, auth_type, username, secret_encrypted, root_path)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.userId,
        input.label,
        input.baseUrl,
        input.authType,
        input.username,
        input.secretEncrypted,
        input.rootPath
      );
    return this.findById(Number(info.lastInsertRowid))!;
  },

  updateForUser(
    id: number,
    userId: number,
    fields: {
      label: string;
      baseUrl: string;
      authType: 'password' | 'token';
      username: string | null;
      secretEncrypted: string;
      rootPath: string;
    }
  ): OpenListAccountRow {
    db.prepare(
      `UPDATE openlist_accounts
       SET label = ?, base_url = ?, auth_type = ?, username = ?, secret_encrypted = ?, root_path = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      fields.label,
      fields.baseUrl,
      fields.authType,
      fields.username,
      fields.secretEncrypted,
      fields.rootPath,
      id,
      userId
    );
    return this.findById(id)!;
  },

  deleteForUser(id: number, userId: number): boolean {
    return db.prepare('DELETE FROM openlist_accounts WHERE id = ? AND user_id = ?').run(id, userId).changes > 0;
  },
};
