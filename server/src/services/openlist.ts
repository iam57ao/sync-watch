import path from 'node:path';
import { decryptSecret } from '../db/crypto.js';
import { TtlCache } from '../utils/cache.js';
import { isVideoFilename } from './localMedia.js';
import type { OpenListAccountRow } from '../types.js';

export interface OpenListItem {
  name: string;
  size: number;
  is_dir: boolean;
  modified: string;
  type: number;
  thumb?: string;
}

export interface OpenListFileInfo {
  name: string;
  size: number;
  is_dir: boolean;
  raw_url: string;
  sign?: string;
  header?: Record<string, string>;
}

const tokenCache = new TtlCache<string>(24 * 3600 * 1000);
const fileCache = new TtlCache<OpenListFileInfo>(5 * 60 * 1000);
const invalidationListeners = new Set<(accountId: number) => void>();

export function onAccountInvalidated(listener: (accountId: number) => void): () => void {
  invalidationListeners.add(listener);
  return () => invalidationListeners.delete(listener);
}

export function normalizeBaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid OpenList URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('OpenList URL must use http or https');
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function invalidateAccountCache(accountId: number): void {
  tokenCache.delete(String(accountId));
  fileCache.deleteByPrefix(`${accountId}:`);
  for (const listener of invalidationListeners) {
    listener(accountId);
  }
}

async function loginWithPassword(baseUrl: string, username: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`OpenList login HTTP ${res.status}`);
  }
  const json = (await res.json()) as { code: number; message?: string; data?: { token?: string } };
  if (json.code !== 200 || !json.data?.token) {
    throw new Error(json.message || 'OpenList login failed');
  }
  return json.data.token;
}

async function getToken(account: OpenListAccountRow, forceRefresh = false): Promise<string> {
  const secret = decryptSecret(account.secret_encrypted);
  if (account.auth_type === 'token') {
    return secret;
  }

  const key = String(account.id);
  if (forceRefresh) {
    tokenCache.delete(key);
  }

  return tokenCache.getOrLoad(key, async () => {
    if (!account.username) {
      throw new Error('OpenList username is missing');
    }
    const baseUrl = normalizeBaseUrl(account.base_url);
    return loginWithPassword(baseUrl, account.username, secret);
  });
}

async function postOpenList<T>(
  baseUrl: string,
  endpoint: string,
  token: string,
  body: Record<string, unknown>
): Promise<{ httpStatus: number; json: { code: number; message?: string; data?: T } }> {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: token,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });

  const text = await res.text();
  let json: { code: number; message?: string; data?: T };
  try {
    json = JSON.parse(text) as { code: number; message?: string; data?: T };
  } catch {
    throw new Error(`OpenList HTTP ${res.status}`);
  }
  return { httpStatus: res.status, json };
}

async function callOpenList<T>(
  account: OpenListAccountRow,
  endpoint: string,
  body: Record<string, unknown>
): Promise<T> {
  const baseUrl = normalizeBaseUrl(account.base_url);
  const token = await getToken(account, false);
  let { httpStatus, json } = await postOpenList<T>(baseUrl, endpoint, token, body);

  const authFailed = httpStatus === 401 || json.code === 401 || json.code === 403;
  if (authFailed && account.auth_type === 'password') {
    const freshToken = await getToken(account, true);
    ({ httpStatus, json } = await postOpenList<T>(baseUrl, endpoint, freshToken, body));
  }

  if (httpStatus >= 400 && json.code === undefined) {
    throw new Error(`OpenList HTTP ${httpStatus}`);
  }
  if (json.code !== 200 || !json.data) {
    throw new Error(json.message || `OpenList API error (${json.code})`);
  }
  return json.data;
}

export async function listOpenListDir(
  account: OpenListAccountRow,
  dirPath: string,
  page = 1,
  perPage = 200,
  password = '',
  refresh = false
): Promise<{ content: OpenListItem[]; total: number }> {
  const normalizedPath = normalizeOpenListPath(dirPath);
  const data = await callOpenList<{ content?: OpenListItem[] | null; total?: number }>(account, '/api/fs/list', {
    path: normalizedPath,
    password,
    page,
    per_page: perPage,
    refresh,
  });
  return {
    content: Array.isArray(data.content) ? data.content : [],
    total: data.total ?? 0,
  };
}

