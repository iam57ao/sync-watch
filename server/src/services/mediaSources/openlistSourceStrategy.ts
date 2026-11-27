import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { openlistRepo as olRepo } from '../../repositories/openlistRepo.js';
import type { NewPlaylistItemInput as NewItemInput } from '../../repositories/playlistRepo.js';
import { getOpenListFile, listOpenListDir, onAccountInvalidated, type OpenListItem } from '../openlist.js';
import { srtToVtt } from '../ffmpeg.js';
import { proxyMediaStream } from '../streamProxy.js';
import { TtlCache } from '../../utils/cache.js';
import {
  extractCustomHeaders,
  parseItemMeta,
  SourceValidationError,
  type MediaSourceStrategy,
  type RawPlaylistItemInput,
  type ResolvedStreamSource,
  type SubtitleTrack,
} from './types.js';
import type { OpenListAccountRow, PlaylistItemRow, SafeUser } from '../../types.js';

const dirListCache = new TtlCache<OpenListItem[]>(2 * 60 * 1000);
onAccountInvalidated((accountId) => {
  dirListCache.deleteByPrefix(`${accountId}:`);
});

function getAccountOrThrow(accountId: number | null): OpenListAccountRow {
  if (!accountId) {
    throw new Error('OpenList account for this item was removed');
  }
  const account = olRepo.findById(accountId);
  if (!account) {
    throw new Error('OpenList account no longer exists');
  }
  return account;
}

export const openlistSourceStrategy: MediaSourceStrategy = {
  type: 'openlist',

  validateAndNormalize(user: SafeUser, input: RawPlaylistItemInput): NewItemInput {
    const acctId = Number(input.openlistAccountId);
    const acct = olRepo.findByIdForUser(acctId, user.id);
    if (!acct) {
      throw new SourceValidationError(403, 'Invalid or unauthorized OpenList account');
    }
    return {
      sourceType: 'openlist',
      title: input.title.trim(),
      sourceRef: '/' + input.sourceRef.trim().replace(/^\/+/, ''),
      openlistAccountId: acct.id,
      metaJson: JSON.stringify(input.meta || {}),
    };
  },

  async resolveStreamSource(item: PlaylistItemRow): Promise<ResolvedStreamSource> {
    const meta = parseItemMeta(item.meta_json);
    const headers = extractCustomHeaders(meta);
    const account = getAccountOrThrow(item.openlist_account_id);
    const fileInfo = await getOpenListFile(account, item.source_ref, meta.password || '');
    const mergedHeaders = { ...(fileInfo.header || {}), ...headers };
    return {
      input: fileInfo.raw_url,
      headers: Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined,
      ext: path.extname(item.source_ref).toLowerCase(),
      useProxy: meta.useProxy !== false,
    };
  },

  async discoverSubtitles(item: PlaylistItemRow, streamToken: string): Promise<SubtitleTrack[]> {
    if (!item.openlist_account_id) return [];
    const subtitles: SubtitleTrack[] = [];
    try {
      const acct = olRepo.findById(item.openlist_account_id);
      if (!acct) return [];
      const meta = parseItemMeta(item.meta_json);
      const parentDir = path.posix.dirname(item.source_ref);
      const videoStem = path.posix.basename(item.source_ref, path.posix.extname(item.source_ref)).toLowerCase();
      const cacheKey = `${acct.id}:${parentDir}`;

      const entries = await dirListCache.getOrLoad(cacheKey, async () => {
        const res = await listOpenListDir(acct, parentDir, 1, 200, meta.password || '');
        return res.content;
      });

      for (const entry of entries) {
        if (entry.is_dir) continue;
        const ext = path.posix.extname(entry.name).toLowerCase();
        if (!['.srt', '.vtt', '.ass', '.ssa'].includes(ext)) continue;
        const stem = path.posix.basename(entry.name, ext).toLowerCase();
        if (stem === videoStem || stem.startsWith(`${videoStem}.`) || stem.startsWith(`${videoStem}_`)) {
          const fullSubPath = parentDir === '/' ? `/${entry.name}` : `${parentDir}/${entry.name}`;
          const id = `ol:${Buffer.from(fullSubPath).toString('base64url')}`;
          subtitles.push({
            id,
            label: entry.name,
            format: ext === '.ass' || ext === '.ssa' ? 'ass' : 'vtt',
            url: `/api/media/subtitle/${item.id}/${encodeURIComponent(id)}?st=${encodeURIComponent(streamToken)}`,
          });
        }
      }
    } catch {
      // Best-effort subtitle lookup
    }
    return subtitles;
  },

  async streamDirect(req: FastifyRequest, reply: FastifyReply, item: PlaylistItemRow) {
    const resolved = await this.resolveStreamSource(item);
    return proxyMediaStream(req, reply, resolved.input, resolved.headers);
  },

  async fetchSubtitleContent(item: PlaylistItemRow, decodedSubId: string) {
    if (!decodedSubId.startsWith('ol:')) return null;
    const olPath = Buffer.from(decodedSubId.slice(3), 'base64url').toString('utf8');
    const acct = getAccountOrThrow(item.openlist_account_id);
    const meta = parseItemMeta(item.meta_json);
    const fileInfo = await getOpenListFile(acct, olPath, meta.password || '');
    const res = await fetch(fileInfo.raw_url, {
      headers: fileInfo.header || {},
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch OpenList subtitle: HTTP ${res.status}`);
    }
    const text = await res.text();
    const ext = path.posix.extname(olPath).toLowerCase();
    if (ext === '.srt') {
      return { content: srtToVtt(text), contentType: 'text/vtt; charset=utf-8' };
    }
    return {
      content: text,
      contentType: ext === '.vtt' ? 'text/vtt; charset=utf-8' : 'text/plain; charset=utf-8',
    };
  },
};
