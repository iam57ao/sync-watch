import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Users, HardDrive, Trash2, Tv, LogIn, RefreshCw, Check } from 'lucide-react';
import { apiFetch } from '../api';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useRefreshFeedback } from '../hooks/useRefreshFeedback';
import type { RoomSummary, User } from '../types';

interface Props {
  currentUser: User;
  onEnterRoom: (roomId: string) => void;
}

export const AdminPage: React.FC<Props> = ({ currentUser, onEnterRoom }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [defaultLocal, setDefaultLocal] = useState(false);
  const [requireCaptcha, setRequireCaptcha] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [confirmDeleteUser, setConfirmDeleteUser] = useState<User | null>(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<RoomSummary | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, sRes, rRes] = await Promise.all([
        apiFetch<{ users: User[] }>('/api/admin/users'),
        apiFetch<{ allowRegistration: boolean; defaultLocalMediaAccess: boolean; requireCaptcha: boolean }>(
          '/api/admin/settings'
        ),
        apiFetch<{ rooms: RoomSummary[] }>('/api/admin/rooms'),
      ]);
      setUsers(uRes.users);
      setAllowRegistration(sRes.allowRegistration);
      setDefaultLocal(sRes.defaultLocalMediaAccess);
      setRequireCaptcha(sRes.requireCaptcha);
      setRooms(rRes.rooms);
      setError('');
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const { refreshing, justRefreshed, run: loadAll } = useRefreshFeedback(fetchAll);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const updateUser = async (
    id: number,
    patch: Partial<{ role: 'admin' | 'user'; isActive: boolean; canAccessLocalMedia: boolean }>
  ) => {
    setError('');
    try {
      await apiFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const deleteUser = async (id: number) => {
    setError('');
    try {
      await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const updateSettings = async (patch: {
    allowRegistration?: boolean;
    defaultLocalMediaAccess?: boolean;
    requireCaptcha?: boolean;
  }) => {
    setError('');
    try {
      const res = await apiFetch<{
        allowRegistration: boolean;
        defaultLocalMediaAccess: boolean;
        requireCaptcha: boolean;
      }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setAllowRegistration(res.allowRegistration);
      setDefaultLocal(res.defaultLocalMediaAccess);
      setRequireCaptcha(res.requireCaptcha);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const deleteRoom = async (roomId: string) => {
    setError('');
    try {
      await apiFetch(`/api/rooms/${roomId}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-7 h-7 text-amber-500 dark:text-amber-400 shrink-0" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">系统管理面板</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              管理员可控制注册开关、用户本地文件权限，并可无视房间密码与控制锁定
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void loadAll(true)}
          className={`h-8 min-w-[92px] inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium shadow-2xs transition ${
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
          <span>{refreshing ? '刷新中' : justRefreshed ? '已刷新' : '刷新数据'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4 shadow-xs">
        <div
          onClick={() => void updateSettings({ allowRegistration: !allowRegistration })}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 cursor-pointer"
        >
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">开放新用户注册</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">关闭后仅现有账号可登录</div>
          </div>
          <ToggleSwitch
            checked={allowRegistration}
            onChange={(val) => void updateSettings({ allowRegistration: val })}
            size="md"
            ariaLabel="开放新用户注册"
          />
        </div>

        <div
          onClick={() => void updateSettings({ defaultLocalMediaAccess: !defaultLocal })}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 cursor-pointer"
        >
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">新用户默认允许本地文件</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">建议关闭，按需为好友开启</div>
          </div>
          <ToggleSwitch
            checked={defaultLocal}
            onChange={(val) => void updateSettings({ defaultLocalMediaAccess: val })}
            size="md"
            ariaLabel="新用户默认允许浏览服务器本地文件"
          />
        </div>

        <div
          onClick={() => void updateSettings({ requireCaptcha: !requireCaptcha })}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 cursor-pointer"
        >
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">登录/注册算术验证码</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">防刷防爆破，纯内网可随时关</div>
          </div>
          <ToggleSwitch
            checked={requireCaptcha}
            onChange={(val) => void updateSettings({ requireCaptcha: val })}
            size="md"
            ariaLabel="登录和注册算术验证码"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-6 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-5 h-5 text-pink-500 dark:text-pink-400" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">用户与权限 ({users.length})</h2>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-4">用户</th>
                <th className="py-2.5 px-3">角色</th>
                <th className="py-2.5 px-3">本地文件权限</th>
                <th className="py-2.5 px-3">状态</th>
                <th className="py-2.5 pl-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-900 dark:text-white">{u.displayName}</div>
                    <div className="text-xs text-slate-500">@{u.username}</div>
                  </td>
                  <td className="py-3 px-3">
                    <select
                      value={u.role}
                      onChange={(e) => void updateUser(u.id, { role: e.target.value as 'admin' | 'user' })}
                      className="h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-pink-400"
                    >
                      <option value="user">普通用户</option>
                      <option value="admin">系统管理员</option>
                    </select>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      disabled={u.role === 'admin'}
                      onClick={() => void updateUser(u.id, { canAccessLocalMedia: !u.canAccessLocalMedia })}
                      className={`h-8 inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium border transition ${
                        u.canAccessLocalMedia
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-500/20'
                          : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                      } disabled:opacity-70 disabled:cursor-default`}
                    >
                      <HardDrive className="w-3.5 h-3.5" />
                      {u.role === 'admin' ? '管理员默认开启' : u.canAccessLocalMedia ? '已允许' : '禁止'}
                    </button>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => void updateUser(u.id, { isActive: !u.isActive })}
                      className={`h-8 inline-flex items-center rounded-lg px-2.5 text-xs font-medium border transition ${
                        u.isActive
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-500/20'
                          : 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30 hover:bg-red-500/20'
                      }`}
                    >
                      {u.isActive ? '正常' : '已禁用'}
                    </button>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    {u.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUser(u)}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 shadow-2xs transition"
                        title="删除用户"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Card List */}
        <div className="md:hidden space-y-3">
          {users.map((u) => (
            <div
              key={u.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-sm text-slate-900 dark:text-white">{u.displayName}</div>
                  <div className="text-xs text-slate-500">@{u.username}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void updateUser(u.id, { isActive: !u.isActive })}
                    className={`h-8 inline-flex items-center rounded-lg px-2.5 text-xs font-medium border transition ${
                      u.isActive
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : 'bg-red-500/12 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30'
                    }`}
                  >
                    {u.isActive ? '正常' : '已禁用'}
                  </button>
                  {u.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUser(u)}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 shadow-2xs transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={u.role}
                  onChange={(e) => void updateUser(u.id, { role: e.target.value as 'admin' | 'user' })}
                  className="h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-pink-400"
                >
                  <option value="user">普通用户</option>
                  <option value="admin">系统管理员</option>
                </select>
                <button
                  type="button"
                  disabled={u.role === 'admin'}
                  onClick={() => void updateUser(u.id, { canAccessLocalMedia: !u.canAccessLocalMedia })}
                  className={`h-8 inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium border transition ${
                    u.canAccessLocalMedia
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  } disabled:opacity-70`}
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  本地文件: {u.role === 'admin' ? '默认开' : u.canAccessLocalMedia ? '已允许' : '禁止'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-6 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <Tv className="w-5 h-5 text-pink-500 dark:text-pink-400" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">全部房间管理 ({rooms.length})</h2>
        </div>
        {rooms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
            当前暂无放映室
          </div>
        ) : (
          <div className="space-y-2.5">
            {rooms.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-4 py-3"
              >
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">
                    {r.name} <span className="text-xs font-mono text-slate-500">#{r.id}</span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    房主: {r.hostName} · 在线: {r.onlineCount} · {r.controlMode === 'host_only' ? '仅房主可控' : '全员可控'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEnterRoom(r.id)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-pink-300 dark:hover:border-pink-500/40 hover:bg-pink-50/60 dark:hover:bg-pink-500/10 hover:text-pink-600 dark:hover:text-pink-300 text-xs font-medium shadow-2xs transition"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    免密巡房
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteRoom(r)}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-500/15 text-red-500 dark:text-red-400 shadow-2xs transition"
                    title="解散房间"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(confirmDeleteUser)}
        title="删除用户账号"
        description={`确定要彻底删除用户「${confirmDeleteUser?.displayName || ''} (@${confirmDeleteUser?.username || ''})」吗？其创建的房间与 OpenList 绑定也会一并清理，操作不可撤销。`}
        confirmText="确认删除"
        onConfirm={() => confirmDeleteUser ? deleteUser(confirmDeleteUser.id) : undefined}
        onClose={() => setConfirmDeleteUser(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteRoom)}
        title="解散放映室"
        description={`确定要强制解散房间「${confirmDeleteRoom?.name || ''} (#${confirmDeleteRoom?.id || ''})」吗？房内在线成员会被立即移出。`}
        confirmText="确认解散"
        onConfirm={() => confirmDeleteRoom ? deleteRoom(confirmDeleteRoom.id) : undefined}
        onClose={() => setConfirmDeleteRoom(null)}
      />
    </div>
  );
};
