import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { NewPlaylistItemInput } from '../../repositories/playlistRepo.js';
import { srtToVtt } from '../ffmpeg.js';
import type { PlaylistItemRow, SafeUser } from '../../types.js';

export interface ItemMeta {
  useProxy?: boolean;
  referer?: string;
  userAgent?: string;
  subtitleUrl?: string;
  password?: string;
  folderPath?: string;
}

export interface ResolvedStreamSource {
  input: string;
  headers?: Record<string, string>;
  ext: string;
  useProxy: boolean;
}

export interface SubtitleTrack {
  id: string;
  label: string;
  format: 'vtt' | 'ass';
  url: string;
}

export interface RawPlaylistItemInput {
  sourceType: 'openlist' | 'local' | 'web';
  title: string;
  sourceRef: string;
  openlistAccountId?: number;
  meta?: Record<string, unknown>;
}

export class SourceValidationError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
  }
}

export interface MediaSourceStrategy {
  readonly type: 'local' | 'openlist' | 'web';
  validateAndNormalize(user: SafeUser, input: RawPlaylistItemInput): NewPlaylistItemInput;
  resolveStreamSource(item: PlaylistItemRow): Promise<ResolvedStreamSource>;
  discoverSubtitles(item: PlaylistItemRow, streamToken: string): Promise<SubtitleTrack[]>;
  streamDirect(req: FastifyRequest, reply: FastifyReply, item: PlaylistItemRow): Promise<unknown>;
  fetchSubtitleContent(
    item: PlaylistItemRow,
    decodedSubId: string
  ): Promise<{ content: string; contentType: string } | null>;
}

export function parseItemMeta(metaJson: string | null): ItemMeta {
  if (!metaJson) return {};
  try {
    return JSON.parse(metaJson) as ItemMeta;
  } catch {
    return {};
  }
}

export function extractCustomHeaders(meta: ItemMeta): Record<string, string> {
  const headers: Record<string, string> = {};
  if (meta.referer) headers['Referer'] = meta.referer;
  if (meta.userAgent) headers['User-Agent'] = meta.userAgent;
  return headers;
}

export function formatSubtitleResponse(filenameOrUrl: string, text: string): { content: string; contentType: string } {
  const clean = filenameOrUrl.split('?')[0].toLowerCase();
  const ext = path.posix.extname(clean);
  if (ext === '.srt') {
    return { content: srtToVtt(text), contentType: 'text/vtt; charset=utf-8' };
  }
  return {
    content: text,
    contentType: ext === '.vtt' ? 'text/vtt; charset=utf-8' : 'text/plain; charset=utf-8',
  };
}
