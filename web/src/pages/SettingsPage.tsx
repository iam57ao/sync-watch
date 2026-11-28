import React, { useEffect, useState } from 'react';
import { Cloud, Plus, Trash2, CheckCircle2, AlertCircle, KeyRound, Plug, Pencil } from 'lucide-react';
import { apiFetch } from '../api';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { PasswordInput } from '../components/ui/PasswordInput';
import type { OpenListAccount, User } from '../types';

interface Props {
  user: User;
  onUserUpdated: (user: User) => void;
}

export const SettingsPage: React.FC<Props> = ({ user, onUserUpdated }) => {
  const [accounts, setAccounts] = useState<OpenListAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [accountsErr, setAccountsErr] = useState('');

  const [displayName, setDisplayName] = useState(user.displayName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<OpenListAccount | null>(null);
  const [label, setLabel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [authType, setAuthType] = useState<'password' | 'token'>('password');
  const [olUsername, setOlUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [rootPath, setRootPath] = useState('/');
  const [formErr, setFormErr] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);
  const [testResults, setTestResults] = useState<Record<number, { ok?: boolean; msg: string }>>({});
  const [deleteTarget, setDeleteTarget] = useState<OpenListAccount | null>(null);

  useEffect(() => {
    setDisplayName(user.displayName);
  }, [user.displayName]);

  const loadAccounts = async () => {
    setLoadingAccounts(true);
    setAccountsErr('');
    try {
      const res = await apiFetch<{ accounts: OpenListAccount[] }>('/api/openlist/accounts');
      setAccounts(res.accounts);
    } catch (err) {
      setAccountsErr((err as Error).message);
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    void loadAccounts();
  }, []);

  const openAddModal = () => {
    setEditingAccount(null);
    setLabel('');
    setBaseUrl('');
    setAuthType('password');
    setOlUsername('');
    setSecret('');
    setRootPath('/');
    setFormErr('');
    setShowModal(true);
  };

  const openEditModal = (acc: OpenListAccount) => {
    setEditingAccount(acc);
    setLabel(acc.label);
    setBaseUrl(acc.baseUrl);
    setAuthType(acc.authType);
    setOlUsername(acc.username || '');
    setSecret('');
    setRootPath(acc.rootPath || '/');
    setFormErr('');
    setShowModal(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setProfileMsg('个人资料已更新');
    } catch (err) {
      setProfileErr((err as Error).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    setSavingAccount(true);
    try {
      if (editingAccount) {
        const payload: Record<string, unknown> = {
          label,
          baseUrl,
          authType,
          username: authType === 'password' ? olUsername : undefined,
          rootPath,
        };
        if (secret.trim()) {
          payload.secret = secret.trim();
        }
        await apiFetch(`/api/openlist/accounts/${editingAccount.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setTestResults((prev) => {
          const copy = { ...prev };
          delete copy[editingAccount.id];
          return copy;
        });
      } else {
        await apiFetch('/api/openlist/accounts', {
          method: 'POST',
          body: JSON.stringify({
            label,
            baseUrl,
            authType,
            username: olUsername,
            secret,
            rootPath,
          }),
        });
      }
      setShowModal(false);
      setEditingAccount(null);
      await loadAccounts();
    } catch (err) {
      setFormErr((err as Error).message);
    } finally {
      setSavingAccount(false);
    }
  };

  const handleTest = async (id: number) => {
    setTestResults((prev) => ({ ...prev, [id]: { msg: '测试连接中...' } }));
    try {
      const res = await apiFetch<{ ok: boolean; total: number }>(`/api/openlist/accounts/${id}/test`, {
        method: 'POST',
      });
      setTestResults((prev) => ({
        ...prev,
        [id]: { ok: res.ok, msg: `连接成功（根目录共 ${res.total} 项）` },
      }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [id]: { ok: false, msg: (err as Error).message },
      }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await apiFetch(`/api/openlist/accounts/${deleteTarget.id}`, { method: 'DELETE' });
    await loadAccounts();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-6 sm:space-y-8">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 sm:p-6 shadow-xs">
        <div className="flex items-center gap-2.5 mb-5">
          <KeyRound className="w-5 h-5 text-pink-500 dark:text-pink-400" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">个人资料与密码</h2>
        </div>
        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">用户名（不可更改）</label>
            <input
              type="text"
              disabled
              value={user.username}
              className="w-full h-10 sm:h-9 rounded-lg bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">显示昵称</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">当前密码（改密时填写）</label>
            <PasswordInput value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">新密码（不改请留空）</label>
            <PasswordInput value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="text-xs">
              {profileMsg && <span className="text-emerald-600 dark:text-emerald-400">{profileMsg}</span>}
              {profileErr && <span className="text-red-600 dark:text-red-400">{profileErr}</span>}
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="h-9 inline-flex items-center justify-center rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition disabled:opacity-50"
            >
              {savingProfile ? '保存中...' : '保存更改'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <Cloud className="w-5 h-5 text-pink-500 dark:text-pink-400" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">我的 OpenList 绑定</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              凭据采用 AES-256-GCM 加密保存在服务端，仅你能浏览目录；加入房间播放列表后，同房好友可共同观看。
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-3.5 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition"
          >
            <Plus className="w-4 h-4" />
            绑定 OpenList
          </button>
        </div>

        {accountsErr && (
          <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-300">
            {accountsErr}
          </div>
        )}

        {loadingAccounts ? (
          <div className="p-6 text-center text-xs text-slate-400">正在加载 OpenList 账号...</div>
        ) : accounts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
            暂未绑定任何 OpenList 账号，点击右上角按钮添加。
          </div>
        ) : (
          <div className="space-y-3">
            {accounts.map((acc) => {
              const test = testResults[acc.id];
              return (
                <div
                  key={acc.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-slate-900 dark:text-white">{acc.label}</span>
                      <span className="rounded-md bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                        {acc.authType === 'password' ? `账号: ${acc.username}` : 'Token 认证'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono break-all">
                      {acc.baseUrl} · 根目录: {acc.rootPath}
                    </div>
                    {test && (
                      <div
                        className={`flex items-center gap-1.5 text-xs mt-2 ${
                          test.ok === true
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : test.ok === false
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {test.ok === true && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        {test.ok === false && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                        <span>{test.msg}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(acc)}
                      className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      编辑
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(test && test.ok === undefined)}
                      onClick={() => void handleTest(acc.id)}
                      className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs transition disabled:opacity-50"
                    >
                      <Plug className="w-3.5 h-3.5" />
                      测试
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(acc)}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-red-200 dark:border-red-500/30 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-500/15 text-red-500 dark:text-red-400 shadow-2xs transition"
                      title="删除绑定"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Modal
        open={showModal}
        title={editingAccount ? '编辑 OpenList 绑定' : '绑定 OpenList 账号'}
        onClose={() => {
          setShowModal(false);
          setEditingAccount(null);
        }}
        maxWidth="md"
      >
        <form onSubmit={handleSaveAccount} className="space-y-3.5">
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">备注名称</label>
            <input
              type="text"
              required
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="例如：我的网盘 / 影视库"
              className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">OpenList 服务地址</label>
            <input
              type="url"
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://pan.example.com 或 http://192.168.1.10:5244"
              className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAuthType('password')}
              className={`h-9 rounded-lg border text-xs font-medium transition ${
                authType === 'password'
                  ? 'border-pink-400 bg-pink-500/15 text-pink-600 dark:text-pink-300'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              账号密码登录
            </button>
            <button
              type="button"
              onClick={() => setAuthType('token')}
              className={`h-9 rounded-lg border text-xs font-medium transition ${
                authType === 'token'
                  ? 'border-pink-400 bg-pink-500/15 text-pink-600 dark:text-pink-300'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              直接填入 Token
            </button>
          </div>
          {authType === 'password' && (
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">OpenList 用户名</label>
              <input
                type="text"
                required
                value={olUsername}
                onChange={(e) => setOlUsername(e.target.value)}
                className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
              />
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              {authType === 'password' ? 'OpenList 密码' : 'OpenList API Token'}
              {editingAccount && <span className="text-slate-400 ml-1">（留空则保持原凭据不变）</span>}
            </label>
            <PasswordInput
              required={!editingAccount}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder={editingAccount ? '不修改请留空' : '必填'}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">默认浏览起始路径</label>
            <input
              type="text"
              value={rootPath}
              onChange={(e) => setRootPath(e.target.value)}
              placeholder="/"
              className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
            />
          </div>
          {formErr && <p className="text-xs text-red-500 dark:text-red-400">{formErr}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowModal(false);
                setEditingAccount(null);
              }}
              className="h-9 inline-flex items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={savingAccount}
              className="h-9 inline-flex items-center justify-center rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition disabled:opacity-50"
            >
              {savingAccount ? '保存中...' : editingAccount ? '保存修改' : '保存绑定'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除 OpenList 绑定"
        description={`确定要移除绑定「${deleteTarget?.label || ''}」吗？移除后依赖该账号的片单视频将无法继续解析。`}
        confirmText="确认删除"
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
