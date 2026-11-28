import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Folder, Plus, ArrowLeft, CheckSquare, Square } from 'lucide-react';
import { apiFetch } from '../../api';

interface LocalEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  isVideo: boolean;
}

function parentDir(p: string): string {
  const clean = p.replace(/\/+$/, '');
  const idx = clean.lastIndexOf('/');
  if (idx <= 0) return '/';
  return clean.slice(0, idx);
}

interface Props {
  roomId: string;
  canAccessLocalMedia: boolean;
  submitting: boolean;
  onSubmittingChange: (loading: boolean) => void;
  onError: (message: string) => void;
  onAdded: () => void;
  onClose: () => void;
}

export const LocalMediaTab: React.FC<Props> = ({
  roomId,
  canAccessLocalMedia,
  submitting,
  onSubmittingChange,
  onError,
  onAdded,
  onClose,
}) => {
  const [localPath, setLocalPath] = useState('/');
  const [localEntries, setLocalEntries] = useState<LocalEntry[]>([]);
  const [localSelected, setLocalSelected] = useState<Set<string>>(new Set());
  const [localLoading, setLocalLoading] = useState(false);

  const requestSeqRef = useRef(0);

  const loadDir = useCallback(
    async (dirPath: string) => {
      const seq = ++requestSeqRef.current;
      setLocalLoading(true);
      onError('');
      setLocalSelected(new Set());
      try {
        const res = await apiFetch<{ currentPath: string; entries: LocalEntry[] }>(
          `/api/local/list?path=${encodeURIComponent(dirPath)}`
        );
        if (seq !== requestSeqRef.current) return;
        setLocalPath(res.currentPath);
        setLocalEntries(res.entries);
      } catch (err) {
        if (seq === requestSeqRef.current) {
          onError((err as Error).message);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLocalLoading(false);
        }
      }
    },
    [onError]
  );

  useEffect(() => {
    if (canAccessLocalMedia) {
      void loadDir('/');
    }
  }, [canAccessLocalMedia, loadDir]);

  const videoEntries = useMemo(() => localEntries.filter((i) => !i.isDir && i.isVideo), [localEntries]);

  const handleSubmit = async () => {
    if (localSelected.size === 0) return;
    onSubmittingChange(true);
    onError('');
    try {
      const paths = Array.from(localSelected);
      const items = paths.map((p) => {
        const name = p.split('/').pop() || p;
        return {
          sourceType: 'local' as const,
          title: name.replace(/\.[^.]+$/, ''),
          sourceRef: p,
        };
      });
      await apiFetch(`/api/rooms/${roomId}/playlist`, {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
      onAdded();
      onClose();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      onSubmittingChange(false);
    }
  };

  if (!canAccessLocalMedia) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        你没有权限浏览服务器本地文件。请联系系统管理员在「管理面板」中为你开启权限。
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void loadDir(parentDir(localPath))}
          disabled={localPath === '/' || localLoading}
          className="h-8 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs transition disabled:opacity-40"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          上级
        </button>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate flex-1">{localPath}</span>
        {videoEntries.length > 0 && (
          <button
            onClick={() => {
              if (localSelected.size === videoEntries.length) {
                setLocalSelected(new Set());
              } else {
                setLocalSelected(new Set(videoEntries.map((v) => v.path)));
              }
            }}
            className="text-xs text-pink-600 dark:text-pink-400 hover:underline"
          >
            {localSelected.size === videoEntries.length ? '取消全选' : '全选本目录视频'}
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 divide-y divide-slate-200 dark:divide-slate-800/60 max-h-72 overflow-y-auto">
        {localEntries.map((entry) => {
          const checked = localSelected.has(entry.path);
          return (
            <div
              key={entry.path}
              onClick={() => {
                if (entry.isDir) {
                  void loadDir(entry.path);
                } else {
                  const next = new Set(localSelected);
                  if (checked) next.delete(entry.path);
                  else next.add(entry.path);
                  setLocalSelected(next);
                }
              }}
              className="flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800/60 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 truncate">
                {entry.isDir ? (
                  <Folder className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                ) : checked ? (
                  <CheckSquare className="w-4 h-4 text-pink-600 dark:text-pink-400 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                )}
                <span className="truncate text-slate-800 dark:text-slate-200">{entry.name}</span>
              </div>
              {!entry.isDir && (
                <span className="text-slate-500 shrink-0 ml-2">{(entry.size / (1024 * 1024)).toFixed(1)} MB</span>
              )}
            </div>
          );
        })}
        {!localLoading && localEntries.length === 0 && (
          <div className="p-6 text-center text-xs text-slate-500">
            `/media` 目录下暂无视频文件（可将该目录挂载到宿主机媒体文件夹）
          </div>
        )}
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={localSelected.size === 0 || submitting}
          className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-xs font-medium text-white shadow-xs active:scale-[0.98] disabled:opacity-40 transition"
        >
          <Plus className="w-4 h-4" />
          加入列表 ({localSelected.size})
        </button>
      </div>
    </div>
  );
};
