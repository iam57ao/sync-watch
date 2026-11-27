import React, { useEffect, useState } from 'react';
import { ShieldCheck, Users, HardDrive, Trash2, Tv, LogIn } from 'lucide-react';
import { apiFetch } from '../api';
import { ToggleSwitch } from '../components/ToggleSwitch';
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
  const [error, setError] = useState('');

  const loadAll = async () => {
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
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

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
  };

  const deleteRoom = async (roomId: string) => {
    await apiFetch(`/api/rooms/${roomId}`, { method: 'DELETE' });
    await loadAll();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-6 sm:space-y-8">
      <div className="flex items-center gap-3">
        <ShieldCheck className="w-7 h-7 text-amber-500 dark:text-amber-400 shrink-0" />
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">系统管理面板</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            管理员可控制注册开关、用户本地文件权限，并可无视房间密码与控制锁定
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4 shadow-xs">
        <div
          onClick={() => updateSettings({ allowRegistration: !allowRegistration })}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 cursor-pointer"
        >
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">开放新用户注册</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">关闭后仅现有账号可登录</div>
          </div>
          <ToggleSwitch
            checked={allowRegistration}
            onChange={(val) => updateSettings({ allowRegistration: val })}
            size="md"
            ariaLabel="开放新用户注册"
          />
        </div>

        <div
          onClick={() => updateSettings({ defaultLocalMediaAccess: !defaultLocal })}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 cursor-pointer"
        >
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">新用户默认允许本地文件</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">建议关闭，按需为好友开启</div>
          </div>
          <ToggleSwitch
            checked={defaultLocal}
            onChange={(val) => updateSettings({ defaultLocalMediaAccess: val })}
            size="md"
            ariaLabel="新用户默认允许浏览服务器本地文件"
          />
        </div>

        <div
          onClick={() => updateSettings({ requireCaptcha: !requireCaptcha })}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 cursor-pointer"
        >
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">登录/注册算术验证码</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">防刷防爆破，纯内网可随时关</div>
          </div>
          <ToggleSwitch
            checked={requireCaptcha}
            onChange={(val) => updateSettings({ requireCaptcha: val })}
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
                      onChange={(e) => updateUser(u.id, { role: e.target.value as 'admin' | 'user' })}
                      className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <option value="user">普通用户</option>
                      <option value="admin">系统管理员</option>
                    </select>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      disabled={u.role === 'admin'}
                      onClick={() => updateUser(u.id, { canAccessLocalMedia: !u.canAccessLocalMedia })}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        u.canAccessLocalMedia
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
                      } disabled:opacity-70`}
                    >
                      <HardDrive className="w-3.5 h-3.5" />
                      {u.role === 'admin' ? '管理员默认开启' : u.canAccessLocalMedia ? '已允许' : '禁止'}
                    </button>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                      className={`rounded-lg px-2.5 py-1 text-xs ${
                        u.isActive
                          ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                          : 'bg-red-500/15 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {u.isActive ? '正常' : '已禁用'}
                    </button>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    {u.id !== currentUser.id && (
                      <button
                        onClick={() => deleteUser(u.id)}
                        className="rounded-lg p-1.5 text-red-500 dark:text-red-400 hover:bg-red-500/15 transition"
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
                    onClick={() => updateUser(u.id, { isActive: !u.isActive })}
                    className={`rounded-lg px-2.5 py-1 text-xs ${
                      u.isActive
                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                        : 'bg-red-500/15 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {u.isActive ? '正常' : '已禁用'}
                  </button>
                  {u.id !== currentUser.id && (
                    <button
                      onClick={() => deleteUser(u.id)}
                      className="rounded-lg p-1.5 text-red-500 dark:text-red-400 hover:bg-red-500/15"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={u.role}
                  onChange={(e) => updateUser(u.id, { role: e.target.value as 'admin' | 'user' })}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="user">普通用户</option>
                  <option value="admin">系统管理员</option>
                </select>
                <button
                  disabled={u.role === 'admin'}
                  onClick={() => updateUser(u.id, { canAccessLocalMedia: !u.canAccessLocalMedia })}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                    u.canAccessLocalMedia
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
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
          <Tv className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">全部房间管理 ({rooms.length})</h2>
        </div>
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
                  onClick={() => onEnterRoom(r.id)}
                  className="flex items-center gap-1 rounded-lg bg-pink-500/15 dark:bg-pink-500/20 border border-pink-400/40 hover:bg-pink-500/25 px-3 py-1.5 text-xs text-pink-700 dark:text-pink-200"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  免密巡房
                </button>
                <button
                  onClick={() => deleteRoom(r.id)}
                  className="rounded-lg border border-red-500/30 hover:bg-red-500/15 p-1.5 text-red-500 dark:text-red-400"
                  title="解散房间"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
