import { db } from '../db/index.js';
import type { RoomMemberPermissionRow, RoomRow } from '../types.js';

export type RoomSummaryRow = RoomRow & { host_name?: string; current_title?: string };

export const roomRepo = {
  findById(roomId: string): RoomRow | undefined {
    return db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  },

  listIdsByHost(hostId: number): string[] {
    const rows = db.prepare('SELECT id FROM rooms WHERE host_id = ?').all(hostId) as Array<{ id: string }>;
    return rows.map((r) => r.id);
  },

  listAllWithMeta(): RoomSummaryRow[] {
    return db
      .prepare(
        `SELECT r.*, u.display_name AS host_name, p.title AS current_title
         FROM rooms r
         LEFT JOIN users u ON u.id = r.host_id
         LEFT JOIN playlist_items p ON p.id = r.current_item_id
         ORDER BY r.created_at DESC`
      )
      .all() as RoomSummaryRow[];
  },

  create(input: {
    id: string;
    name: string;
    hostId: number;
    passwordHash: string | null;
    controlMode: 'all' | 'host_only';
  }): void {
    db.prepare(
      'INSERT INTO rooms (id, name, host_id, password_hash, control_mode) VALUES (?, ?, ?, ?, ?)'
    ).run(input.id, input.name, input.hostId, input.passwordHash, input.controlMode);
  },

  updateSettings(
    roomId: string,
    fields: { name: string; passwordHash: string | null; controlMode: 'all' | 'host_only' }
  ): void {
    db.prepare('UPDATE rooms SET name = ?, password_hash = ?, control_mode = ? WHERE id = ?').run(
      fields.name,
      fields.passwordHash,
      fields.controlMode,
      roomId
    );
  },

  updateCurrentItem(roomId: string, itemId: number | null): void {
    db.prepare('UPDATE rooms SET current_item_id = ? WHERE id = ?').run(itemId, roomId);
  },

  transferHost(roomId: string, newHostId: number): void {
    db.prepare('UPDATE rooms SET host_id = ? WHERE id = ?').run(newHostId, roomId);
  },

  deleteById(roomId: string): boolean {
    return db.prepare('DELETE FROM rooms WHERE id = ?').run(roomId).changes > 0;
  },

  getMemberPermission(roomId: string, userId: number): RoomMemberPermissionRow {
    const row = db
      .prepare('SELECT * FROM room_member_permissions WHERE room_id = ? AND user_id = ?')
      .get(roomId, userId) as RoomMemberPermissionRow | undefined;
    return row || { room_id: roomId, user_id: userId, is_muted: 0, is_banned: 0 };
  },

  listRoomPermissions(roomId: string): Array<{ user_id: number; is_muted: number; is_banned: number }> {
    return db
      .prepare('SELECT user_id, is_muted, is_banned FROM room_member_permissions WHERE room_id = ?')
      .all(roomId) as Array<{ user_id: number; is_muted: number; is_banned: number }>;
  },

  listBannedUsers(roomId: string): Array<{ id: number; username: string; display_name: string }> {
    return db
      .prepare(
        `SELECT u.id, u.username, u.display_name
         FROM room_member_permissions p
         JOIN users u ON u.id = p.user_id
         WHERE p.room_id = ? AND p.is_banned = 1`
      )
      .all(roomId) as Array<{ id: number; username: string; display_name: string }>;
  },

  upsertPermission(roomId: string, userId: number, patch: { isMuted?: boolean; isBanned?: boolean }): void {
    const mutedArg = patch.isMuted === undefined ? null : patch.isMuted ? 1 : 0;
    const bannedArg = patch.isBanned === undefined ? null : patch.isBanned ? 1 : 0;
    db.prepare(
      `INSERT INTO room_member_permissions (room_id, user_id, is_muted, is_banned)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(room_id, user_id) DO UPDATE SET
         is_muted = COALESCE(?, is_muted),
         is_banned = COALESCE(?, is_banned)`
    ).run(roomId, userId, mutedArg ?? 0, bannedArg ?? 0, mutedArg, bannedArg);
  },
};
