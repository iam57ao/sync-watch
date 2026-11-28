import React, { useState } from 'react';
import {
  ArrowLeft,
  Lock,
  Unlock,
  Settings,
  Copy,
  Check,
  ChevronDown,
  Sun,
  Moon,
  Share2,
  Activity,
} from 'lucide-react';
import type { RoomDetail } from '../hooks/useRoomSession';

interface Props {
  roomId: string;
  room: RoomDetail | null;
  rttMs: number;
  syncDelta: number;
  syncMode: 'auto' | 'manual';
  canManage: boolean;
  copied: boolean;
  theme: 'light' | 'dark';
  onLeave: () => void;
  onToggleSyncMode: () => void;
  onToggleControlLock: () => void;
  onInviteClick: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export const RoomHeader: React.FC<Props> = ({
  roomId,
  room,
  rttMs,
  syncDelta,
  syncMode,
  canManage,
  copied,
  theme,
  onLeave,
  onToggleSyncMode,
  onToggleControlLock,
  onInviteClick,
  onToggleTheme,
  onOpenSettings,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="border-b border-slate-200 dark:border-slate-800/80 bg-white/85 dark:bg-slate-900/75 backdrop-blur sticky top-0 z-40 pt-safe">
      <div className="max-w-[1600px] mx-auto px-2.5 sm:px-3 lg:px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onLeave()}
            className="h-8 px-2.5 sm:px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden sm:inline">返回大厅</span>
          </button>
          <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                {room?.name || '加载中...'}
              </h1>
              <span className="hidden sm:inline font-mono text-[11px] text-slate-500">#{roomId}</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
              <span className="truncate">房主: {room?.hostName}</span>
              <span>·</span>
              <span className={Math.abs(syncDelta) < 1.5 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                {rttMs}ms ({syncDelta >= 0 ? '+' : ''}{syncDelta.toFixed(1)}s)
              </span>
            </div>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={onToggleSyncMode}
              title="切换同步方式：温和自动追帧 / 仅事件手动同步"
              className={`h-full px-2.5 inline-flex items-center gap-1.5 text-xs font-medium transition hover:bg-white dark:hover:bg-slate-800/80 ${
                syncMode === 'auto'
                  ? 'text-slate-700 dark:text-slate-200'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Activity
                className={`w-3.5 h-3.5 ${
                  syncMode === 'auto'
                    ? 'text-pink-500 dark:text-pink-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span>{syncMode === 'auto' ? '自动温和同步' : '仅事件同步'}</span>
            </button>

            <button
              type="button"
              disabled={!canManage}
              onClick={onToggleControlLock}
              title={canManage ? '点击切换全员可控 / 仅房主可控' : '当前控制权状态'}
              className={`h-full px-2.5 inline-flex items-center gap-1.5 text-xs font-medium transition ${
                canManage ? 'hover:bg-white dark:hover:bg-slate-800/80 cursor-pointer' : 'cursor-default'
              } ${
                room?.controlMode === 'host_only'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {room?.controlMode === 'host_only' ? (
                <Lock className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              ) : (
                <Unlock className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
              )}
              <span>{room?.controlMode === 'host_only' ? '仅房主可控' : '全员可控'}</span>
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-800" />

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onInviteClick();
            }}
            className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium transition ${
              copied
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-pink-300 dark:hover:border-pink-500/40 hover:bg-pink-50/60 dark:hover:bg-pink-500/10 hover:text-pink-600 dark:hover:text-pink-300'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? '已复制链接' : '邀请好友'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title="切换亮/暗色主题"
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
          </button>

          {canManage && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
              title="房间设置"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex md:hidden items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onInviteClick();
            }}
            className={`h-8 px-2.5 inline-flex items-center gap-1 rounded-lg border text-xs font-medium transition ${
              copied
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>邀请</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition"
          >
            <span>更多</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileMenuOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-3 space-y-2 text-xs shadow-lg">
          <div className="flex items-center justify-between px-2 py-1 text-slate-500 dark:text-slate-400">
            <span>房间号 #{roomId}</span>
            <span>
              延迟 {rttMs}ms · 偏差 {syncDelta.toFixed(1)}s
            </span>
          </div>

          <button
            onClick={() => {
              onToggleSyncMode();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-slate-800 dark:text-slate-200"
          >
            <span className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-pink-500" />
              同步策略
            </span>
            <span className="font-medium text-pink-600 dark:text-pink-400">
              {syncMode === 'auto' ? '自动温和同步' : '仅事件同步'}
            </span>
          </button>

          <button
            disabled={!canManage}
            onClick={() => {
              onToggleControlLock();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-slate-800 dark:text-slate-200 disabled:opacity-60"
          >
            <span className="flex items-center gap-2">
              {room?.controlMode === 'host_only' ? (
                <Lock className="w-4 h-4 text-amber-500" />
              ) : (
                <Unlock className="w-4 h-4 text-emerald-500" />
              )}
              播放控制权限
            </span>
            <span>{room?.controlMode === 'host_only' ? '仅房主可控' : '全员可控'}</span>
          </button>

          <button
            onClick={() => {
              onToggleTheme();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-slate-800 dark:text-slate-200"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-pink-500" />}
              界面主题
            </span>
            <span>{theme === 'dark' ? '切换亮色模式' : '切换暗色模式'}</span>
          </button>

          {canManage && (
            <button
              onClick={() => {
                onOpenSettings();
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2.5 text-slate-800 dark:text-slate-200"
            >
              <span className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-slate-500" />
                房间设置与密码
              </span>
              <span>打开</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
};
