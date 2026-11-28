import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { config } from '../config.js';
import { pruneAllCaches, TtlCache } from '../utils/cache.js';

export interface EmbeddedSubtitleInfo {
  index: number;
  codec: string;
  language?: string;
  title?: string;
  format: 'ass' | 'vtt';
}

export interface ProbeResult {
  formatName: string;
  duration: number;
  videoCodec: string | null;
  audioCodec: string | null;
  needsRemux: boolean;
  needsVideoTranscode: boolean;
  embeddedSubtitles: EmbeddedSubtitleInfo[];
}

const BROWSER_SAFE_AUDIO = new Set(['aac', 'mp3', 'opus', 'vorbis', 'mp4a']);
const BROWSER_SAFE_VIDEO_FOR_HLS = new Set(['h264', 'avc1', 'hevc', 'h265']);
const DIRECT_SAFE_CONTAINERS = new Set(['mov,mp4,m4a,3gp,3g2,mj2', 'webm', 'ogg']);

const probeCache = new TtlCache<ProbeResult>(10 * 60 * 1000);
const activeRemuxes = new Map<string, Promise<string>>();
const activeSubExtractions = new Map<string, Promise<string>>();
const remuxProcesses = new Map<string, ChildProcess>();
const groupActiveKey = new Map<string, string>();

function isRemoteInput(input: string): boolean {
  return input.startsWith('http://') || input.startsWith('https://');
}

