import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const VIDEO_EXTS = new Set(['.mp4', '.mkv', '.webm', '.mov', '.avi', '.flv', '.ts', '.m4v', '.m3u8']);
const SUBTITLE_EXTS = new Set(['.srt', '.vtt', '.ass', '.ssa']);

export interface LocalMediaEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  modified: string;
  isVideo: boolean;
}

export interface LocalSubtitleMatch {
  name: string;
  path: string;
  format: 'srt' | 'vtt' | 'ass';
}

function getRealMediaRoot(): string {
  fs.mkdirSync(config.mediaDir, { recursive: true });
  return fs.realpathSync(config.mediaDir);
}

export function resolveSafeMediaPath(relPath: string): { absPath: string; relPath: string } {
  const realRoot = getRealMediaRoot();
  const cleaned = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (cleaned.includes('\0')) {
    throw new Error('Invalid path');
  }
  const candidate = path.resolve(realRoot, cleaned);
  if (candidate !== realRoot && !candidate.startsWith(realRoot + path.sep)) {
    throw new Error('Access denied: path traversal');
  }
  if (!fs.existsSync(candidate)) {
    throw new Error('Path not found');
  }
  const realCandidate = fs.realpathSync(candidate);
  if (realCandidate !== realRoot && !realCandidate.startsWith(realRoot + path.sep)) {
    throw new Error('Access denied: symlink escape');
  }
  const rel = path.relative(realRoot, realCandidate).replace(/\\/g, '/');
  return { absPath: realCandidate, relPath: rel ? `/${rel}` : '/' };
}

export function isVideoFilename(name: string): boolean {
  return VIDEO_EXTS.has(path.extname(name).toLowerCase());
}

export function isSubtitleFilename(name: string): boolean {
  return SUBTITLE_EXTS.has(path.extname(name).toLowerCase());
}

export function listLocalDirectory(relPath: string): { currentPath: string; entries: LocalMediaEntry[] } {
  const { absPath, relPath: safeRel } = resolveSafeMediaPath(relPath);
  const stat = fs.statSync(absPath);
  if (!stat.isDirectory()) {
    throw new Error('Target is not a directory');
  }

  const items = fs.readdirSync(absPath, { withFileTypes: true });
  const entries: LocalMediaEntry[] = [];

  for (const item of items) {
    if (item.name.startsWith('.')) continue;
    const itemAbs = path.join(absPath, item.name);
    let itemStat: fs.Stats;
    try {
      itemStat = fs.statSync(itemAbs);
    } catch {
      continue;
    }
    const isDir = itemStat.isDirectory();
    const isVideo = !isDir && isVideoFilename(item.name);
    if (!isDir && !isVideo) continue;

    const childRel = safeRel === '/' ? `/${item.name}` : `${safeRel}/${item.name}`;
    entries.push({
      name: item.name,
      path: childRel,
      isDir,
      size: isDir ? 0 : itemStat.size,
      modified: itemStat.mtime.toISOString(),
      isVideo,
    });
  }

  entries.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });

  return { currentPath: safeRel, entries };
}

export function findLocalSubtitles(relVideoPath: string): LocalSubtitleMatch[] {
  try {
    const { absPath, relPath } = resolveSafeMediaPath(relVideoPath);
    const dirAbs = path.dirname(absPath);
    const dirRel = path.posix.dirname(relPath);
    const videoBase = path.basename(absPath, path.extname(absPath)).toLowerCase();

    const files = fs.readdirSync(dirAbs, { withFileTypes: true });
    const matches: LocalSubtitleMatch[] = [];
    for (const entry of files) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!SUBTITLE_EXTS.has(ext)) continue;
      const stem = path.basename(entry.name, ext).toLowerCase();
      if (stem === videoBase || stem.startsWith(`${videoBase}.`) || stem.startsWith(`${videoBase}_`)) {
        const subRel = dirRel === '/' ? `/${entry.name}` : `${dirRel}/${entry.name}`;
        const fmt: 'srt' | 'vtt' | 'ass' = ext === '.srt' ? 'srt' : ext === '.vtt' ? 'vtt' : 'ass';
        matches.push({ name: entry.name, path: subRel, format: fmt });
      }
    }
    return matches;
  } catch {
    return [];
  }
}
