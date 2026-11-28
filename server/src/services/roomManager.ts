import type { Server } from 'socket.io';
import { toSafeUser } from '../db/index.js';
import { playlistRepo } from '../repositories/playlistRepo.js';
import { roomRepo } from '../repositories/roomRepo.js';
import { userRepo } from '../repositories/userRepo.js';
import { parseItemMeta } from './mediaSources/types.js';
import { roomPolicy } from './roomPolicy.js';
import type { ChatMessage, PlaybackState, RoomMemberPermissionRow, RoomRow, SafeUser } from '../types.js';

export interface OnlineMember {
  socketId: string;
  userId: number;
  username: string;
  displayName: string;
  role: 'admin' | 'user';
}

interface RoomMemory {
  playback: PlaybackState;
  members: Map<string, OnlineMember>;
  chatHistory: ChatMessage[];
  lastEmptyAt: number | null;
}

class RoomManager {
  private io: Server | null = null;
  private rooms = new Map<string, RoomMemory>();
  private gcTimer: ReturnType<typeof setInterval> | null = null;

  setIo(io: Server) {
    this.io = io;
    if (!this.gcTimer) {
      this.gcTimer = setInterval(() => this.pruneIdleRooms(), 15 * 60 * 1000);
      this.gcTimer.unref();
    }
  }

  getIo(): Server | null {
    return this.io;
  }

  getRoomRow(roomId: string): RoomRow | undefined {
    return roomRepo.findById(roomId);
  }

  getMemberPermission(roomId: string, userId: number): RoomMemberPermissionRow {
    return roomRepo.getMemberPermission(roomId, userId);
  }

  canAccessRoom(user: SafeUser, room: RoomRow, passwordProvided?: string): { ok: boolean; reason?: string } {
    const perm = this.getMemberPermission(room.id, user.id);
    return roomPolicy.canAccessRoom(user, room, perm, passwordProvided);
  }

  canControlRoom(user: SafeUser, room: RoomRow): boolean {
    return roomPolicy.canControlRoom(user, room);
  }

  canManageRoom(user: SafeUser, room: RoomRow): boolean {
    return roomPolicy.canManageRoom(user, room);
  }

  ensureMemory(roomId: string): RoomMemory {
    let mem = this.rooms.get(roomId);
    if (!mem) {
      const room = this.getRoomRow(roomId);
      mem = {
        playback: {
          itemId: room?.current_item_id ?? null,
          isPlaying: false,
          baseTime: 0,
          updatedAt: Date.now(),
          playbackRate: 1,
          version: 1,
        },
        members: new Map(),
        chatHistory: [],
        lastEmptyAt: Date.now(),
      };
      this.rooms.set(roomId, mem);
    }
    return mem;
  }

  getPlayback(roomId: string): PlaybackState {
    return this.ensureMemory(roomId).playback;
  }

  setPlayback(roomId: string, patch: Partial<PlaybackState>): PlaybackState {
    const mem = this.ensureMemory(roomId);
    mem.playback = {
      ...mem.playback,
      ...patch,
      updatedAt: Date.now(),
      version: mem.playback.version + 1,
    };
    return mem.playback;
  }

  getCurrentTime(playback: PlaybackState): number {
    if (!playback.isPlaying) return playback.baseTime;
    const elapsed = (Date.now() - playback.updatedAt) / 1000;
    return Math.max(0, playback.baseTime + elapsed * playback.playbackRate);
  }

  addMember(roomId: string, member: OnlineMember) {
    const mem = this.ensureMemory(roomId);
    mem.members.set(member.socketId, member);
    mem.lastEmptyAt = null;
  }

  removeMember(roomId: string, socketId: string): OnlineMember | undefined {
    const mem = this.rooms.get(roomId);
    if (!mem) return undefined;
    const removed = mem.members.get(socketId);
    mem.members.delete(socketId);
    if (mem.members.size === 0) {
      mem.lastEmptyAt = Date.now();
    }
    return removed;
  }

  isUserOnlineInRoom(roomId: string, userId: number): boolean {
    const mem = this.rooms.get(roomId);
    if (!mem) return false;
    for (const m of mem.members.values()) {
      if (m.userId === userId) return true;
    }
    return false;
  }

  getOnlineMembersList(roomId: string) {
    const mem = this.rooms.get(roomId);
    if (!mem) return [];
    const byUser = new Map<number, OnlineMember>();
    for (const m of mem.members.values()) {
      byUser.set(m.userId, m);
    }
    const perms = roomRepo.listRoomPermissions(roomId);
    const permMap = new Map(perms.map((p) => [p.user_id, p]));

    return Array.from(byUser.values()).map((m) => ({
      userId: m.userId,
      username: m.username,
      displayName: m.displayName,
      role: m.role,
      isMuted: permMap.get(m.userId)?.is_muted === 1,
    }));
  }

  getOnlineUserCount(roomId: string): number {
    const mem = this.rooms.get(roomId);
    if (!mem || mem.members.size === 0) return 0;
    const uniqueUsers = new Set<number>();
    for (const m of mem.members.values()) {
      uniqueUsers.add(m.userId);
    }
    return uniqueUsers.size;
  }

