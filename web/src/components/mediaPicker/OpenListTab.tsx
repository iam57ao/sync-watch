import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Folder, Plus, ArrowLeft, CheckSquare, Square, RefreshCw } from 'lucide-react';
import { apiFetch } from '../../api';
import { ToggleSwitch } from '../ToggleSwitch';
import type { OpenListAccount } from '../../types';

interface OpenListEntry {
  name: string;
  size: number;
  is_dir: boolean;
}

const VIDEO_EXTS = ['.mp4', '.mkv', '.webm', '.mov', '.avi', '.flv', '.ts', '.m4v', '.m3u8'];
const isVideoName = (name: string) => VIDEO_EXTS.some((ext) => name.toLowerCase().endsWith(ext));

function parentDir(p: string): string {
  const clean = p.replace(/\/+$/, '');
  const idx = clean.lastIndexOf('/');
  if (idx <= 0) return '/';
  return clean.slice(0, idx);
}

interface Props {
  roomId: string;
  submitting: boolean;
  onSubmittingChange: (loading: boolean) => void;
  onError: (message: string) => void;
  onAdded: () => void;
  onClose: () => void;
}

export const OpenListTab: React.FC<Props> = ({
  roomId,
  submitting,
  onSubmittingChange,
  onError,
  onAdded,
  onClose,
}) => {
  const [accounts, setAccounts] = useState<OpenListAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [olPath, setOlPath] = useState('/');
  const [olItems, setOlItems] = useState<OpenListEntry[]>([]);
  const [olSelected, setOlSelected] = useState<Set<string>>(new Set());
  const [olSelectedDirs, setOlSelectedDirs] = useState<Set<string>>(new Set());
  const [olUseProxy, setOlUseProxy] = useState(true);
  const [olLoading, setOlLoading] = useState(false);

  const requestSeqRef = useRef(0);

  useEffect(() => {
    apiFetch<{ accounts: OpenListAccount[] }>('/api/openlist/accounts')
      .then((res) => {
        setAccounts(res.accounts);
        if (res.accounts.length > 0) {
          setSelectedAccountId(res.accounts[0].id);
          setOlPath(res.accounts[0].rootPath || '/');
        }
      })
      .catch(() => {});
  }, []);

  const loadDir = useCallback(
    async (accId: number, dirPath: string, refresh = false) => {
      const seq = ++requestSeqRef.current;
      setOlLoading(true);
      onError('');
      setOlSelected(new Set());
      setOlSelectedDirs(new Set());
      try {
        const res = await apiFetch<{ path: string; content: OpenListEntry[] }>(`/api/openlist/accounts/${accId}/list`, {
          method: 'POST',
          body: JSON.stringify({ path: dirPath, refresh }),
        });
        if (seq !== requestSeqRef.current) return;
        setOlPath(res.path);
        const sorted = [...res.content].sort((a, b) => {
          if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
          return a.name.localeCompare(b.name, undefined, { numeric: true });
        });
        setOlItems(sorted);
      } catch (err) {
        if (seq === requestSeqRef.current) {
          onError((err as Error).message);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setOlLoading(false);
        }
      }
    },
    [onError]
  );

  useEffect(() => {
    if (selectedAccountId) {
      const acct = accounts.find((a) => a.id === selectedAccountId);
      void loadDir(selectedAccountId, acct?.rootPath || '/');
    }
  }, [selectedAccountId, accounts, loadDir]);

  const dirEntries = useMemo(() => olItems.filter((i) => i.is_dir), [olItems]);
  const videoEntries = useMemo(() => olItems.filter((i) => !i.is_dir && isVideoName(i.name)), [olItems]);

  const handleSubmit = async () => {
    if (!selectedAccountId || (olSelected.size === 0 && olSelectedDirs.size === 0)) return;
    onSubmittingChange(true);
    onError('');
    try {
      const collectedItems: Array<{
        sourceType: 'openlist';
        title: string;
        sourceRef: string;
        openlistAccountId: number;
        meta: { useProxy: boolean; folderPath?: string };
      }> = [];
      const seenRefs = new Set<string>();

      if (olSelectedDirs.size > 0) {
        const res = await apiFetch<{
          videos: Array<{ path: string; title: string; size: number; folderPath: string }>;
          truncated: boolean;
        }>(`/api/openlist/accounts/${selectedAccountId}/collect`, {
          method: 'POST',
          body: JSON.stringify({ paths: Array.from(olSelectedDirs) }),
        });
        for (const video of res.videos) {
          if (seenRefs.has(video.path)) continue;
          seenRefs.add(video.path);
          collectedItems.push({
            sourceType: 'openlist',
            title: video.title,
            sourceRef: video.path,
            openlistAccountId: selectedAccountId,
            meta: { useProxy: olUseProxy, folderPath: video.folderPath },
          });
        }
      }

      for (const name of olSelected) {
        const fullPath = olPath === '/' ? `/${name}` : `${olPath}/${name}`;
        if (seenRefs.has(fullPath)) continue;
        seenRefs.add(fullPath);
        collectedItems.push({
          sourceType: 'openlist',
          title: name.replace(/\.[^.]+$/, ''),
          sourceRef: fullPath,
          openlistAccountId: selectedAccountId,
          meta: { useProxy: olUseProxy },
        });
      }

      if (collectedItems.length === 0) {
        onError('所选文件夹中未找到支持的视频文件');
        return;
      }

      await apiFetch(`/api/rooms/${roomId}/playlist`, {
        method: 'POST',
        body: JSON.stringify({ items: collectedItems }),
      });
      onAdded();
      onClose();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      onSubmittingChange(false);
    }
  };

  if (accounts.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        你尚未绑定 OpenList 账号，请先在「设置 & OpenList」中绑定你的 OpenList。
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={selectedAccountId || ''}
          onChange={(e) => setSelectedAccountId(Number(e.target.value))}
          className="h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 text-xs text-slate-900 dark:text-white max-w-full shadow-2xs focus:outline-none focus:border-pink-400"
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label} ({a.baseUrl})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => selectedAccountId && void loadDir(selectedAccountId, parentDir(olPath))}
          disabled={olPath === '/' || olLoading}
          className="h-8 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs transition disabled:opacity-40"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          上级
        </button>
        <button
          type="button"
          onClick={() => selectedAccountId && void loadDir(selectedAccountId, olPath, true)}
          disabled={olLoading}
          title="刷新当前目录"
          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-2xs transition disabled:opacity-40"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${olLoading ? 'animate-spin' : ''}`} />
        </button>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate flex-1 min-w-[100px]">
          {olPath}
        </span>
        <div className="flex items-center gap-3">
          {dirEntries.length > 0 && (
            <button
              onClick={() => {
                const dirPaths = dirEntries.map((i) => (olPath === '/' ? `/${i.name}` : `${olPath}/${i.name}`));
                if (olSelectedDirs.size === dirPaths.length) {
                  setOlSelectedDirs(new Set());
                } else {
                  setOlSelectedDirs(new Set(dirPaths));
                }
              }}
              className="text-xs text-pink-600 dark:text-pink-400 hover:underline"
            >
              {olSelectedDirs.size === dirEntries.length ? '取消全选文件夹' : '全选文件夹'}
            </button>
          )}
          {videoEntries.length > 0 && (
            <button
              onClick={() => {
                if (olSelected.size === videoEntries.length) {
                  setOlSelected(new Set());
                } else {
                  setOlSelected(new Set(videoEntries.map((v) => v.name)));
                }
              }}
              className="text-xs text-pink-600 dark:text-pink-400 hover:underline"
            >
              {olSelected.size === videoEntries.length ? '取消全选视频' : '全选本目录视频'}
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 divide-y divide-slate-200 dark:divide-slate-800/60 max-h-72 overflow-y-auto">
        {olItems.map((item) => {
          const isVid = !item.is_dir && isVideoName(item.name);
          const fullItemPath = olPath === '/' ? `/${item.name}` : `${olPath}/${item.name}`;
          const checked = item.is_dir ? olSelectedDirs.has(fullItemPath) : olSelected.has(item.name);
          if (!item.is_dir && !isVid) return null;
          return (
            <div
              key={item.name}
              onClick={() => {
                if (item.is_dir && selectedAccountId) {
                  void loadDir(selectedAccountId, fullItemPath);
                } else if (isVid) {
                  const next = new Set(olSelected);
                  if (checked) next.delete(item.name);
                  else next.add(item.name);
                  setOlSelected(next);
                }
              }}
              className={`flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 cursor-pointer ${
                item.is_dir && checked ? 'bg-pink-500/5 dark:bg-pink-500/10' : ''
              }`}
            >
              <div className="flex items-center gap-2.5 truncate">
                {item.is_dir ? (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = new Set(olSelectedDirs);
                        if (checked) next.delete(fullItemPath);
                        else next.add(fullItemPath);
                        setOlSelectedDirs(next);
                      }}
                      title={checked ? '取消选择该文件夹' : '选择整个文件夹导入'}
                      className="p-0.5 -m-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/60 shrink-0"
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                      )}
                    </button>
                    <Folder className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                  </>
                ) : checked ? (
                  <CheckSquare className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                )}
                <span className="truncate text-slate-800 dark:text-slate-200">{item.name}</span>
              </div>
              {item.is_dir ? (
                <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0 ml-2">打开 ›</span>
              ) : (
                <span className="text-slate-500 shrink-0 ml-2">{(item.size / (1024 * 1024)).toFixed(1)} MB</span>
              )}
            </div>
          );
        })}
        {!olLoading && olItems.length === 0 && <div className="p-6 text-center text-xs text-slate-500">目录为空</div>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div
          onClick={() => setOlUseProxy((v) => !v)}
          className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none"
        >
          <ToggleSwitch checked={olUseProxy} onChange={setOlUseProxy} size="sm" ariaLabel="启用 OpenList 代理" />
          <span>通过服务端代理中转视频流（防跨域/防盗链）</span>
        </div>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={(olSelected.size === 0 && olSelectedDirs.size === 0) || submitting}
          className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-xs font-medium text-white shadow-xs active:scale-[0.98] disabled:opacity-40 ml-auto transition"
        >
          <Plus className="w-4 h-4" />
          {submitting ? (olSelectedDirs.size > 0 ? '扫描导入中...' : '导入中...') : `加入列表 (${olSelected.size + olSelectedDirs.size})`}
        </button>
      </div>
    </div>
  );
};
