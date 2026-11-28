import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  SkipBack,
  SkipForward,
  Subtitles,
  Settings2,
  RefreshCw,
  Wand2,
  Smartphone,
} from 'lucide-react';
import { ToggleSwitch } from './ToggleSwitch';
import { formatMediaTime } from '../lib/formatTime';
import type { DanmakuSettings, PlayInfo, PlaybackState } from '../types';

interface Props {
  playInfo: PlayInfo | null;
  playback: PlaybackState;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  canControl: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  forceRemux: boolean;
  isFullscreen: boolean;
  isWebFullscreen: boolean;
  supportsIosNativeFs: boolean;
  controlsVisible: boolean;
  isPlayingLocal: boolean;
  isSyncing: boolean;
  selectedSubId: string;
  danmakuSettings: DanmakuSettings;
  onSelectSubtitle: (id: string) => void;
  onUpdateDanmakuSettings: (updater: (prev: DanmakuSettings) => DanmakuSettings) => void;
  onSeekStart: () => void;
  onSeekChange: (val: number) => void;
  onSeekCommit: (val: number) => void;
  onSeekCancel: () => void;
  onTogglePlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleMute: () => void;
  onVolumeChange: (val: number) => void;
  onResync: () => void;
  onRateChange: (rate: number) => void;
  onToggleForceRemux: () => void;
  onOpenIosNativeFullscreen: () => void;
  onToggleFullscreen: () => void;
}

