import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Lock, Users, Play, RefreshCw, Crown, Shield, Search, X, AlertCircle, Check } from 'lucide-react';
import { apiFetch } from '../api';
import { Modal } from '../components/ui/Modal';
import { PasswordInput } from '../components/ui/PasswordInput';
import { useRefreshFeedback } from '../hooks/useRefreshFeedback';
import type { RoomSummary, User } from '../types';

interface Props {
  user: User;
  onEnterRoom: (roomId: string, password?: string) => Promise<void>;
  pendingRoomId?: string | null;
  onPendingRoomHandled?: () => void;
  bannerNotice?: string;
  onDismissNotice?: () => void;
}

export const LobbyPage: React.FC<Props> = ({
  user,
  onEnterRoom,
  pendingRoomId,
  onPendingRoomHandled,
  bannerNotice,
  onDismissNotice,
}) => {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [controlMode, setControlMode] = useState<'all' | 'host_only'>('all');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [joinTarget, setJoinTarget] = useState<RoomSummary | null>(null);
  const [joinPassword, setJoinPassword] = useState('');
  const [joinError, setJoinError] = useState('');

  const fetchRooms = useCallback(async (manual: boolean) => {
    if (manual) setJoinError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ rooms: RoomSummary[] }>('/api/rooms');
      setRooms(res.rooms);
      return true;
    } catch (err) {
      setJoinError((err as Error).message);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const { refreshing, justRefreshed, run: loadRooms } = useRefreshFeedback(fetchRooms);

  useEffect(() => {
    void loadRooms(false);
  }, [loadRooms]);

  useEffect(() => {
    if (!pendingRoomId || loading) return;
    const target = rooms.find((r) => r.id === pendingRoomId);
    onPendingRoomHandled?.();
    if (target) {
      void handleJoinClick(target);
    } else {
      setJoinError(`邀请的房间 #${pendingRoomId} 不存在或已解散`);
    }
  }, [pendingRoomId, loading, rooms]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, '');
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (r.currentTitle && r.currentTitle.toLowerCase().includes(q))
    );
  }, [rooms, search]);

  const trimmedRoomQuery = search.trim().replace(/^#/, '');
  const canQuickJoinById =
    /^[a-zA-Z0-9]{4,16}$/.test(trimmedRoomQuery) &&
    !rooms.some((r) => r.id.toLowerCase() === trimmedRoomQuery.toLowerCase());

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setCreating(true);
    setCreateError('');
    try {
      const res = await apiFetch<{ room: { id: string } }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({
          name: roomName.trim(),
          password: roomPassword.trim() || undefined,
          controlMode,
        }),
      });
      setShowCreate(false);
      setRoomName('');
      setRoomPassword('');
      await onEnterRoom(res.room.id, roomPassword.trim() || undefined);
    } catch (err) {
      setCreateError((err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const handleJoinClick = async (room: RoomSummary) => {
    setJoinError('');
    if (room.hasPassword && user.role !== 'admin' && room.hostId !== user.id) {
      setJoinTarget(room);
      setJoinPassword('');
      return;
    }
    try {
      await onEnterRoom(room.id);
    } catch (err) {
      setJoinError((err as Error).message);
    }
  };

  const handleJoinWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinTarget) return;
    setJoinError('');
    try {
      await onEnterRoom(joinTarget.id, joinPassword);
      setJoinTarget(null);
    } catch (err) {
      setJoinError((err as Error).message);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5 sm:mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">放映大厅</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            加入好友的放映室，或创建房间一起同步观影
          </p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadRooms(true)}
            className={`flex-1 sm:flex-none sm:min-w-[88px] h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium shadow-2xs transition ${
              refreshing
                ? 'border-pink-400/50 bg-pink-500/5 dark:bg-pink-500/10 text-pink-600 dark:text-pink-300 cursor-wait'
                : justRefreshed
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98]'
            }`}
          >
            {justRefreshed && !refreshing ? (
              <Check className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
            ) : (
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  refreshing || loading ? 'animate-spin text-pink-500 dark:text-pink-400' : ''
                }`}
              />
            )}
            <span>{refreshing ? '刷新中' : justRefreshed ? '已刷新' : '刷新'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError('');
              setShowCreate(true);
            }}
            className="flex-1 sm:flex-none h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-3.5 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition"
          >
            <Plus className="w-4 h-4" />
            <span>创建房间</span>
          </button>
        </div>
      </div>

      {bannerNotice && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
            <span>{bannerNotice}</span>
          </div>
          {onDismissNotice && (
            <button onClick={onDismissNotice} aria-label="关闭提示" className="p-0.5 hover:opacity-75">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {joinError && !joinTarget && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
          {joinError}
        </div>
      )}

      {rooms.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索房间名、房主、正在播放或房间号..."
              className="w-full h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 pl-9 pr-8 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 shadow-2xs focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="清空搜索"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {canQuickJoinById && (
            <button
              type="button"
              onClick={() => void onEnterRoom(trimmedRoomQuery).catch((err) => setJoinError((err as Error).message))}
              className="h-9 px-3.5 rounded-lg border border-pink-400/40 bg-pink-500/10 hover:bg-pink-500/20 text-xs font-medium text-pink-600 dark:text-pink-300 transition"
            >
              按房间号进入 #{trimmedRoomQuery}
            </button>
          )}
        </div>
      )}

      {loading && rooms.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 animate-pulse space-y-3"
            >
              <div className="h-5 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-2/3 rounded bg-slate-100 dark:bg-slate-800/80" />
              <div className="h-9 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
              <div className="h-4 w-1/3 rounded bg-slate-100 dark:bg-slate-800/80" />
            </div>
          ))}
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 p-12 sm:p-16 text-center">
          <Play className="w-12 h-12 text-pink-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-lg font-medium text-slate-700 dark:text-slate-300">还没有任何放映室</h3>
          <p className="text-sm text-slate-500 mt-1 mb-5">点击右上角“创建房间”，邀请朋友一起来同步观影吧</p>
          <button
            type="button"
            onClick={() => {
              setCreateError('');
              setShowCreate(true);
            }}
            className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition"
          >
            <Plus className="w-4 h-4" />
            立即创建
          </button>
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">未找到匹配的房间</p>
          <button
            type="button"
            onClick={() => setSearch('')}
            className="mt-3 text-xs text-pink-600 dark:text-pink-400 hover:underline"
          >
            清除筛选条件
          </button>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 transition-opacity duration-200 ${
            refreshing ? 'opacity-60 pointer-events-none' : 'opacity-100'
          }`}
        >
          {filteredRooms.map((room) => (
            <div
              key={room.id}
              onClick={() => void handleJoinClick(room)}
              className="group cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-pink-400/60 p-5 transition flex flex-col justify-between shadow-xs hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <h3 className="font-semibold text-slate-900 dark:text-white text-lg group-hover:text-pink-600 dark:group-hover:text-pink-300 transition line-clamp-1">
                    {room.name}
                  </h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {room.hasPassword && (
                      <span title="需要房间密码" className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    )}
                    {room.controlMode === 'host_only' && (
                      <span title="仅房主可控" className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <Shield className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-3">
                  <Crown className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span>房主: {room.hostName}</span>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="font-mono text-slate-400 dark:text-slate-500">#{room.id}</span>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 truncate">
                  {room.currentTitle ? `正在播放: ${room.currentTitle}` : '暂无播放中的片源'}
                </div>
              </div>

              <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/70 text-xs">
                <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <Users className="w-3.5 h-3.5" />
                  {room.onlineCount} 人在线
                </span>
                <span className="text-pink-600 dark:text-pink-400 group-hover:translate-x-0.5 transition font-medium">
                  进入房间 →
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={showCreate} title="创建放映室" onClose={() => setShowCreate(false)} maxWidth="md">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">房间名称</label>
            <input
              type="text"
              required
              autoFocus
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="例如：周五晚间观影室"
              className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">房间密码（留空则公开）</label>
            <PasswordInput
              value={roomPassword}
              onChange={(e) => setRoomPassword(e.target.value)}
              placeholder="可选，设密码防陌生人进入"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">默认控制权限</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setControlMode('all')}
                className={`h-9 rounded-lg border px-3 text-xs font-medium transition ${
                  controlMode === 'all'
                    ? 'border-pink-400 bg-pink-500/15 text-pink-600 dark:text-pink-300'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                全员可控（可随时锁定）
              </button>
              <button
                type="button"
                onClick={() => setControlMode('host_only')}
                className={`h-9 rounded-lg border px-3 text-xs font-medium transition ${
                  controlMode === 'host_only'
                    ? 'border-pink-400 bg-pink-500/15 text-pink-600 dark:text-pink-300'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                仅房主可控
              </button>
            </div>
          </div>
          {createError && <p className="text-xs text-red-500 dark:text-red-400">{createError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="h-9 inline-flex items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={creating}
              className="h-9 inline-flex items-center justify-center rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition disabled:opacity-50"
            >
              {creating ? '创建中...' : '创建并进入'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(joinTarget)}
        title="输入房间密码"
        onClose={() => setJoinTarget(null)}
        maxWidth="sm"
      >
        {joinTarget && (
          <form onSubmit={handleJoinWithPassword} className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">房间「{joinTarget.name}」受密码保护</p>
            <PasswordInput
              autoFocus
              required
              value={joinPassword}
              onChange={(e) => setJoinPassword(e.target.value)}
              placeholder="请输入房间密码"
            />
            {joinError && <p className="text-xs text-red-500 dark:text-red-400">{joinError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJoinTarget(null)}
                className="h-9 inline-flex items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                取消
              </button>
              <button
                type="submit"
                className="h-9 inline-flex items-center justify-center rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition"
              >
                进入
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
