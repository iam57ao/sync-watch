import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { authenticateToken } from '../middleware/auth.js';
import { playlistRepo } from '../repositories/playlistRepo.js';
import { roomManager } from '../services/roomManager.js';
import type { ChatMessage, SafeUser } from '../types.js';

interface SocketData {
  user: SafeUser;
  roomId?: string;
}

export function setupSocket(io: Server) {
  roomManager.setIo(io);

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.query?.token as string | undefined);
    const user = authenticateToken(token);
    if (!user) {
      return next(new Error('Unauthorized'));
    }
    (socket.data as SocketData).user = user;
    next();
  });

  io.on('connection', (socket: Socket) => {
    const sdata = socket.data as SocketData;
    const user = sdata.user;

    socket.on('sync:ping', (clientTime: number, cb?: (res: { clientTime: number; serverTime: number }) => void) => {
      if (typeof cb === 'function') {
        cb({ clientTime, serverTime: Date.now() });
      }
    });

    socket.on(
      'room:join',
      (
        payload: { roomId: string; password?: string },
        cb?: (res: Record<string, unknown>) => void
      ) => {
        const roomId = payload?.roomId;
        const room = roomManager.getRoomRow(roomId);
        if (!room) {
          cb?.({ ok: false, error: '房间不存在或已解散' });
          return;
        }

        const access = roomManager.canAccessRoom(user, room, payload.password);
        if (!access.ok) {
          cb?.({ ok: false, error: access.reason || '无权进入该房间' });
          return;
        }

        if (sdata.roomId && sdata.roomId !== roomId) {
          socket.leave(sdata.roomId);
          roomManager.removeMember(sdata.roomId, socket.id);
          roomManager.broadcastMembers(sdata.roomId);
        }

        sdata.roomId = roomId;
        socket.join(roomId);
        roomManager.addMember(roomId, {
          socketId: socket.id,
          userId: user.id,
          username: user.username,
          displayName: user.displayName,
          role: user.role,
        });

        const sysMsg: ChatMessage = {
          id: crypto.randomUUID(),
          userId: user.id,
          username: user.username,
          displayName: user.displayName,
          role: user.role,
          text: `${user.displayName} 加入了房间`,
          isDanmaku: false,
          color: '#94a3b8',
          mode: 'scroll',
          timestamp: Date.now(),
          isSystem: true,
        };
        roomManager.pushChat(roomId, sysMsg);
        socket.to(roomId).emit('chat:message', sysMsg);
        roomManager.broadcastMembers(roomId);

        cb?.({
          ok: true,
          playback: roomManager.getPlayback(roomId),
          members: roomManager.getOnlineMembersList(roomId),
          chatHistory: roomManager.getChatHistory(roomId),
          serverTime: Date.now(),
        });
      }
    );

    const handleControl = (
      eventName: string,
      action: (roomId: string, payload: Record<string, unknown>) => void
    ) => {
      socket.on(eventName, (payload: Record<string, unknown> = {}, cb?: (res: Record<string, unknown>) => void) => {
        const roomId = sdata.roomId;
        if (!roomId) {
          cb?.({ ok: false, error: '当前不在房间内' });
          return;
        }
        const room = roomManager.getRoomRow(roomId);
        if (!room) {
          cb?.({ ok: false, error: '房间不存在或已解散' });
          return;
        }
        if (!roomManager.canControlRoom(user, room)) {
          cb?.({ ok: false, error: '当前房间已锁定为仅房主可控' });
          socket.emit('room:error', { error: '当前房间已锁定为仅房主可控' });
          return;
        }
        action(roomId, payload);
        cb?.({ ok: true });
      });
    };

    handleControl('playback:play', (roomId, payload) => {
      const time =
        typeof payload.time === 'number' && Number.isFinite(payload.time)
          ? Math.max(0, payload.time)
          : roomManager.getCurrentTime(roomManager.getPlayback(roomId));
      const state = roomManager.setPlayback(roomId, { isPlaying: true, baseTime: time });
      roomManager.broadcast(roomId, 'playback:state', { ...state, actor: user.displayName });
    });

    handleControl('playback:pause', (roomId, payload) => {
      const time =
        typeof payload.time === 'number' && Number.isFinite(payload.time)
          ? Math.max(0, payload.time)
          : roomManager.getCurrentTime(roomManager.getPlayback(roomId));
      const state = roomManager.setPlayback(roomId, { isPlaying: false, baseTime: time });
      roomManager.broadcast(roomId, 'playback:state', { ...state, actor: user.displayName });
    });

    handleControl('playback:seek', (roomId, payload) => {
      const time = typeof payload.time === 'number' && Number.isFinite(payload.time) ? Math.max(0, payload.time) : 0;
      const state = roomManager.setPlayback(roomId, { baseTime: time });
      roomManager.broadcast(roomId, 'playback:state', { ...state, actor: user.displayName });
    });

    handleControl('playback:rate', (roomId, payload) => {
      const rate = typeof payload.rate === 'number' && payload.rate >= 0.25 && payload.rate <= 4 ? payload.rate : 1;
      const current = roomManager.getPlayback(roomId);
      const nowTime = roomManager.getCurrentTime(current);
      const state = roomManager.setPlayback(roomId, { baseTime: nowTime, playbackRate: rate });
      roomManager.broadcast(roomId, 'playback:state', { ...state, actor: user.displayName });
    });

    handleControl('playback:select', (roomId, payload) => {
      const itemId = Number(payload.itemId);
      const item = playlistRepo.findByIdInRoom(itemId, roomId);
      if (!item) return;
      roomManager.selectRoomItem(roomId, itemId, {
        autoPlay: Boolean(payload.autoPlay),
        actor: user.displayName,
      });
    });

    handleControl('playback:clear', (roomId) => {
      roomManager.selectRoomItem(roomId, null, { actor: user.displayName });
    });

    handleControl('playback:ended', (roomId, payload) => {
      const current = roomManager.getPlayback(roomId);
      const endedItemId = Number(payload.itemId);
      if (current.itemId !== endedItemId || !current.isPlaying) {
        return;
      }

      if (Boolean(payload.autoNext) && payload.nextItemId) {
        const nextId = Number(payload.nextItemId);
        const nextItem = playlistRepo.findByIdInRoom(nextId, roomId);
        if (nextItem) {
          roomManager.selectRoomItem(roomId, nextId, { autoPlay: true, actor: user.displayName });
          return;
        }
      }

      const endTime =
        typeof payload.time === 'number' && Number.isFinite(payload.time) && payload.time >= 0
          ? payload.time
          : roomManager.getCurrentTime(current);
      const state = roomManager.setPlayback(roomId, { isPlaying: false, baseTime: endTime });
      roomManager.broadcast(roomId, 'playback:state', { ...state, actor: user.displayName });
    });

    socket.on('playback:sync_request', (cb?: (res: Record<string, unknown>) => void) => {
      const roomId = sdata.roomId;
      if (!roomId) return;
      cb?.({
        playback: roomManager.getPlayback(roomId),
        serverTime: Date.now(),
      });
    });

    socket.on(
      'chat:send',
      (
        payload: { text?: string; isDanmaku?: boolean; color?: string; mode?: 'scroll' | 'top' | 'bottom' },
        cb?: (res: Record<string, unknown>) => void
      ) => {
        const roomId = sdata.roomId;
        if (!roomId) {
          cb?.({ ok: false, error: '当前不在房间内' });
          return;
        }
        const room = roomManager.getRoomRow(roomId);
        if (!room) return;

        const perm = roomManager.getMemberPermission(roomId, user.id);
        if (perm.is_muted === 1 && user.role !== 'admin') {
          cb?.({ ok: false, error: '你在当前房间已被禁言' });
          socket.emit('room:error', { error: '你在当前房间已被禁言' });
          return;
        }

        const text = (payload?.text || '').trim().slice(0, 300);
        if (!text) {
          cb?.({ ok: false, error: '消息内容不能为空' });
          return;
        }

        const color = /^#[0-9a-fA-F]{6}$/.test(payload?.color || '') ? payload.color! : '#ffffff';
        const mode = payload?.mode === 'top' || payload?.mode === 'bottom' ? payload.mode : 'scroll';

        const msg: ChatMessage = {
          id: crypto.randomUUID(),
          userId: user.id,
          username: user.username,
          displayName: user.displayName,
          role: user.role,
          text,
          isDanmaku: payload?.isDanmaku !== false,
          color,
          mode,
          timestamp: Date.now(),
        };

        roomManager.pushChat(roomId, msg);
        roomManager.broadcast(roomId, 'chat:message', msg);
        cb?.({ ok: true, message: msg });
      }
    );

    socket.on('disconnect', () => {
      if (sdata.roomId) {
        roomManager.removeMember(sdata.roomId, socket.id);
        roomManager.broadcastMembers(sdata.roomId);
      }
    });
  });
}