export const PlayerControls: React.FC<Props> = ({
  playInfo,
  playback,
  currentTime,
  duration,
  volume,
  muted,
  canControl,
  hasPrev,
  hasNext,
  forceRemux,
  isFullscreen,
  isWebFullscreen,
  supportsIosNativeFs,
  controlsVisible,
  isPlayingLocal,
  isSyncing,
  selectedSubId,
  danmakuSettings,
  onSelectSubtitle,
  onUpdateDanmakuSettings,
  onSeekStart,
  onSeekChange,
  onSeekCommit,
  onSeekCancel,
  onTogglePlayPause,
  onPrev,
  onNext,
  onToggleMute,
  onVolumeChange,
  onResync,
  onRateChange,
  onToggleForceRemux,
  onOpenIosNativeFullscreen,
  onToggleFullscreen,
}) => {
  const [showSubMenu, setShowSubMenu] = useState(false);
  const [showDanmakuMenu, setShowDanmakuMenu] = useState(false);
  const subMenuRef = useRef<HTMLDivElement | null>(null);
  const danmakuMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showSubMenu && !showDanmakuMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showSubMenu && subMenuRef.current && !subMenuRef.current.contains(target)) {
        setShowSubMenu(false);
      }
      if (showDanmakuMenu && danmakuMenuRef.current && !danmakuMenuRef.current.contains(target)) {
        setShowDanmakuMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSubMenu(false);
        setShowDanmakuMenu(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown as EventListener);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown as EventListener);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showSubMenu, showDanmakuMenu]);

  return (
    <div
      className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 sm:px-4 pt-8 transition-opacity duration-200 ${
        isWebFullscreen ? 'pb-safe-3' : 'pb-2.5 sm:pb-3'
      } ${controlsVisible || !isPlayingLocal ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
    >
      <div className="mb-2 flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={duration || 100}
          step={0.5}
          value={Math.min(currentTime, duration || 100)}
          disabled={!canControl || !playInfo}
          onPointerDown={onSeekStart}
          onChange={(e) => onSeekChange(Number(e.target.value))}
          onPointerUp={(e) => onSeekCommit(Number((e.target as HTMLInputElement).value))}
          onPointerCancel={onSeekCancel}
          className="w-full h-2 sm:h-1.5 accent-pink-500 cursor-pointer disabled:cursor-not-allowed"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-xs text-slate-200">
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={!canControl || !hasPrev}
            title="上一集"
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlayPause}
            disabled={!canControl || !playInfo}
            title={canControl ? '播放/暂停' : '仅房主可控制播放'}
            className="p-2 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40"
          >
            {playback.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={!canControl || !hasNext}
            title="下一集"
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <span className="font-mono text-[11px] text-slate-300 ml-1">
            {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
          </span>

          <div className="flex items-center gap-1.5 ml-1 sm:ml-2">
            <button
              type="button"
              onClick={onToggleMute}
              title={muted || volume === 0 ? '取消静音' : '静音'}
              className="p-1 hover:text-white"
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="hidden sm:block w-16 h-1 accent-pink-400 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 relative">
          <button
            type="button"
            onClick={onResync}
            disabled={isSyncing}
            title="立即对齐服务器进度"
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 hover:bg-white/15 active:scale-95 text-[11px] text-pink-200 transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-pink-400' : ''}`} />
            <span className="hidden md:inline">{isSyncing ? '同步中' : '同步'}</span>
          </button>

          <select
            value={playback.playbackRate}
            disabled={!canControl}
            onChange={(e) => onRateChange(Number(e.target.value))}
            className="rounded-lg bg-black/50 border border-white/15 px-1.5 py-1 text-[11px] text-slate-100 disabled:opacity-50"
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
              <option key={r} value={r} className="bg-slate-900 text-slate-100">
                {r}x
              </option>
            ))}
          </select>

          <div ref={subMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setShowSubMenu((v) => !v);
                setShowDanmakuMenu(false);
              }}
              className={`flex items-center gap-1 rounded-lg p-1.5 hover:bg-white/10 ${
                selectedSubId !== 'off' ? 'text-pink-300' : ''
              }`}
              title="字幕切换"
            >
              <Subtitles className="w-4 h-4" />
            </button>
            {showSubMenu && (
              <div className="absolute bottom-10 right-0 w-52 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700 bg-slate-900/95 p-2 shadow-xl z-50">
                <div className="text-[11px] font-medium text-slate-400 px-2 py-1">选择字幕轨道</div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectSubtitle('off');
                    setShowSubMenu(false);
                  }}
                  className={`w-full text-left rounded-lg px-2.5 py-1.5 text-xs ${
                    selectedSubId === 'off' ? 'bg-pink-500 text-white' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  关闭字幕
                </button>
                {playInfo?.subtitles.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    onClick={() => {
                      onSelectSubtitle(s.id);
                      setShowSubMenu(false);
                    }}
                    className={`w-full text-left rounded-lg px-2.5 py-1.5 text-xs truncate ${
                      selectedSubId === s.id ? 'bg-pink-500 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
                {(!playInfo || playInfo.subtitles.length === 0) && (
                  <div className="px-2.5 py-1.5 text-[11px] text-slate-500">未检测到外挂或内封字幕</div>
                )}
              </div>
            )}
          </div>

          <div ref={danmakuMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setShowDanmakuMenu((v) => !v);
                setShowSubMenu(false);
              }}
              className={`flex items-center gap-1 rounded-lg p-1.5 hover:bg-white/10 ${
                danmakuSettings.enabled ? 'text-pink-300' : 'text-slate-500'
              }`}
              title="弹幕设置"
            >
              <Settings2 className="w-4 h-4" />
            </button>
            {showDanmakuMenu && (
              <div className="absolute bottom-10 right-0 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700 bg-slate-900/95 p-3 shadow-xl z-50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white">弹幕显示</span>
                  <ToggleSwitch
                    checked={danmakuSettings.enabled}
                    onChange={(val) => onUpdateDanmakuSettings((d) => ({ ...d, enabled: val }))}
                    size="sm"
                    ariaLabel="弹幕显示"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>不透明度</span>
                    <span>{Math.round(danmakuSettings.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.1}
                    value={danmakuSettings.opacity}
                    onChange={(e) =>
                      onUpdateDanmakuSettings((d) => ({ ...d, opacity: Number(e.target.value) }))
                    }
                    className="w-full accent-pink-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>字体大小</span>
                    <span>{danmakuSettings.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={34}
                    step={2}
                    value={danmakuSettings.fontSize}
                    onChange={(e) =>
                      onUpdateDanmakuSettings((d) => ({ ...d, fontSize: Number(e.target.value) }))
                    }
                    className="w-full accent-pink-500"
                  />
                </div>
                <div>
                  <div className="text-[11px] text-slate-400 mb-1">显示区域</div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { label: '1/3屏', v: 0.35 },
                      { label: '半屏', v: 0.6 },
                      { label: '全屏', v: 0.95 },
                    ].map((opt) => (
                      <button
                        type="button"
                        key={opt.label}
                        onClick={() => onUpdateDanmakuSettings((d) => ({ ...d, areaRatio: opt.v }))}
                        className={`rounded-md py-1 text-[11px] font-medium transition ${
                          Math.abs(danmakuSettings.areaRatio - opt.v) < 0.1
                            ? 'bg-pink-500 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleForceRemux}
            title="无声/黑屏时切换 FFmpeg 兼容转码模式"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 hover:bg-white/10 text-[11px] ${
              forceRemux ? 'bg-amber-500/25 text-amber-300' : 'text-slate-300'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{forceRemux ? '兼容模式中' : '兼容转码'}</span>
          </button>

          {supportsIosNativeFs && playInfo && (
            <button
              type="button"
              onClick={onOpenIosNativeFullscreen}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300"
              title="iOS 原生全屏（不带弹幕）"
            >
              <Smartphone className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="p-1.5 rounded-lg hover:bg-white/10"
            title={isFullscreen ? '退出全屏' : '全屏（保留弹幕）'}
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