  pushChat(roomId: string, msg: ChatMessage) {
    const mem = this.ensureMemory(roomId);
    mem.chatHistory.push(msg);
    if (mem.chatHistory.length > 100) {
      mem.chatHistory.shift();
    }
  }

  getChatHistory(roomId: string): ChatMessage[] {
    return this.ensureMemory(roomId).chatHistory;
  }

  getPlaylist(roomId: string) {
    const rows = playlistRepo.listByRoomWithAuthor(roomId);
    return rows.map((r) => ({
      id: r.id,
      roomId: r.room_id,
      sourceType: r.source_type,
      title: r.title,
      sourceRef: r.source_ref,
      openlistAccountId: r.openlist_account_id,
      addedByUserId: r.added_by_user_id,
      addedByName: r.added_by_name || 'Unknown',
      meta: parseItemMeta(r.meta_json),
      sortOrder: r.sort_order,
      createdAt: r.created_at,
    }));
  }

  getRoomDetail(roomId: string) {
    const room = this.getRoomRow(roomId);
    if (!room) return null;
    const hostRow = userRepo.findById(room.host_id);
    const host = hostRow ? toSafeUser(hostRow) : null;
    return {
      id: room.id,
      name: room.name,
      hostId: room.host_id,
      hostName: host?.displayName || host?.username || 'Unknown',
      hasPassword: Boolean(room.password_hash),
      controlMode: room.control_mode,
      currentItemId: room.current_item_id,
      createdAt: room.created_at,
    };
  }

  listRoomSummaries() {
    const rows = roomRepo.listAllWithMeta();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      hostId: r.host_id,
      hostName: r.host_name || 'Unknown',
      hasPassword: Boolean(r.password_hash),
      controlMode: r.control_mode,
      currentItemId: r.current_item_id,
      currentTitle: r.current_title || null,
      onlineCount: this.getOnlineUserCount(r.id),
      createdAt: r.created_at,
    }));
  }

  /**
   * Transitions the room's active playlist item and synchronizes DB + playback + room metadata.
   */
  selectRoomItem(
    roomId: string,
    itemId: number | null,
    options?: { autoPlay?: boolean; actor?: string }
  ): PlaybackState {
    roomRepo.updateCurrentItem(roomId, itemId);
    const state = this.setPlayback(roomId, {
      itemId,
      isPlaying: Boolean(itemId && options?.autoPlay),
      baseTime: 0,
      playbackRate: 1,
    });
    this.broadcastRoomMeta(roomId);
    const payload = options?.actor ? { ...state, actor: options.actor } : state;
    this.broadcast(roomId, 'playback:state', payload);
    return state;
  }

  broadcast(roomId: string, event: string, data: unknown) {
    this.io?.to(roomId).emit(event, data);
  }

  broadcastPlaylist(roomId: string) {
    this.broadcast(roomId, 'playlist:updated', {
      playlist: this.getPlaylist(roomId),
      currentItemId: this.getRoomRow(roomId)?.current_item_id ?? null,
    });
  }

  broadcastRoomMeta(roomId: string) {
    const detail = this.getRoomDetail(roomId);
    if (detail) {
      this.broadcast(roomId, 'room:updated', detail);
    }
  }

  broadcastMembers(roomId: string) {
    this.broadcast(roomId, 'room:members', this.getOnlineMembersList(roomId));
  }

  deleteRoomMemory(roomId: string) {
    this.rooms.delete(roomId);
  }

  kickUserSockets(roomId: string, userId: number, reason: string) {
    const mem = this.rooms.get(roomId);
    if (!mem || !this.io) return;
    for (const m of mem.members.values()) {
      if (m.userId === userId) {
        const sock = this.io.sockets.sockets.get(m.socketId);
        if (sock) {
          sock.emit('room:kicked', { roomId, reason });
          sock.leave(roomId);
        }
        mem.members.delete(m.socketId);
      }
    }
    if (mem.members.size === 0) {
      mem.lastEmptyAt = Date.now();
    }
    this.broadcastMembers(roomId);
  }

  disconnectUserEverywhere(userId: number, reason: string) {
    for (const roomId of Array.from(this.rooms.keys())) {
      this.kickUserSockets(roomId, userId, reason);
    }
    if (!this.io) return;
    for (const sock of this.io.sockets.sockets.values()) {
      const sockUser = (sock.data as { user?: SafeUser })?.user;
      if (sockUser?.id === userId) {
        sock.disconnect(true);
      }
    }
  }

  closeRoomsByHost(hostId: number) {
    const roomIds = roomRepo.listIdsByHost(hostId);
    for (const roomId of roomIds) {
      this.broadcast(roomId, 'room:deleted', { roomId });
      this.deleteRoomMemory(roomId);
    }
  }

  private pruneIdleRooms() {
    const maxIdleMs = 2 * 3600 * 1000;
    const now = Date.now();
    for (const [roomId, mem] of this.rooms.entries()) {
      if (mem.members.size === 0 && mem.lastEmptyAt && now - mem.lastEmptyAt > maxIdleMs) {
        this.rooms.delete(roomId);
      }
    }
  }
}

export const roomManager = new RoomManager();
