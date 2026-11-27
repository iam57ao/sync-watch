import React, { useCallback, useEffect, useState } from 'react';
import { Tv, Lock, User as UserIcon, Sparkles, AlertCircle, Sun, Moon, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiFetch, setToken } from '../api';
import { useTheme } from '../theme';
import type { User } from '../types';

interface Props {
  onAuthed: (user: User) => void;
}

export const AuthPage: React.FC<Props> = ({ onAuthed }) => {
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [captchaId, setCaptchaId] = useState('');
  const [captchaSvg, setCaptchaSvg] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ allowRegistration: boolean; hasUsers: boolean; requireCaptcha: boolean }>({
    allowRegistration: true,
    hasUsers: true,
    requireCaptcha: true,
  });

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    try {
      const res = await apiFetch<{ captchaId: string; svg: string }>('/api/auth/captcha');
      setCaptchaId(res.captchaId);
      setCaptchaSvg(res.svg);
      setCaptchaAnswer('');
    } catch (err) {
      setCaptchaSvg('');
      setError((err as Error).message || '验证码加载失败，请点击重试');
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => {
    apiFetch<{ allowRegistration: boolean; hasUsers: boolean; requireCaptcha: boolean }>('/api/auth/status')
      .then((res) => {
        setStatus(res);
        if (!res.hasUsers) setMode('register');
        if (res.requireCaptcha) {
          void loadCaptcha();
        }
      })
      .catch(() => {});
  }, [loadCaptcha]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { username, password, captchaId, captchaAnswer }
          : { username, password, displayName: displayName || username, captchaId, captchaAnswer };
      const res = await apiFetch<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setToken(res.token);
      onAuthed(res.user);
    } catch (err) {
      setError((err as Error).message);
      if (status.requireCaptcha) {
        void loadCaptcha();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-pink-50 via-white to-rose-100 dark:from-slate-950 dark:via-slate-900 dark:to-pink-950/35 relative transition-colors">
      <button
        onClick={toggleTheme}
        title={theme === 'dark' ? '切换亮色模式' : '切换暗色模式'}
        className="fixed top-4 right-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur p-2.5 text-slate-700 dark:text-slate-200 shadow-sm hover:scale-105 transition"
      >
        {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
      </button>

      <div className="w-full max-w-md rounded-2xl border border-pink-200/70 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-pink-400 to-rose-400 flex items-center justify-center shadow-lg shadow-pink-500/25">
            <Tv className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">SyncWatch</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">同步追番 · 实时弹幕 · 共享影院</p>
          </div>
        </div>

        {!status.hasUsers && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-500 dark:text-amber-400" />
            <span>系统尚未初始化账号，首个注册的用户将自动成为系统管理员。</span>
          </div>
        )}

        <div className="flex rounded-xl bg-slate-100 dark:bg-slate-950/70 p-1 mb-6 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
              mode === 'login'
                ? 'bg-pink-500 text-white shadow'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            登录
          </button>
          <button
            type="button"
            disabled={!status.allowRegistration && status.hasUsers}
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed ${
              mode === 'register'
                ? 'bg-pink-500 text-white shadow'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            注册
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">用户名</label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="3-32位字母/数字/下划线"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-800 pl-10 pr-4 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-pink-400"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">显示昵称（选填）</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="聊天与弹幕中显示的昵称"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-800 px-4 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-pink-400"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">密码</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 6 位密码"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-800 pl-10 pr-4 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-pink-400"
              />
            </div>
          </div>

          {status.requireCaptcha && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  人机验证（计算右侧结果）
                </label>
                <button
                  type="button"
                  onClick={() => void loadCaptcha()}
                  className="inline-flex items-center gap-1 text-[11px] text-pink-600 dark:text-pink-400 hover:underline"
                >
                  <RefreshCw className={`w-3 h-3 ${captchaLoading ? 'animate-spin' : ''}`} />
                  换一题
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    required
                    value={captchaAnswer}
                    onChange={(e) => setCaptchaAnswer(e.target.value)}
                    placeholder="输入计算结果"
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-800 pl-9 pr-3 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-pink-400"
                  />
                </div>
                {captchaSvg ? (
                  <button
                    type="button"
                    onClick={() => void loadCaptcha()}
                    title="点击刷新验证码"
                    className="shrink-0 w-[124px] h-[42px] rounded-xl border border-pink-200 dark:border-slate-700 overflow-hidden bg-pink-50 hover:opacity-90 transition cursor-pointer [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: captchaSvg }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => void loadCaptcha()}
                    className="shrink-0 w-[124px] h-[42px] rounded-xl border border-pink-200 dark:border-slate-700 bg-pink-50 dark:bg-slate-800 text-[11px] text-pink-600 dark:text-pink-300 hover:opacity-90 transition cursor-pointer"
                  >
                    {captchaLoading ? '加载中...' : '点击加载验证码'}
                  </button>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-pink-500 to-rose-400 hover:from-pink-400 hover:to-rose-400 py-2.5 text-sm font-semibold text-white shadow-lg shadow-pink-500/25 transition disabled:opacity-50"
          >
            {loading ? '处理中...' : mode === 'login' ? '进入放映厅' : '注册并登录'}
          </button>
        </form>
      </div>
    </div>
  );
};
