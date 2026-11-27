import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { srtToVtt } from '../ffmpeg.js';
import { proxyMediaStream } from '../streamProxy.js';
import {
  extractCustomHeaders,
  parseItemMeta,
  SourceValidationError,
  type MediaSourceStrategy,
  type RawPlaylistItemInput,
  type ResolvedStreamSource,
  type SubtitleTrack,
} from './types.js';
import type { NewPlaylistItemInput } from '../../repositories/playlistRepo.js';
import type { PlaylistItemRow, SafeUser } from '../../types.js';

export const webSourceStrategy: MediaSourceStrategy = {
  type: 'web',

  validateAndNormalize(_user: SafeUser, input: RawPlaylistItemInput): NewPlaylistItemInput {
    let parsed: URL;
    try {
      parsed = new URL(input.sourceRef.trim());
    } catch {
      throw new SourceValidationError(400, 'Invalid web stream URL');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new SourceValidationError(400, 'Web stream URL must use http or https');
    }
    return {
      sourceType: 'web',
      title: input.title.trim(),
      sourceRef: parsed.toString(),
      openlistAccountId: null,
      metaJson: JSON.stringify(input.meta || {}),
    };
  },

  async resolveStreamSource(item: PlaylistItemRow): Promise<ResolvedStreamSource> {
    const meta = parseItemMeta(item.meta_json);
    const headers = extractCustomHeaders(meta);
    const urlPath = item.source_ref.split('?')[0].toLowerCase();
    return {
      input: item.source_ref,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      ext: path.extname(urlPath),
      useProxy: Boolean(meta.useProxy),
    };
  },

  async discoverSubtitles(item: PlaylistItemRow, streamToken: string): Promise<SubtitleTrack[]> {
    const meta = parseItemMeta(item.meta_json);
    if (!meta.subtitleUrl) return [];
    const cleanUrl = meta.subtitleUrl.split('?')[0].toLowerCase();
    const isAss = cleanUrl.endsWith('.ass') || cleanUrl.endsWith('.ssa');
    return [
      {
        id: 'web',
        label: 'External Subtitle',
        format: isAss ? 'ass' : 'vtt',
        url: `/api/media/subtitle/${item.id}/web?st=${encodeURIComponent(streamToken)}`,
      },
    ];
  },

  async streamDirect(req: FastifyRequest, reply: FastifyReply, item: PlaylistItemRow) {
    const resolved = await this.resolveStreamSource(item);
    return proxyMediaStream(req, reply, resolved.input, resolved.headers);
  },

  async fetchSubtitleContent(item: PlaylistItemRow, decodedSubId: string) {
    if (decodedSubId !== 'web') return null;
    const meta = parseItemMeta(item.meta_json);
    if (!meta.subtitleUrl) return null;
    const headers = extractCustomHeaders(meta);
    const res = await fetch(meta.subtitleUrl, {
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch external subtitle: HTTP ${res.status}`);
    }
    const text = await res.text();
    const cleanUrl = meta.subtitleUrl.split('?')[0].toLowerCase();
    if (cleanUrl.endsWith('.srt')) {
      return { content: srtToVtt(text), contentType: 'text/vtt; charset=utf-8' };
    }
    return {
      content: text,
      contentType: cleanUrl.endsWith('.vtt') ? 'text/vtt; charset=utf-8' : 'text/plain; charset=utf-8',
    };
  },
};
