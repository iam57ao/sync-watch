import { db } from '../db/index.js';
import type { PlaylistItemRow } from '../types.js';

export interface NewPlaylistItemInput {
  sourceType: 'openlist' | 'local' | 'web';
  title: string;
  sourceRef: string;
  openlistAccountId: number | null;
  metaJson: string;
}

export const playlistRepo = {
  findById(itemId: number): PlaylistItemRow | undefined {
    return db.prepare('SELECT * FROM playlist_items WHERE id = ?').get(itemId) as PlaylistItemRow | undefined;
  },

  findByIdInRoom(itemId: number, roomId: string): PlaylistItemRow | undefined {
    return db
      .prepare('SELECT * FROM playlist_items WHERE id = ? AND room_id = ?')
      .get(itemId, roomId) as PlaylistItemRow | undefined;
  },

  listByRoomWithAuthor(roomId: string): Array<PlaylistItemRow & { added_by_name?: string }> {
    return db
      .prepare(
        `SELECT p.*, u.display_name AS added_by_name
         FROM playlist_items p
         LEFT JOIN users u ON u.id = p.added_by_user_id
         WHERE p.room_id = ?
         ORDER BY p.sort_order ASC, p.id ASC`
      )
      .all(roomId) as Array<PlaylistItemRow & { added_by_name?: string }>;
  },

  insertBatch(roomId: string, userId: number, items: NewPlaylistItemInput[]): number[] {
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM playlist_items WHERE room_id = ?')
      .get(roomId) as { maxOrder: number };
    let nextOrder = maxRow.maxOrder + 1;

    const stmt = db.prepare(
      `INSERT INTO playlist_items (room_id, source_type, title, source_ref, openlist_account_id, added_by_user_id, meta_json, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insertedIds: number[] = [];
    const tx = db.transaction(() => {
      for (const item of items) {
        const res = stmt.run(
          roomId,
          item.sourceType,
          item.title,
          item.sourceRef,
          item.openlistAccountId,
          userId,
          item.metaJson,
          nextOrder++
        );
        insertedIds.push(Number(res.lastInsertRowid));
      }
    });
    tx();
    return insertedIds;
  },

  deleteInRoom(itemId: number, roomId: string): boolean {
    return db.prepare('DELETE FROM playlist_items WHERE id = ? AND room_id = ?').run(itemId, roomId).changes > 0;
  },

  clearByRoom(roomId: string): number {
    return db.prepare('DELETE FROM playlist_items WHERE room_id = ?').run(roomId).changes;
  },

  deleteBatchInRoom(itemIds: number[], roomId: string): number {
    if (itemIds.length === 0) return 0;
    const stmt = db.prepare('DELETE FROM playlist_items WHERE id = ? AND room_id = ?');
    let deleted = 0;
    const tx = db.transaction(() => {
      for (const itemId of itemIds) {
        deleted += stmt.run(itemId, roomId).changes;
      }
    });
    tx();
    return deleted;
  },

  findFirstItemId(roomId: string): number | null {
    const row = db
      .prepare('SELECT id FROM playlist_items WHERE room_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1')
      .get(roomId) as { id: number } | undefined;
    return row?.id ?? null;
  },
};
