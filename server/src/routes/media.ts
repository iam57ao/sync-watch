import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { signStreamToken, verifyProxyToken, verifyStreamToken } from '../db/crypto.js';
import { requireAuth } from '../middleware/auth.js';
import { playlistRepo } from '../repositories/playlistRepo.js';
import { ensureHlsRemux, extractEmbeddedSubtitle, probeMedia } from '../services/ffmpeg.js';
import { getMediaSourceStrategy } from '../services/mediaSources/registry.js';
import type { SubtitleTrack } from '../services/mediaSources/types.js';
import { roomManager } from '../services/roomManager.js';
import { roomPolicy } from '../services/roomPolicy.js';
import { proxyMediaStream } from '../services/streamProxy.js';
import type { PlaylistItemRow } from '../types.js';

function makeStableCacheKey(item: PlaylistItemRow, forceTranscode: boolean): string {
  return crypto
    .createHash('sha1')
    .update(`${item.id}:${item.source_type}:${item.source_ref}:${forceTranscode ? 'tx' : 'copy'}`)
    .digest('hex')
    .slice(0, 16);
}

function resolveAuthorizedStreamItem(
  itemIdParam: string,
  st: string
): { ok: true; item: PlaylistItemRow } | { ok: false; status: number; error: string } {
  const payload = verifyStreamToken(st);
  if (!payload || payload.iid !== Number(itemIdParam)) {
    return { ok: false, status: 401, error: 'Invalid or expired stream token' };
  }
  const item = playlistRepo.findByIdInRoom(payload.iid, payload.rid);
  if (!item) {
    return { ok: false, status: 404, error: 'Item not found' };
  }
  return { ok: true, item };
}

