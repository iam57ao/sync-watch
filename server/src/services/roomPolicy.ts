import { verifyPassword, verifyJwt } from '../db/crypto.js';
import type { RoomMemberPermissionRow, RoomRow, SafeUser } from '../types.js';

export const roomPolicy = {
  canAccessRoom(
    user: SafeUser,
    room: RoomRow,
    perm: RoomMemberPermissionRow,
    passwordProvided?: string
  ): { ok: boolean; reason?: string } {
    if (user.role === 'admin' || room.host_id === user.id) {
      return { ok: true };
    }
    if (perm.is_banned === 1) {
      return { ok: false, reason: 'You are banned from this room' };
    }
    if (room.password_hash) {
      if (!passwordProvided || !verifyPassword(passwordProvided, room.password_hash)) {
        return { ok: false, reason: 'Invalid room password' };
      }
    }
    return { ok: true };
  },

  canAccessRoomMedia(
    user: SafeUser,
    room: RoomRow,
    perm: RoomMemberPermissionRow,
    options: { isOnlineInRoom: boolean; roomAccessToken?: string }
  ): { ok: boolean; reason?: string } {
    if (user.role === 'admin' || room.host_id === user.id) {
      return { ok: true };
    }
    if (perm.is_banned === 1) {
      return { ok: false, reason: 'Banned from room' };
    }
    if (!room.password_hash) {
      return { ok: true };
    }
    if (options.isOnlineInRoom) {
      return { ok: true };
    }
    if (options.roomAccessToken) {
      const payload = verifyJwt<{ typ?: string; uid?: number; rid?: string }>(options.roomAccessToken);
      if (payload?.typ === 'room_access' && payload.uid === user.id && payload.rid === room.id) {
        return { ok: true };
      }
    }
    return { ok: false, reason: 'Room password verification required' };
  },

  canControlRoom(user: SafeUser, room: RoomRow): boolean {
    if (user.role === 'admin' || room.host_id === user.id) return true;
    return room.control_mode === 'all';
  },

  canManageRoom(user: SafeUser, room: RoomRow): boolean {
    return user.role === 'admin' || room.host_id === user.id;
  },

  canModerateTarget(
    actor: SafeUser,
    target: SafeUser,
    room: RoomRow,
    action: 'kick' | 'ban' | 'unban' | 'mute' | 'unmute' | 'transfer_host'
  ): { ok: boolean; reason?: string } {
    if (
      target.role === 'admin' &&
      actor.role !== 'admin' &&
      (action === 'kick' || action === 'ban' || action === 'mute')
    ) {
      return { ok: false, reason: 'Cannot kick, ban, or mute a system administrator' };
    }
    if (target.id === room.host_id && action !== 'transfer_host' && actor.role !== 'admin') {
      return { ok: false, reason: 'Cannot perform this action on the host' };
    }
    return { ok: true };
  },
};