export async function getOpenListFile(
  account: OpenListAccountRow,
  filePath: string,
  password = ''
): Promise<OpenListFileInfo> {
  const normalizedPath = normalizeOpenListPath(filePath);
  const cacheKey = `${account.id}:${normalizedPath}`;

  return fileCache.getOrLoad(cacheKey, async () => {
    const data = await callOpenList<OpenListFileInfo>(account, '/api/fs/get', {
      path: normalizedPath,
      password,
    });

    const baseUrl = normalizeBaseUrl(account.base_url);
    let rawUrl = data.raw_url;
    if (rawUrl && rawUrl.startsWith('/')) {
      rawUrl = `${baseUrl}${rawUrl}`;
    }
    if (!rawUrl && data.sign) {
      rawUrl = `${baseUrl}/d${normalizedPath}?sign=${encodeURIComponent(data.sign)}`;
    } else if (!rawUrl) {
      rawUrl = `${baseUrl}/d${normalizedPath}`;
    }

    return {
      ...data,
      raw_url: rawUrl,
    };
  });
}

export async function testOpenListAccount(account: OpenListAccountRow): Promise<{ ok: boolean; total: number }> {
  invalidateAccountCache(account.id);
  const res = await listOpenListDir(account, account.root_path || '/', 1, 20);
  return { ok: true, total: res.total };
}

export interface CollectedOpenListVideo {
  path: string;
  title: string;
  size: number;
  folderPath: string;
}

export function normalizeOpenListPath(input: string): string {
  const cleaned = input.trim().replace(/\\/g, '/').replace(/\/+/g, '/');
  if (!cleaned || cleaned === '/') return '/';
  const withLeading = cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
  return withLeading.length > 1 ? withLeading.replace(/\/+$/, '') : withLeading;
}

function joinOpenListPath(dirPath: string, name: string): string {
  return dirPath === '/' ? `/${name}` : `${dirPath}/${name}`;
}

async function listAllOpenListDir(
  account: OpenListAccountRow,
  dirPath: string,
  password: string
): Promise<OpenListItem[]> {
  const perPage = 500;
  const maxPages = 20;
  const first = await listOpenListDir(account, dirPath, 1, perPage, password, false);
  const all = [...first.content];
  let page = 2;
  while (all.length < first.total && first.content.length > 0 && page <= maxPages) {
    const next = await listOpenListDir(account, dirPath, page, perPage, password, false);
    if (next.content.length === 0) break;
    all.push(...next.content);
    page += 1;
  }
  return all;
}

/**
 * Recursively collects supported video files from selected OpenList folders,
 * preserving natural episode ordering and deduplicating paths.
 */
export async function collectOpenListVideos(
  account: OpenListAccountRow,
  folderPaths: string[],
  options?: { password?: string; maxDepth?: number; maxFiles?: number }
): Promise<{ videos: CollectedOpenListVideo[]; truncated: boolean }> {
  const password = options?.password ?? '';
  const maxDepth = options?.maxDepth ?? 5;
  const maxFiles = options?.maxFiles ?? 500;

  const videos: CollectedOpenListVideo[] = [];
  const seenFiles = new Set<string>();
  const seenDirs = new Set<string>();
  let truncated = false;

  const walk = async (dirPath: string, relPrefix: string, depth: number): Promise<void> => {
    if (videos.length >= maxFiles) {
      truncated = true;
      return;
    }
    const normalizedDir = normalizeOpenListPath(dirPath);
    if (seenDirs.has(normalizedDir)) return;
    seenDirs.add(normalizedDir);

    const entries = await listAllOpenListDir(account, normalizedDir, password);
    const files: OpenListItem[] = [];
    const dirs: OpenListItem[] = [];

    for (const entry of entries) {
      if (entry.is_dir) dirs.push(entry);
      else if (isVideoFilename(entry.name)) files.push(entry);
    }

    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    dirs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    for (const file of files) {
      if (videos.length >= maxFiles) {
        truncated = true;
        return;
      }
      const fullPath = joinOpenListPath(normalizedDir, file.name);
      if (seenFiles.has(fullPath)) continue;
      seenFiles.add(fullPath);

      const title = path.posix.basename(file.name, path.posix.extname(file.name)) || file.name;
      videos.push({ path: fullPath, title, size: file.size || 0, folderPath: relPrefix });
    }

    if (depth >= maxDepth) {
      if (dirs.length > 0) truncated = true;
      return;
    }

    for (const dir of dirs) {
      if (videos.length >= maxFiles) {
        truncated = true;
        return;
      }
      const nextDir = joinOpenListPath(normalizedDir, dir.name);
      const nextRel = relPrefix ? `${relPrefix}/${dir.name}` : dir.name;
      await walk(nextDir, nextRel, depth + 1);
    }
  };

  for (const rawPath of folderPaths) {
    if (videos.length >= maxFiles) {
      truncated = true;
      break;
    }
    const normalizedRoot = normalizeOpenListPath(rawPath);
    const rootFolderName = normalizedRoot === '/' ? 'OpenList 根目录' : path.posix.basename(normalizedRoot) || 'OpenList 根目录';
    await walk(normalizedRoot, rootFolderName, 0);
  }

  return { videos, truncated };
}
