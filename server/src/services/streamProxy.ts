import { Readable } from 'node:stream';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { signProxyToken } from '../db/crypto.js';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function rewriteM3u8Content(content: string, playlistUrl: string, customHeaders?: Record<string, string>): string {
  const lines = content.split(/\r?\n/);
  const rewritten = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    if (trimmed.startsWith('#')) {
      return line.replace(/URI="([^"]+)"/gi, (_match, rawUri: string) => {
        try {
          const resolved = new URL(rawUri, playlistUrl).toString();
          const pt = signProxyToken(resolved, customHeaders);
          return `URI="/api/media/proxy?pt=${encodeURIComponent(pt)}"`;
        } catch {
          return `URI="${rawUri}"`;
        }
      });
    }

    try {
      const resolved = new URL(trimmed, playlistUrl).toString();
      const pt = signProxyToken(resolved, customHeaders);
      return `/api/media/proxy?pt=${encodeURIComponent(pt)}`;
    } catch {
      return line;
    }
  });

  return rewritten.join('\n');
}

export async function proxyMediaStream(
  req: FastifyRequest,
  reply: FastifyReply,
  targetUrl: string,
  customHeaders?: Record<string, string>
) {
  const outgoingHeaders: Record<string, string> = {};
  if (customHeaders) {
    for (const [k, v] of Object.entries(customHeaders)) {
      if (v) outgoingHeaders[k] = v;
    }
  }
  if (req.headers.range) {
    outgoingHeaders['Range'] = req.headers.range;
  }
  if (!outgoingHeaders['User-Agent']) {
    outgoingHeaders['User-Agent'] = DEFAULT_UA;
  }

  const abortController = new AbortController();
  const onClientAbort = () => abortController.abort();
  req.raw.on('close', onClientAbort);
  let streamHandedOff = false;

  try {
    const upstream = await fetch(targetUrl, {
      method: 'GET',
      headers: outgoingHeaders,
      redirect: 'follow',
      signal: abortController.signal,
    });

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const finalUrl = upstream.url || targetUrl;
    const isM3u8 =
      contentType.includes('mpegurl') || finalUrl.split('?')[0].toLowerCase().endsWith('.m3u8');

    if (isM3u8 && upstream.ok) {
      const text = await upstream.text();
      if (text.trimStart().startsWith('#EXTM3U')) {
        const body = rewriteM3u8Content(text, finalUrl, customHeaders);
        return reply
          .code(200)
          .header('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8')
          .header('Cache-Control', 'no-cache')
          .send(body);
      }
      return reply.code(upstream.status).header('Content-Type', contentType).send(text);
    }

    reply.code(upstream.status);
    reply.header('Content-Type', contentType);
    const passthroughHeaders = ['content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified'];
    for (const h of passthroughHeaders) {
      const val = upstream.headers.get(h);
      if (val) reply.header(h, val);
    }
    if (!upstream.headers.get('accept-ranges')) {
      reply.header('Accept-Ranges', 'bytes');
    }

    if (!upstream.body) {
      return reply.send();
    }

    const nodeStream = Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream);
    const onResponseClose = () => {
      if (!reply.raw.writableEnded) {
        abortController.abort();
        nodeStream.destroy();
      }
    };
    const cleanupStreamListeners = () => {
      reply.raw.off('close', onResponseClose);
    };

    reply.raw.once('close', onResponseClose);
    nodeStream.once('end', cleanupStreamListeners);
    nodeStream.once('close', cleanupStreamListeners);
    nodeStream.on('error', () => {
      cleanupStreamListeners();
      abortController.abort();
    });

    streamHandedOff = true;
    return reply.send(nodeStream);
  } catch (err) {
    if (abortController.signal.aborted) {
      return reply;
    }
    throw err;
  } finally {
    req.raw.off('close', onClientAbort);
    if (!streamHandedOff && abortController.signal.aborted) {
      // Upstream already aborted before response handoff
    }
  }
}
