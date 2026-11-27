import React, { useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  HardDrive,
  Globe,
  Play,
  Trash2,
  Plus,
  Folder,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
} from 'lucide-react';
import { buildPlaylistFolderView, normalizeFolderPath, parentFolderPath } from '../lib/playlistFolders';
import type { PlaylistItem } from '../types';

interface Props {
  playlist: PlaylistItem[];
  currentItemId: number | null;
  canControl: boolean;
  onSelect: (itemId: number) => void;
  onRemove: (itemId: number) => void;
  onRemoveBatch: (itemIds: number[]) => void;
  onClearAll: () => void;
  onOpenAdd: () => void;
}

export const PlaylistPanel: React.FC<Props> = ({
  playlist,
  currentItemId,
  canControl,
  onSelect,
  onRemove,
  onRemoveBatch,
  onClearAll,
  onOpenAdd,
}) => {
  const [currentFolderPath, setCurrentFolderPath] = useState('');

  const { folders, items } = useMemo(
    () => buildPlaylistFolderView(playlist, currentFolderPath, currentItemId),
    [playlist, currentFolderPath, currentItemId]
  );

  useEffect(() => {
    if (currentFolderPath && folders.length === 0 && items.length === 0) {
      setCurrentFolderPath(parentFolderPath(currentFolderPath));
    }
  }, [currentFolderPath, folders.length, items.length]);

  const activeItem = useMemo(
    () => playlist.find((item) => item.id === currentItemId) ?? null,
    [playlist, currentItemId]
  );
  const activeFolderPath = normalizeFolderPath(activeItem?.meta?.folderPath);
  const showLocateCurrent = Boolean(activeItem && activeFolderPath !== normalizeFolderPath(currentFolderPath));

  const breadcrumbs = currentFolderPath ? currentFolderPath.split('/').filter(Boolean) : [];

  const sourceIcon = (type: PlaylistItem['sourceType']) => {
    if (type === 'openlist') return <Cloud className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400 shrink-0" />;
    if (type === 'local') return <HardDrive className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />;
    return <Globe className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400 shrink-0" />;
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400 truncate">共 {playlist.length} 个片源</span>
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          {showLocateCurrent && (
            <button
              onClick={() => setCurrentFolderPath(activeFolderPath)}
              title="跳转到当前播放视频所在目录"
              className="flex items-center gap-1 rounded-lg border border-pink-400/40 bg-pink-500/10 hover:bg-pink-500/20 px-2 py-1.5 text-[11px] font-medium text-pink-600 dark:text-pink-300 transition"
            >
              <LocateFixed className="w-3 h-3" />
              定位当前
            </button>
          )}
          {canControl && playlist.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm(`确定一键清除片单中的全部 ${playlist.length} 个片源吗？`)) {
                  onClearAll();
                }
              }}
              title="一键清除所有添加的片源"
              className="flex items-center gap-1 rounded-lg border border-red-400/35 bg-red-500/10 hover:bg-red-500/20 px-2 py-1.5 text-[11px] font-medium text-red-600 dark:text-red-300 transition"
            >
              <Trash2 className="w-3 h-3" />
              清空
            </button>
          )}
          {canControl && (
            <button
              onClick={onOpenAdd}
              className="flex items-center gap-1 rounded-lg bg-pink-500 hover:bg-pink-400 px-2.5 py-1.5 text-xs font-medium text-white transition shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              添加片源
            </button>
          )}
        </div>
      </div>

      {currentFolderPath && (
        <div className="px-2.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-950/40 flex items-center gap-1 text-[11px] overflow-x-auto">
          <button
            onClick={() => setCurrentFolderPath(parentFolderPath(currentFolderPath))}
            className="flex items-center gap-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-1 text-slate-600 dark:text-slate-300 hover:border-pink-400 shrink-0 transition"
            title="返回上一级"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            返回
          </button>
          <button
            onClick={() => setCurrentFolderPath('')}
            className="px-1.5 py-0.5 rounded text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 shrink-0"
          >
            全部
          </button>
          {breadcrumbs.map((seg, idx) => {
            const pathToHere = breadcrumbs.slice(0, idx + 1).join('/');
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={pathToHere}>
                <span className="text-slate-400 dark:text-slate-600 shrink-0">/</span>
                <button
                  onClick={() => setCurrentFolderPath(pathToHere)}
                  className={`px-1.5 py-0.5 rounded truncate max-w-[140px] ${
                    isLast
                      ? 'font-medium text-pink-600 dark:text-pink-300'
                      : 'text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300'
                  }`}
                >
                  {seg}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {playlist.length === 0 ? (
          <div className="text-center text-xs text-slate-400 dark:text-slate-500 py-10 px-4">
            播放列表为空{canControl ? '，点击上方「添加片源」导入 OpenList / 本地 / 网页流' : ''}
          </div>
        ) : (
          <>
            {folders.map((folder) => {
              const hasActive = Boolean(folder.activeItem);
              return (
                <div
                  key={`dir:${folder.path}`}
                  onClick={() => setCurrentFolderPath(folder.path)}
                  className={`group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs transition cursor-pointer ${
                    hasActive
                      ? 'bg-pink-500/10 dark:bg-pink-500/15 border border-pink-400/45 text-pink-950 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Folder
                    className={`w-4 h-4 shrink-0 ${
                      hasActive ? 'text-pink-500 dark:text-pink-400' : 'text-amber-500 dark:text-amber-400'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{folder.name}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {folder.itemIds.length} 集
                      {folder.subfolderCount > 0 ? ` · 含 ${folder.subfolderCount} 个子文件夹` : ''}
                      {folder.activeItem ? (
                        <span className="text-pink-600 dark:text-pink-300"> · 播放中: {folder.activeItem.title}</span>
                      ) : (
                        ` · ${folder.addedByName}`
                      )}
                    </div>
                  </div>
                  {canControl && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`确定移除文件夹「${folder.name}」及其中的 ${folder.itemIds.length} 个视频吗？`)) {
                          onRemoveBatch(folder.itemIds);
                        }
                      }}
                      className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 transition"
                      title="移除整个文件夹"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
                </div>
              );
            })}

            {items.map((item, idx) => {
              const active = item.id === currentItemId;
              return (
                <div
                  key={item.id}
                  onClick={() => canControl && onSelect(item.id)}
                  className={`group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs transition ${
                    active
                      ? 'bg-pink-500/15 dark:bg-pink-500/20 border border-pink-400/50 text-pink-950 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-950/40 border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                  } ${canControl ? 'cursor-pointer' : ''}`}
                >
                  <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 w-4 shrink-0">{idx + 1}</span>
                  {active ? (
                    <Play className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400 shrink-0 fill-current" />
                  ) : (
                    sourceIcon(item.sourceType)
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{item.title}</div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {item.sourceType.toUpperCase()} · {item.addedByName}
                    </div>
                  </div>
                  {canControl && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemove(item.id);
                      }}
                      className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1.5 text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 transition"
                      title="移除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
};
