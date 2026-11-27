import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { toSafeUser } from '../db/index.js';
import { hashPassword, signJwt } from '../db/crypto.js';
import { requireAuth } from '../middleware/auth.js';
import { playlistRepo, type NewPlaylistItemInput } from '../repositories/playlistRepo.js';
import { roomRepo } from '../repositories/roomRepo.js';
import { userRepo } from '../repositories/userRepo.js';
import { getMediaSourceStrategy } from '../services/mediaSources/registry.js';
import { SourceValidationError, type RawPlaylistItemInput } from '../services/mediaSources/types.js';
import { roomManager } from '../services/roomManager.js';
import { roomPolicy } from '../services/roomPolicy.js';

function generateRoomId(): string {
  return crypto.randomBytes(4).toString('hex');
}

export async function roomRoutes(app: FastifyInstance) {
  app.get('/api/rooms', { preHandler: requireAuth }, async () => {
    return { rooms: roomManager.listRoomSummaries() };
  });

  app.post('/api/rooms', { preHandler: requireAuth }, async (req, reply) => {
    const body = (req.body || {}) as {
      name?: string;
      password?: string;
      controlMode?: 'all' | 'host_only';
    };
    const name = (body.name || '').trim();
    if (!name || name.length > 60) {
      return reply.code(400).send({ error: 'Room name must be 1-60 characters' });
    }
    const controlMode = body.controlMode === 'host_only' ? 'host_only' : 'all';
    const passwordHash = body.password?.trim() ? hashPassword(body.password.trim()) : null;
    const id = generateRoomId();

    roomRepo.create({ id, name, hostId: req.user!.id, passwordHash, controlMode });
    return reply.code(201).send({ room: roomManager.getRoomDetail(id) });
  });

  app.post('/api/rooms/:id/join', { preHandler: requireAuth }, async (req, reply) => {
    const roomId = (req.params as { id: string }).id;
    const body = (req.body || {}) as { password?: string };
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    const access = roomManager.canAccessRoom(req.user!, room, body.password);
    if (!access.ok) {
      return reply.code(403).send({ error: access.reason || 'Access denied' });
    }

    const roomAccessToken = signJwt({ typ: 'room_access', uid: req.user!.id, rid: roomId }, 24 * 3600);
    const perm = roomManager.getMemberPermission(roomId, req.user!.id);

    return {
      room: roomManager.getRoomDetail(roomId),
      playlist: roomManager.getPlaylist(roomId),
      playback: roomManager.getPlayback(roomId),
      members: roomManager.getOnlineMembersList(roomId),
      chatHistory: roomManager.getChatHistory(roomId),
      myPermissions: {
        isHost: room.host_id === req.user!.id,
        canControl: roomManager.canControlRoom(req.user!, room),
        canManage: roomManager.canManageRoom(req.user!, room),
        isMuted: perm.is_muted === 1 && req.user!.role !== 'admin',
      },
      roomAccessToken,
    };
  });

  app.patch('/api/rooms/:id', { preHandler: requireAuth }, async (req, reply) => {
    const roomId = (req.params as { id: string }).id;
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    if (!roomManager.canManageRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Only host or administrator can modify room settings' });
    }

    const body = (req.body || {}) as {
      name?: string;
      password?: string | null;
      controlMode?: 'all' | 'host_only';
    };

    const nextName = body.name !== undefined ? body.name.trim() : room.name;
    if (!nextName || nextName.length > 60) {
      return reply.code(400).send({ error: 'Invalid room name' });
    }
    const nextControlMode =
      body.controlMode === 'host_only' ? 'host_only' : body.controlMode === 'all' ? 'all' : room.control_mode;

    let nextPasswordHash = room.password_hash;
    if (body.password !== undefined) {
      nextPasswordHash = body.password && body.password.trim() ? hashPassword(body.password.trim()) : null;
    }

    roomRepo.updateSettings(roomId, {
      name: nextName,
      passwordHash: nextPasswordHash,
      controlMode: nextControlMode,
    });

    roomManager.broadcastRoomMeta(roomId);
    return { room: roomManager.getRoomDetail(roomId) };
  });

  app.delete('/api/rooms/:id', { preHandler: requireAuth }, async (req, reply) => {
    const roomId = (req.params as { id: string }).id;
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    if (!roomManager.canManageRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Only host or administrator can delete the room' });
    }

    roomManager.broadcast(roomId, 'room:deleted', { roomId });
    roomRepo.deleteById(roomId);
    roomManager.deleteRoomMemory(roomId);
    return { ok: true };
  });

  app.post('/api/rooms/:id/playlist', { preHandler: requireAuth }, async (req, reply) => {
    const roomId = (req.params as { id: string }).id;
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    if (!roomManager.canControlRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Room is locked to host-only control' });
    }

    const body = (req.body || {}) as { items?: RawPlaylistItemInput[] };
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return reply.code(400).send({ error: 'At least one playlist item is required' });
    }

    const validatedItems: NewPlaylistItemInput[] = [];
    try {
      for (const item of items) {
        if (!item.title?.trim() || !item.sourceRef?.trim()) {
          return reply.code(400).send({ error: 'Item title and sourceRef are required' });
        }
        const strategy = getMediaSourceStrategy(item.sourceType);
        validatedItems.push(strategy.validateAndNormalize(req.user!, item));
      }
    } catch (err) {
      if (err instanceof SourceValidationError) {
        return reply.code(err.statusCode).send({ error: err.message });
      }
      return reply.code(400).send({ error: (err as Error).message });
    }

    const insertedIds = playlistRepo.insertBatch(roomId, req.user!.id, validatedItems);

    if (!room.current_item_id && insertedIds.length > 0) {
      roomManager.selectRoomItem(roomId, insertedIds[0]);
    }

    roomManager.broadcastPlaylist(roomId);
    return reply.code(201).send({ playlist: roomManager.getPlaylist(roomId), insertedIds });
  });

  app.delete('/api/rooms/:id/playlist', { preHandler: requireAuth }, async (req, reply) => {
    const { id: roomId } = req.params as { id: string };
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    if (!roomManager.canControlRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Room is locked to host-only control' });
    }

    const deleted = playlistRepo.clearByRoom(roomId);
    roomManager.selectRoomItem(roomId, null);
    roomManager.broadcastPlaylist(roomId);
    return { ok: true, deleted };
  });

  app.delete('/api/rooms/:id/playlist/:itemId', { preHandler: requireAuth }, async (req, reply) => {
    const { id: roomId, itemId } = req.params as { id: string; itemId: string };
    const numItemId = Number(itemId);
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    if (!roomManager.canControlRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Room is locked to host-only control' });
    }

    if (!playlistRepo.deleteInRoom(numItemId, roomId)) {
      return reply.code(404).send({ error: 'Playlist item not found' });
    }

    if (room.current_item_id === numItemId) {
      roomManager.selectRoomItem(roomId, playlistRepo.findFirstItemId(roomId));
    }

    roomManager.broadcastPlaylist(roomId);
    return { ok: true };
  });

  app.post('/api/rooms/:id/playlist/batch-delete', { preHandler: requireAuth }, async (req, reply) => {
    const { id: roomId } = req.params as { id: string };
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    if (!roomManager.canControlRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Room is locked to host-only control' });
    }

    const body = (req.body || {}) as { itemIds?: unknown };
    const itemIds = Array.isArray(body.itemIds)
      ? Array.from(new Set(body.itemIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
      : [];
    if (itemIds.length === 0) {
      return reply.code(400).send({ error: 'At least one playlist itemId is required' });
    }

    const deleted = playlistRepo.deleteBatchInRoom(itemIds, roomId);

    if (room.current_item_id !== null && itemIds.includes(room.current_item_id)) {
      roomManager.selectRoomItem(roomId, playlistRepo.findFirstItemId(roomId));
    }

    roomManager.broadcastPlaylist(roomId);
    return { ok: true, deleted };
  });

  app.post('/api/rooms/:id/playlist/:itemId/select', { preHandler: requireAuth }, async (req, reply) => {
    const { id: roomId, itemId } = req.params as { id: string; itemId: string };
    const numItemId = Number(itemId);
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    if (!roomManager.canControlRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Room is locked to host-only control' });
    }

    const item = playlistRepo.findByIdInRoom(numItemId, roomId);
    if (!item) return reply.code(404).send({ error: 'Playlist item not found' });

    const state = roomManager.selectRoomItem(roomId, numItemId);
    return { playback: state };
  });

  app.get('/api/rooms/:id/banned', { preHandler: requireAuth }, async (req, reply) => {
    const roomId = (req.params as { id: string }).id;
    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });
    if (!roomManager.canManageRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Permission denied' });
    }
    return { banned: roomRepo.listBannedUsers(roomId) };
  });

  app.post('/api/rooms/:id/members/:userId/action', { preHandler: requireAuth }, async (req, reply) => {
    const { id: roomId, userId } = req.params as { id: string; userId: string };
    const targetUserId = Number(userId);
    const body = (req.body || {}) as {
      action: 'kick' | 'ban' | 'unban' | 'mute' | 'unmute' | 'transfer_host';
    };

    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    if (!roomManager.canManageRoom(req.user!, room)) {
      return reply.code(403).send({ error: 'Only host or administrator can manage members' });
    }

    const targetRow = userRepo.findById(targetUserId);
    if (!targetRow) return reply.code(404).send({ error: 'Target user not found' });
    const targetUser = toSafeUser(targetRow);

    const modCheck = roomPolicy.canModerateTarget(req.user!, targetUser, room, body.action);
    if (!modCheck.ok) {
      return reply.code(403).send({ error: modCheck.reason });
    }

    switch (body.action) {
      case 'mute':
        roomRepo.upsertPermission(roomId, targetUserId, { isMuted: true });
        roomManager.broadcastMembers(roomId);
        break;
      case 'unmute':
        roomRepo.upsertPermission(roomId, targetUserId, { isMuted: false });
        roomManager.broadcastMembers(roomId);
        break;
      case 'ban':
        roomRepo.upsertPermission(roomId, targetUserId, { isBanned: true });
        roomManager.kickUserSockets(roomId, targetUserId, 'You have been banned from this room');
        break;
      case 'unban':
        roomRepo.upsertPermission(roomId, targetUserId, { isBanned: false });
        break;
      case 'kick':
        roomManager.kickUserSockets(roomId, targetUserId, 'You have been kicked from this room');
        break;
      case 'transfer_host':
        roomRepo.transferHost(roomId, targetUserId);
        roomManager.broadcastRoomMeta(roomId);
        roomManager.broadcastMembers(roomId);
        break;
      default:
        return reply.code(400).send({ error: 'Unknown action' });
    }

    return { ok: true };
  });
}
