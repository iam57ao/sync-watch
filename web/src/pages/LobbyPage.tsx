import React, { useEffect, useState } from 'react';
import { Plus, Lock, Users, Play, RefreshCw, Crown, Shield, X } from 'lucide-react';
import { apiFetch } from '../api';
import type { RoomSummary, User } from '../types';

interface Props {
  user: User;
  onEnterRoom: (roomId: string, password?: string) => Promise<void>;
}

export const LobbyPage: React.FC<Props> = ({ user, onEnterRoom }) => {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [controlMode, setControlMode] = useState<'all' | 'host_only'>('all');
  const [creating, setCreating] = useState(false);

  const [joinTarget, setJoinTarget] = useState<RoomSummary | null>(null);
  const [joinPassword, setJoinPassword] = useState('');
  const [joinError, setJoinError] = useState('');

  const loadRooms = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ rooms: RoomSummary[] }>('/api/rooms');
      setRooms(res.rooms);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setCreating(true);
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
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 sm:mb-8">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">放映大厅</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            加入好友的追番房间，或创建属于你的同步放映室
          </p>
        </div>
        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={loadRooms}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-400 hover:from-pink-400 hover:to-rose-400 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-pink-500/25 transition"
          >
            <Plus className="w-4 h-4" />
            创建房间
          </button>
        </div>
      </div>

      {joinError && !joinTarget && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
          {joinError}
        </div>
      )}

      {rooms.length === 0 && !loading ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 p-12 sm:p-16 text-center">
          <Play className="w-12 h-12 text-pink-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-lg font-medium text-slate-700 dark:text-slate-300">还没有任何放映室</h3>
          <p className="text-sm text-slate-500 mt-1 mb-5">点击右上角“创建房间”，邀请朋友一起来同步追番吧</p>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-pink-500 hover:bg-pink-400 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-pink-500/20 transition"
          >
            <Plus className="w-4 h-4" />
            立即创建
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rooms.map((room) => (
            <div
              key={room.id}
              onClick={() => handleJoinClick(room)}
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
                      <span title="仅房主可控" className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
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

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">创建放映室</h2>
              <button onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">房间名称</label>
                <input
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="例如：周五晚间新番连播"
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">房间密码（留空则公开）</label>
                <input
                  type="password"
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                  placeholder="可选，设密码防陌生人进入"
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">默认控制权限</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setControlMode('all')}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      controlMode === 'all'
                        ? 'border-pink-400 bg-pink-500/15 text-pink-600 dark:text-pink-300'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    全员可控（可随时锁定）
                  </button>
                  <button
                    type="button"
                    onClick={() => setControlMode('host_only')}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      controlMode === 'host_only'
                        ? 'border-pink-400 bg-pink-500/15 text-pink-600 dark:text-pink-300'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    仅房主可控
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl px-4 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-pink-500 hover:bg-pink-400 px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {creating ? '创建中...' : '创建并进入'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {joinTarget && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">输入房间密码</h2>
              <button onClick={() => setJoinTarget(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">房间「{joinTarget.name}」受密码保护</p>
            <form onSubmit={handleJoinWithPassword} className="space-y-4">
              <input
                type="password"
                autoFocus
                required
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                placeholder="请输入房间密码"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400"
              />
              {joinError && <p className="text-xs text-red-500 dark:text-red-400">{joinError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setJoinTarget(null)}
                  className="rounded-xl px-4 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-pink-500 hover:bg-pink-400 px-5 py-2 text-sm font-medium text-white"
                >
                  进入
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
