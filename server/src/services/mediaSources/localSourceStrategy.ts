import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { srtToVtt } from '../ffmpeg.js';
import { findLocalSubtitles, isVideoFilename, resolveSafeMediaPath } from '../localMedia.js';
import {
  SourceValidationError,
  type MediaSourceStrategy,
  type RawPlaylistItemInput,
  type ResolvedStreamSource,
  type SubtitleTrack,
} from './types.js';
import type { NewPlaylistItemInput } from '../../repositories/playlistRepo.js';
import type { PlaylistItemRow, SafeUser } from '../../types.js';

const MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.flv': 'video/x-flv',
  '.ts': 'video/mp2t',
  '.m3u8': 'application/vnd.apple.mpegurl',
};

export const localSourceStrategy: MediaSourceStrategy = {
  type: 'local',

  validateAndNormalize(user: SafeUser, input: RawPlaylistItemInput): NewPlaylistItemInput {
    if (user.role !== 'admin' && !user.canAccessLocalMedia) {
      throw new SourceValidationError(403, 'You do not have permission to add server local files');
    }
    try {
      const resolved = resolveSafeMediaPath(input.sourceRef);
      if (!isVideoFilename(resolved.relPath)) {
        throw new SourceValidationError(400, `Not a supported video file: ${input.sourceRef}`);
      }
      return {
        sourceType: 'local',
        title: input.title.trim(),
        sourceRef: resolved.relPath,
        openlistAccountId: null,
        metaJson: JSON.stringify(input.meta || {}),
      };
    } catch (err) {
      if (err instanceof SourceValidationError) throw err;
      throw new SourceValidationError(400, (err as Error).message);
    }
  },

  async resolveStreamSource(item: PlaylistItemRow): Promise<ResolvedStreamSource> {
    const { absPath } = resolveSafeMediaPath(item.source_ref);
    return {
      input: absPath,
      ext: path.extname(absPath).toLowerCase(),
      useProxy: true,
    };
  },

  async discoverSubtitles(item: PlaylistItemRow, streamToken: string): Promise<SubtitleTrack[]> {
    const localSubs = findLocalSubtitles(item.source_ref);
    return localSubs.map((s) => {
      const id = `local:${Buffer.from(s.path).toString('base64url')}`;
      return {
        id,
        label: s.name,
        format: s.format === 'ass' ? 'ass' : 'vtt',
        url: `/api/media/subtitle/${item.id}/${encodeURIComponent(id)}?st=${encodeURIComponent(streamToken)}`,
      };
    });
  },

  async streamDirect(req: FastifyRequest, reply: FastifyReply, item: PlaylistItemRow) {
    const { absPath } = resolveSafeMediaPath(item.source_ref);
    const stat = fs.statSync(absPath);
    const ext = path.extname(absPath).toLowerCase();
    const contentType = MIME_MAP[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (!match) {
        return reply.code(416).header('Content-Range', `bytes */${stat.size}`).send();
      }
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start > end || start >= stat.size) {
        return reply.code(416).header('Content-Range', `bytes */${stat.size}`).send();
      }
      return reply
        .code(206)
        .header('Content-Type', contentType)
        .header('Content-Range', `bytes ${start}-${end}/${stat.size}`)
        .header('Accept-Ranges', 'bytes')
        .header('Content-Length', end - start + 1)
        .send(fs.createReadStream(absPath, { start, end }));
    }

    return reply
      .code(200)
      .header('Content-Type', contentType)
      .header('Accept-Ranges', 'bytes')
      .header('Content-Length', stat.size)
      .send(fs.createReadStream(absPath));
  },

  async fetchSubtitleContent(_item: PlaylistItemRow, decodedSubId: string) {
    if (!decodedSubId.startsWith('local:')) return null;
    const rel = Buffer.from(decodedSubId.slice(6), 'base64url').toString('utf8');
    const { absPath } = resolveSafeMediaPath(rel);
    const ext = path.extname(absPath).toLowerCase();
    const text = fs.readFileSync(absPath, 'utf-8');
    if (ext === '.srt') {
      return { content: srtToVtt(text), contentType: 'text/vtt; charset=utf-8' };
    }
    if (ext === '.vtt') {
      return { content: text, contentType: 'text/vtt; charset=utf-8' };
    }
    return { content: text, contentType: 'text/plain; charset=utf-8' };
  },
};
