import React, { useEffect, useState } from 'react';
import { Tv, Settings, ShieldCheck, LogOut, Home, Menu, X, Sun, Moon, Loader2 } from 'lucide-react';
import { apiFetch, getToken, setToken } from './api';
import { useTheme } from './theme';
import { AuthPage } from './pages/AuthPage';
import { LobbyPage } from './pages/LobbyPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';
import { RoomPage } from './pages/RoomPage';
import type { User } from './types';

type View = 'lobby' | 'settings' | 'admin' | 'room';

export const App: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [view, setView] = useState<View>('lobby');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoomPassword, setActiveRoomPassword] = useState<string | undefined>(undefined);
  const [pendingInviteRoomId, setPendingInviteRoomId] = useState<string | null>(null);
  const [lobbyNotice, setLobbyNotice] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    apiFetch<{ user: User }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
      })
      .catch(() => {
        setToken(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const inviteRoom = params.get('room');
    if (inviteRoom && view === 'lobby' && !activeRoomId) {
      window.history.replaceState({}, '', '/');
      enterRoom(inviteRoom).catch(() => {
        setPendingInviteRoomId(inviteRoom);
      });
    }
  }, [user]);

  const enterRoom = async (roomId: string, password?: string) => {
    await apiFetch(`/api/rooms/${roomId}/join`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setLobbyNotice('');
    setPendingInviteRoomId(null);
    setActiveRoomId(roomId);
    setActiveRoomPassword(password);
    setMobileMenuOpen(false);
    setView('room');
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setActiveRoomId(null);
    setPendingInviteRoomId(null);
    setLobbyNotice('');
    setMobileMenuOpen(false);
    setView('lobby');
  };

  const navigate = (next: View) => {
    setView(next);
    setMobileMenuOpen(false);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-sm">
        <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-pink-400 to-rose-400 flex items-center justify-center shadow-lg shadow-pink-500/20">
          <Tv className="w-6 h-6 text-white" />
        </div>
        <div className="flex items-center gap-2">
          <Loader2 className="w-4 h-4 text-pink-500 animate-spin" />
          <span>正在加载 SyncWatch...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthed={(u) => setUser(u)} />;
  }

  if (view === 'room' && activeRoomId) {
    return (
      <RoomPage
        roomId={activeRoomId}
        initialPassword={activeRoomPassword}
        user={user}
        onLeave={(notice) => {
          setActiveRoomId(null);
          setActiveRoomPassword(undefined);
          setLobbyNotice(typeof notice === 'string' ? notice : '');
          setView('lobby');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors">
      <nav className="border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-slate-900/75 backdrop-blur sticky top-0 z-40 pt-safe">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <button
              onClick={() => navigate('lobby')}
              className="flex items-center gap-2.5 text-slate-900 dark:text-white font-bold"
            >
              <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-pink-400 to-rose-400 flex items-center justify-center shadow-sm shadow-pink-500/20">
                <Tv className="w-4 h-4 text-white" />
              </div>
              <span>SyncWatch</span>
            </button>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => navigate('lobby')}
                className={`h-8 inline-flex items-center gap-1.5 rounded-lg px-3 font-medium transition ${
                  view === 'lobby'
                    ? 'bg-pink-500/12 dark:bg-pink-500/15 text-pink-600 dark:text-pink-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                大厅
              </button>
              <button
                type="button"
                onClick={() => navigate('settings')}
                className={`h-8 inline-flex items-center gap-1.5 rounded-lg px-3 font-medium transition ${
                  view === 'settings'
                    ? 'bg-pink-500/12 dark:bg-pink-500/15 text-pink-600 dark:text-pink-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                设置 & OpenList
              </button>
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className={`h-8 inline-flex items-center gap-1.5 rounded-lg px-3 font-medium transition ${
                    view === 'admin'
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-300'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  管理面板
                </button>
              )}
            </div>
          </div>

          {/* Desktop Right Controls */}
          <div className="hidden md:flex items-center gap-2.5 text-xs">
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? '切换亮色模式' : '切换暗色模式'}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
            <span className="text-slate-700 dark:text-slate-300 px-1">
              {user.displayName}
              {user.role === 'admin' && (
                <span className="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                  管理员
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={logout}
              className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-red-200 dark:hover:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 px-2.5 font-medium text-slate-700 dark:text-slate-300 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              退出
            </button>
          </div>

          {/* Mobile Controls */}
          <div className="flex md:hidden items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="切换主题"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="打开菜单"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <>
            <div
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden fixed inset-0 top-14 bg-black/40 z-30"
            />
            <div className="md:hidden relative z-40 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1.5 shadow-xl">
              <div className="flex items-center justify-between px-3 py-2 mb-1 rounded-lg bg-slate-100 dark:bg-slate-950/60 text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200">{user.displayName}</span>
                <span className="text-slate-500">
                  @{user.username} {user.role === 'admin' ? '· 管理员' : ''}
                </span>
              </div>

              <button
                type="button"
                onClick={() => navigate('lobby')}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  view === 'lobby'
                    ? 'bg-pink-500 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Home className="w-4 h-4" />
                放映大厅
              </button>

              <button
                type="button"
                onClick={() => navigate('settings')}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  view === 'settings'
                    ? 'bg-pink-500 text-white shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Settings className="w-4 h-4" />
                设置 & OpenList 绑定
              </button>

              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    view === 'admin'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-amber-700 dark:text-amber-300 hover:bg-amber-500/10'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  系统管理面板
                </button>
              )}

              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition"
              >
                <LogOut className="w-4 h-4" />
                退出登录
              </button>
            </div>
          </>
        )}
      </nav>

      <main className="flex-1 pb-safe">
        {view === 'lobby' && (
          <LobbyPage
            user={user}
            onEnterRoom={enterRoom}
            pendingRoomId={pendingInviteRoomId}
            onPendingRoomHandled={() => setPendingInviteRoomId(null)}
            bannerNotice={lobbyNotice}
            onDismissNotice={() => setLobbyNotice('')}
          />
        )}
        {view === 'settings' && <SettingsPage user={user} onUserUpdated={(u) => setUser(u)} />}
        {view === 'admin' && user.role === 'admin' && (
          <AdminPage currentUser={user} onEnterRoom={(id) => enterRoom(id)} />
        )}
      </main>
    </div>
  );
};

export default App;