function formatHeadersArg(headers?: Record<string, string>): string | null {
  if (!headers) return null;
  const lines = Object.entries(headers)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}: ${v}`);
  return lines.length > 0 ? lines.join('\r\n') + '\r\n' : null;
}

function buildRemoteInputFlags(input: string, headers?: Record<string, string>): string[] {
  if (!isRemoteInput(input)) return [];
  const flags = ['-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5'];
  const headerStr = formatHeadersArg(headers);
  if (headerStr) {
    flags.push('-headers', headerStr);
  }
  return flags;
}

export async function probeMedia(
  input: string,
  headers?: Record<string, string>,
  cacheKey?: string
): Promise<ProbeResult> {
  const loader = async (): Promise<ProbeResult> => {
    const args: string[] = ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams'];
    if (isRemoteInput(input)) {
      args.push('-analyzeduration', '3000000', '-probesize', '5000000');
      const headerStr = formatHeadersArg(headers);
      if (headerStr) {
        args.push('-headers', headerStr);
      }
    }
    args.push(input);

    const raw = await new Promise<string>((resolve, reject) => {
      const proc = spawn('ffprobe', args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      const timer = setTimeout(() => {
        proc.kill('SIGKILL');
        reject(new Error('ffprobe timed out'));
      }, 20000);

      proc.stdout.on('data', (d) => {
        stdout += d.toString();
      });
      proc.stderr.on('data', (d) => {
        stderr += d.toString();
      });
      proc.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      proc.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0 && stdout) {
          resolve(stdout);
        } else {
          reject(new Error(stderr || `ffprobe exited with ${code}`));
        }
      });
    });

    const parsed = JSON.parse(raw) as {
      format?: { format_name?: string; duration?: string };
      streams?: Array<{
        index: number;
        codec_type?: string;
        codec_name?: string;
        tags?: { language?: string; title?: string };
      }>;
    };

    const formatName = (parsed.format?.format_name || '').toLowerCase();
    const duration = Number(parsed.format?.duration || 0) || 0;
    const streams = parsed.streams || [];

    const videoStream = streams.find((s) => s.codec_type === 'video');
    const audioStream = streams.find((s) => s.codec_type === 'audio');
    const videoCodec = videoStream?.codec_name?.toLowerCase() || null;
    const audioCodec = audioStream?.codec_name?.toLowerCase() || null;

    const isDirectContainer = DIRECT_SAFE_CONTAINERS.has(formatName);
    const audioOk = !audioCodec || BROWSER_SAFE_AUDIO.has(audioCodec);
    const videoDirectOk =
      !videoCodec ||
      videoCodec === 'h264' ||
      videoCodec === 'hevc' ||
      videoCodec === 'h265' ||
      videoCodec === 'vp8' ||
      videoCodec === 'vp9' ||
      videoCodec === 'av1';
    const needsRemux = !isDirectContainer || !audioOk || !videoDirectOk;
    const needsVideoTranscode = Boolean(videoCodec && !BROWSER_SAFE_VIDEO_FOR_HLS.has(videoCodec));

    const embeddedSubtitles: EmbeddedSubtitleInfo[] = [];
    for (const s of streams) {
      if (s.codec_type !== 'subtitle') continue;
      const codec = (s.codec_name || '').toLowerCase();
      if (
        codec === 'ass' ||
        codec === 'ssa' ||
        codec === 'subrip' ||
        codec === 'srt' ||
        codec === 'webvtt' ||
        codec === 'mov_text'
      ) {
        embeddedSubtitles.push({
          index: s.index,
          codec,
          language: s.tags?.language,
          title: s.tags?.title,
          format: codec === 'ass' || codec === 'ssa' ? 'ass' : 'vtt',
        });
      }
    }

    return {
      formatName,
      duration,
      videoCodec,
      audioCodec,
      needsRemux,
      needsVideoTranscode,
      embeddedSubtitles,
    };
  };

  if (cacheKey) {
    return probeCache.getOrLoad(cacheKey, loader);
  }
  return loader();
}

function isRemuxDirReusable(cacheKey: string, outDir: string): boolean {
  const playlistPath = path.join(outDir, 'index.m3u8');
  if (!fs.existsSync(playlistPath) || !fs.existsSync(path.join(outDir, 'seg000.ts'))) {
    return false;
  }
  if (remuxProcesses.has(cacheKey)) {
    return true;
  }
  try {
    const content = fs.readFileSync(playlistPath, 'utf-8');
    return content.includes('#EXT-X-ENDLIST');
  } catch {
    return false;
  }
}

function touchDir(dirPath: string): void {
  const now = new Date();
  try {
    fs.utimesSync(dirPath, now, now);
  } catch {
    // ignore
  }
}

export function getReusableRemuxDir(cacheKey: string): string | null {
  const outDir = path.join(config.cacheDir, cacheKey);
  if (!isRemuxDirReusable(cacheKey, outDir)) {
    return null;
  }
  touchDir(outDir);
  return outDir;
}

export async function ensureHlsRemux(
  cacheKey: string,
  input: string,
  options: {
    headers?: Record<string, string>;
    forceTranscode?: boolean;
    needsVideoTranscode?: boolean;
    startSec?: number;
    groupKey?: string;
  } = {}
): Promise<string> {
  const outDir = path.join(config.cacheDir, cacheKey);
  const playlistPath = path.join(outDir, 'index.m3u8');

  const reusable = getReusableRemuxDir(cacheKey);
  if (reusable) {
    return reusable;
  }

  const existing = activeRemuxes.get(cacheKey);
  if (existing) {
    return existing;
  }

  const job = (async () => {
    if (options.groupKey) {
      const prevKey = groupActiveKey.get(options.groupKey);
      if (prevKey && prevKey !== cacheKey) {
        const prevProc = remuxProcesses.get(prevKey);
        if (prevProc) {
          try {
            prevProc.kill('SIGTERM');
          } catch {
            // ignore
          }
          remuxProcesses.delete(prevKey);
        }
      }
      groupActiveKey.set(options.groupKey, cacheKey);
    }

    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });

    const args: string[] = ['-nostdin', '-y', ...buildRemoteInputFlags(input, options.headers)];
    if (options.startSec && options.startSec > 0) {
      args.push('-ss', String(options.startSec));
    }
    args.push('-i', input);
    if (options.startSec && options.startSec > 0) {
      args.push('-avoid_negative_ts', 'make_zero');
    }

    if (options.forceTranscode || options.needsVideoTranscode) {
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p');
    } else {
      args.push('-c:v', 'copy');
    }

    args.push(
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ac',
      '2',
      '-sn',
      '-f',
      'hls',
      '-hls_time',
      '4',
      '-hls_list_size',
      '0',
      '-hls_playlist_type',
      'event',
      '-hls_flags',
      'independent_segments',
      '-hls_segment_filename',
      path.join(outDir, 'seg%03d.ts'),
      playlistPath
    );

    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    remuxProcesses.set(cacheKey, proc);

    let stderrLog = '';
    proc.stderr.on('data', (chunk) => {
      stderrLog = (stderrLog + chunk.toString()).slice(-4000);
    });

    let exited = false;
    let exitCode: number | null = null;
    let spawnErr: Error | null = null;
    const clearTrackers = () => {
      remuxProcesses.delete(cacheKey);
      if (options.groupKey && groupActiveKey.get(options.groupKey) === cacheKey) {
        groupActiveKey.delete(options.groupKey);
      }
    };
    proc.on('error', (err) => {
      exited = true;
      spawnErr = err;
      clearTrackers();
    });
    proc.on('close', (code) => {
      exited = true;
      exitCode = code;
      clearTrackers();
    });

    const deadline = Date.now() + 25000;
    while (Date.now() < deadline) {
      const hasPlaylist = fs.existsSync(playlistPath);
      const hasSegment = fs.existsSync(path.join(outDir, 'seg000.ts'));
      if (hasPlaylist && hasSegment) {
        return outDir;
      }
      if (spawnErr) {
        fs.rmSync(outDir, { recursive: true, force: true });
        throw spawnErr;
      }
      if (exited) {
        if (hasPlaylist) return outDir;
        fs.rmSync(outDir, { recursive: true, force: true });
        throw new Error(`FFmpeg remux failed (code ${exitCode}): ${stderrLog}`);
      }
      await new Promise((r) => setTimeout(r, 250));
    }

    if (fs.existsSync(playlistPath)) {
      return outDir;
    }
    proc.kill('SIGKILL');
    fs.rmSync(outDir, { recursive: true, force: true });
    throw new Error(`FFmpeg remux timed out waiting for first segment: ${stderrLog}`);
  })();

  activeRemuxes.set(cacheKey, job);
  try {
    return await job;
  } finally {
    activeRemuxes.delete(cacheKey);
  }
}

export function getCachedSubtitlePath(
  cacheKey: string,
  streamIndex: number,
  targetFormat: 'ass' | 'vtt'
): string | null {
  const subKey = `${cacheKey}_s${streamIndex}.${targetFormat}`;
  const outPath = path.join(config.subCacheDir, subKey);
  try {
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
      return outPath;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function extractEmbeddedSubtitle(
  cacheKey: string,
  input: string,
  streamIndex: number,
  targetFormat: 'ass' | 'vtt',
  headers?: Record<string, string>
): Promise<string> {
  fs.mkdirSync(config.subCacheDir, { recursive: true });
  const subKey = `${cacheKey}_s${streamIndex}.${targetFormat}`;
  const cached = getCachedSubtitlePath(cacheKey, streamIndex, targetFormat);
  if (cached) {
    return cached;
  }
  const outPath = path.join(config.subCacheDir, subKey);

  const inflight = activeSubExtractions.get(subKey);
  if (inflight) {
    return inflight;
  }

  const tmpPath = `${outPath}.tmp`;
  const args: string[] = [
    '-nostdin',
    '-y',
    ...buildRemoteInputFlags(input, headers),
    '-i',
    input,
    '-map',
    `0:${streamIndex}`,
    '-f',
    targetFormat === 'ass' ? 'ass' : 'webvtt',
    tmpPath,
  ];

  const job = (async () => {
    try {
      await new Promise<void>((resolve, reject) => {
        const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';
        const timer = setTimeout(() => {
          proc.kill('SIGKILL');
          reject(new Error('Subtitle extraction timed out'));
        }, 30000);
        proc.stderr.on('data', (d) => {
          stderr = (stderr + d.toString()).slice(-2000);
        });
        proc.on('error', (err) => {
          clearTimeout(timer);
          reject(err);
        });
        proc.on('close', (code) => {
          clearTimeout(timer);
          if (code === 0 && fs.existsSync(tmpPath)) {
            resolve();
          } else {
            reject(new Error(stderr || `ffmpeg subtitle exit ${code}`));
          }
        });
      });
      fs.renameSync(tmpPath, outPath);
      return outPath;
    } catch (err) {
      fs.rmSync(tmpPath, { force: true });
      throw err;
    } finally {
      activeSubExtractions.delete(subKey);
    }
  })();

  activeSubExtractions.set(subKey, job);
  return job;
}

export function srtToVtt(srtText: string): string {
  const cleaned = srtText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const converted = cleaned.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return `WEBVTT\n\n${converted.trim()}\n`;
}

function cleanOldEntries(dirPath: string, maxAgeMs: number, skipNames?: Set<string>) {
  if (!fs.existsSync(dirPath)) return;
  const now = Date.now();
  for (const entry of fs.readdirSync(dirPath)) {
    if (skipNames?.has(entry)) continue;
    const full = path.join(dirPath, entry);
    try {
      const stat = fs.statSync(full);
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.rmSync(full, { recursive: true, force: true });
      }
    } catch {
      // ignore
    }
  }
}

export function startCacheCleaner(): void {
  const maxAgeMs = 12 * 3600 * 1000;
  setInterval(() => {
    try {
      const activeKeys = new Set(remuxProcesses.keys());
      cleanOldEntries(config.cacheDir, maxAgeMs, activeKeys);
      cleanOldEntries(config.subCacheDir, maxAgeMs);
      pruneAllCaches();
    } catch {
      // ignore
    }
  }, 30 * 60 * 1000).unref();
}

export function shutdownFfmpegProcesses(): void {
  for (const proc of remuxProcesses.values()) {
    try {
      proc.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
  remuxProcesses.clear();
  groupActiveKey.clear();
}