export async function mediaRoutes(app: FastifyInstance) {
  app.get('/api/media/play-info/:roomId/:itemId', { preHandler: requireAuth }, async (req, reply) => {
    const { roomId, itemId } = req.params as { roomId: string; itemId: string };
    const query = req.query as { forceRemux?: string; forceTranscode?: string };
    const forceRemux = query.forceRemux === '1' || query.forceRemux === 'true';
    const forceTranscode = query.forceTranscode === '1' || query.forceTranscode === 'true';

    const room = roomManager.getRoomRow(roomId);
    if (!room) return reply.code(404).send({ error: 'Room not found' });

    const perm = roomManager.getMemberPermission(roomId, req.user!.id);
    const access = roomPolicy.canAccessRoomMedia(req.user!, room, perm, {
      isOnlineInRoom: roomManager.isUserOnlineInRoom(roomId, req.user!.id),
      roomAccessToken: req.headers['x-room-access-token'] as string | undefined,
    });
    if (!access.ok) {
      return reply.code(403).send({ error: access.reason || 'Access denied' });
    }

    const item = playlistRepo.findByIdInRoom(Number(itemId), roomId);
    if (!item) return reply.code(404).send({ error: 'Playlist item not found' });

    try {
      const strategy = getMediaSourceStrategy(item.source_type);
      const resolved = await strategy.resolveStreamSource(item);
      const st = signStreamToken(req.user!.id, roomId, item.id);
      const subtitles: SubtitleTrack[] = await strategy.discoverSubtitles(item, st);

      if (!forceRemux && !forceTranscode && (resolved.ext === '.m3u8' || resolved.ext === '.flv')) {
        const mode = resolved.ext === '.m3u8' ? ('hls' as const) : ('flv' as const);
        const playUrl =
          item.source_type === 'web' && !resolved.useProxy
            ? resolved.input
            : `/api/media/stream/${item.id}?st=${encodeURIComponent(st)}`;
        return {
          itemId: item.id,
          title: item.title,
          mode,
          playUrl,
          subtitles,
          probe: null,
        };
      }

      let probe = null;
      try {
        const probeKey = makeStableCacheKey(item, false);
        probe = await probeMedia(resolved.input, resolved.headers, probeKey);
        for (const emb of probe.embeddedSubtitles) {
          const id = `emb:${emb.index}:${emb.format}`;
          subtitles.push({
            id,
            label: `${emb.title || emb.language || `Track #${emb.index}`} (${emb.codec.toUpperCase()})`,
            format: emb.format,
            url: `/api/media/subtitle/${item.id}/${encodeURIComponent(id)}?st=${encodeURIComponent(st)}`,
          });
        }
      } catch {
        // Probe is best-effort for remote streams with restricted HTTP methods
      }

      const shouldRemux = forceRemux || forceTranscode || Boolean(probe?.needsRemux) || resolved.ext === '.mkv';
      if (shouldRemux) {
        const q = forceTranscode || probe?.needsVideoTranscode ? '&tx=1' : '';
        return {
          itemId: item.id,
          title: item.title,
          mode: 'remux-hls' as const,
          playUrl: `/api/media/remux/${item.id}/index.m3u8?st=${encodeURIComponent(st)}${q}`,
          subtitles,
          probe,
        };
      }

      const playUrl =
        item.source_type === 'web' && !resolved.useProxy
          ? resolved.input
          : `/api/media/stream/${item.id}?st=${encodeURIComponent(st)}`;

      return {
        itemId: item.id,
        title: item.title,
        mode: 'direct' as const,
        playUrl,
        subtitles,
        probe,
      };
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message });
    }
  });

  app.get('/api/media/stream/:itemId', async (req, reply) => {
    const { itemId } = req.params as { itemId: string };
    const st = ((req.query as { st?: string }).st || '').toString();
    const auth = resolveAuthorizedStreamItem(itemId, st);
    if (!auth.ok) return reply.code(auth.status).send({ error: auth.error });

    try {
      const strategy = getMediaSourceStrategy(auth.item.source_type);
      return await strategy.streamDirect(req, reply, auth.item);
    } catch (err) {
      return reply.code(502).send({ error: (err as Error).message });
    }
  });

  app.get('/api/media/remux/:itemId/:file', async (req, reply) => {
    const { itemId, file } = req.params as { itemId: string; file: string };
    const query = req.query as { st?: string; tx?: string };
    const st = (query.st || '').toString();
    const forceTranscode = query.tx === '1';

    const auth = resolveAuthorizedStreamItem(itemId, st);
    if (!auth.ok) return reply.code(auth.status).send({ error: auth.error });

    if (!/^[a-zA-Z0-9._-]+$/.test(file) || file.includes('..')) {
      return reply.code(400).send({ error: 'Invalid file name' });
    }

    const item = auth.item;

    try {
      const strategy = getMediaSourceStrategy(item.source_type);
      const resolved = await strategy.resolveStreamSource(item);
      const cacheKey = makeStableCacheKey(item, forceTranscode);
      const outDir = await ensureHlsRemux(cacheKey, resolved.input, {
        headers: resolved.headers,
        forceTranscode,
      });

      const targetPath = path.join(outDir, file);
      if (!fs.existsSync(targetPath)) {
        return reply.code(404).send({ error: 'Segment not ready' });
      }

      if (file.endsWith('.m3u8')) {
        const raw = fs.readFileSync(targetPath, 'utf-8');
        const q = forceTranscode ? '&tx=1' : '';
        const rewritten = raw
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return line;
            return `${trimmed}?st=${encodeURIComponent(st)}${q}`;
          })
          .join('\n');
        return reply
          .code(200)
          .header('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8')
          .header('Cache-Control', 'no-cache')
          .send(rewritten);
      }

      return reply
        .code(200)
        .header('Content-Type', 'video/mp2t')
        .header('Cache-Control', 'public, max-age=3600')
        .send(fs.createReadStream(targetPath));
    } catch (err) {
      return reply.code(500).send({ error: (err as Error).message });
    }
  });

  app.get('/api/media/subtitle/:itemId/:subId', async (req, reply) => {
    const { itemId, subId } = req.params as { itemId: string; subId: string };
    const st = ((req.query as { st?: string }).st || '').toString();
    const auth = resolveAuthorizedStreamItem(itemId, st);
    if (!auth.ok) return reply.code(auth.status).send({ error: auth.error });

    const item = auth.item;
    const decodedId = decodeURIComponent(subId);

    try {
      if (decodedId.startsWith('emb:')) {
        const parts = decodedId.split(':');
        const streamIdx = Number(parts[1]);
        const fmt = parts[2] === 'ass' ? 'ass' : 'vtt';
        const strategy = getMediaSourceStrategy(item.source_type);
        const resolved = await strategy.resolveStreamSource(item);
        const cacheKey = makeStableCacheKey(item, false);
        const subPath = await extractEmbeddedSubtitle(cacheKey, resolved.input, streamIdx, fmt, resolved.headers);
        const content = fs.readFileSync(subPath, 'utf-8');
        return reply
          .header('Content-Type', fmt === 'vtt' ? 'text/vtt; charset=utf-8' : 'text/plain; charset=utf-8')
          .send(content);
      }

      const strategy = getMediaSourceStrategy(item.source_type);
      const subRes = await strategy.fetchSubtitleContent(item, decodedId);
      if (!subRes) {
        return reply.code(404).send({ error: 'Subtitle track not found' });
      }
      return reply.header('Content-Type', subRes.contentType).send(subRes.content);
    } catch (err) {
      return reply.code(500).send({ error: (err as Error).message });
    }
  });

  app.get('/api/media/proxy', async (req, reply) => {
    const pt = ((req.query as { pt?: string }).pt || '').toString();
    const payload = verifyProxyToken(pt);
    if (!payload) {
      return reply.code(401).send({ error: 'Invalid or expired proxy token' });
    }
    try {
      return await proxyMediaStream(req, reply, payload.u, payload.h);
    } catch (err) {
      return reply.code(502).send({ error: (err as Error).message });
    }
  });
}
