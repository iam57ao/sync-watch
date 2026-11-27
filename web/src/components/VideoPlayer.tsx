import React, { useCallback, useEffect, useRef, useState } from 'react';
import ASS from 'assjs';
import { Play, Minimize, Send, AlertTriangle, Loader2 } from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { usePlaybackSync } from '../hooks/usePlaybackSync';
import { createMediaEngine, type MediaEngine } from '../lib/mediaEngine';
import { DanmakuOverlay } from './DanmakuOverlay';
import { PlayerControls } from './PlayerControls';
import { ToggleSwitch } from './ToggleSwitch';
import type { ChatMessage, DanmakuSettings, PlayInfo, PlaybackState } from '../types';

interface Props {
  playInfo: PlayInfo | null;
  loadingMedia: boolean;
  mediaError: string;
  playback: PlaybackState;
  clockOffsetMs: number;
  syncMode: 'auto' | 'manual';
  manualSyncTick: number;
  isSyncing?: boolean;
  canControl: boolean;
  isMutedInRoom: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  forceRemux: boolean;
  onToggleForceRemux: () => void;
  onPlay: (time: number) => void;
  onPause: (time: number) => void;
  onSeek: (time: number) => void;
  onRateChange: (rate: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onResync: () => void;
  onSendDanmaku: (text: string, color: string, mode: 'scroll' | 'top' | 'bottom') => void;
  latestDanmaku: ChatMessage | null;
  onSyncDelta?: (deltaSeconds: number) => void;
}

export const VideoPlayer: React.FC<Props> = ({
  playInfo,
  loadingMedia,
  mediaError,
  playback,
  clockOffsetMs,
  syncMode,
  manualSyncTick,
  isSyncing = false,
  canControl,
  isMutedInRoom,
  hasPrev,
  hasNext,
  forceRemux,
  onToggleForceRemux,
  onPlay,
  onPause,
  onSeek,
  onRateChange,
  onPrev,
  onNext,
  onResync,
  onSendDanmaku,
  latestDanmaku,
  onSyncDelta,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const assContainerRef = useRef<HTMLDivElement | null>(null);
  const assInstanceRef = useRef<ASS | null>(null);
  const engineRef = useRef<MediaEngine | null>(null);

  const isDraggingSeekRef = useRef(false);
  const bufferingRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);

  const [isPlayingLocal, setIsPlayingLocal] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playerErr, setPlayerErr] = useState('');
  const [selectedSubId, setSelectedSubId] = useState<string>('off');
  const [vttBlobUrl, setVttBlobUrl] = useState<string | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);

  const [dmText, setDmText] = useState('');
  const [dmColor, setDmColor] = useState('#ffffff');
  const [dmMode, setDmMode] = useState<'scroll' | 'top' | 'bottom'>('scroll');
  const [danmakuSettings, setDanmakuSettings] = useState<DanmakuSettings>({
    enabled: true,
    opacity: 0.9,
    fontSize: 22,
    areaRatio: 0.6,
    speedSeconds: 9,
  });

  const {
    isFullscreen,
    isWebFullscreen,
    setIsWebFullscreen,
    supportsIosNativeFs,
    toggleFullscreen,
    openIosNativeFullscreen,
  } = useFullscreen(wrapperRef, videoRef);

  const handleAutoplayBlocked = useCallback(() => setAutoplayBlocked(true), []);

  const { playbackRef, computeTargetTime, resetCatchUp } = usePlaybackSync({
    videoRef,
    playInfo,
    playback,
    clockOffsetMs,
    syncMode,
    manualSyncTick,
    autoplayBlocked,
    isDraggingSeekRef,
    bufferingRef,
    onAutoplayBlocked: handleAutoplayBlocked,
    onTimeAligned: setCurrentTime,
    onSyncDelta,
  });

  // Load media engine whenever playInfo changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    engineRef.current?.destroy();
    engineRef.current = null;
    setPlayerErr('');
    setAutoplayBlocked(false);
    resetCatchUp();

    if (!playInfo) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      setIsPlayingLocal(false);
      setBuffering(false);
      setDuration(0);
      setCurrentTime(0);
      return;
    }

    setSelectedSubId(playInfo.subtitles.length > 0 ? playInfo.subtitles[0].id : 'off');

    const engine = createMediaEngine(playInfo.mode);
    engineRef.current = engine;
    engine.attach(video, playInfo.playUrl, {
      onReady: () => {
        const target = computeTargetTime(playbackRef.current);
        if (Number.isFinite(target) && target > 0.2) {
          try {
            video.currentTime = target;
          } catch {
            // ignore
          }
        }
        video.playbackRate = playbackRef.current.playbackRate || 1;
        if (playbackRef.current.isPlaying) {
          video.play().catch(handleAutoplayBlocked);
        } else {
          video.pause();
        }
      },
      onError: (msg) => setPlayerErr(msg),
    });

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [playInfo?.itemId, playInfo?.playUrl, playInfo?.mode, computeTargetTime, handleAutoplayBlocked, playbackRef, resetCatchUp]);

  // Subtitle loading (VTT / ASS)
  useEffect(() => {
    const video = videoRef.current;
    const container = assContainerRef.current;
    let revokedUrl: string | null = null;
    let cancelled = false;

    assInstanceRef.current?.destroy();
    assInstanceRef.current = null;
    setVttBlobUrl(null);

    if (!video || !playInfo || selectedSubId === 'off') return;
    const track = playInfo.subtitles.find((s) => s.id === selectedSubId);
    if (!track) return;

    fetch(track.url)
      .then((r) => {
        if (!r.ok) throw new Error('字幕加载失败');
        return r.text();
      })
      .then((text) => {
        if (cancelled) return;
        if (track.format === 'ass' && container) {
          assInstanceRef.current = new ASS(text, video, {
            container,
            resampling: 'video_height',
          });
        } else {
          const blob = new Blob([text], { type: 'text/vtt' });
          revokedUrl = URL.createObjectURL(blob);
          setVttBlobUrl(revokedUrl);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      assInstanceRef.current?.destroy();
      assInstanceRef.current = null;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [selectedSubId, playInfo?.itemId, playInfo?.playUrl]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const bumpControls = () => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (isPlayingLocal) setControlsVisible(false);
    }, 3500);
  };

  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video || !canControl || !playInfo) return;
    if (playback.isPlaying) onPause(video.currentTime);
    else onPlay(video.currentTime);
  };

  const handleVideoSurfaceClick = () => {
    const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    if (isCoarsePointer) {
      if (!controlsVisible) bumpControls();
      else setControlsVisible(false);
      return;
    }
    togglePlayPause();
  };

  const handleVolumeChange = (val: number) => {
    const video = videoRef.current;
    setVolume(val);
    setMuted(val === 0);
    if (video) {
      video.volume = val;
      video.muted = val === 0;
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    const next = !muted;
    setMuted(next);
    if (video) video.muted = next;
  };

  const handleQuickDanmaku = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmText.trim() || isMutedInRoom) return;
    onSendDanmaku(dmText.trim(), dmColor, dmMode);
    setDmText('');
  };

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3">
      <div
        ref={wrapperRef}
        onMouseMove={bumpControls}
        onMouseLeave={() => isPlayingLocal && setControlsVisible(false)}
        className={
          isWebFullscreen
            ? 'fixed inset-0 z-[100] w-screen h-[100dvh] bg-black overflow-hidden flex items-center justify-center'
            : 'relative w-full aspect-video bg-black rounded-xl sm:rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-800 shadow-xl sm:shadow-2xl group'
        }
      >
        <video
          ref={videoRef}
          playsInline
          webkit-playsinline="true"
          crossOrigin="anonymous"
          onClick={handleVideoSurfaceClick}
          onPlay={() => setIsPlayingLocal(true)}
          onPause={() => setIsPlayingLocal(false)}
          onWaiting={() => {
            bufferingRef.current = true;
            setBuffering(true);
          }}
          onCanPlay={() => {
            bufferingRef.current = false;
            setBuffering(false);
          }}
          onPlaying={() => {
            bufferingRef.current = false;
            setBuffering(false);
          }}
          onTimeUpdate={() => {
            if (!isDraggingSeekRef.current && videoRef.current) {
              setCurrentTime(videoRef.current.currentTime);
            }
          }}
          onLoadedMetadata={() => {
            if (videoRef.current) {
              setDuration(videoRef.current.duration || playInfo?.probe?.duration || 0);
              videoRef.current.volume = volume;
              videoRef.current.muted = muted;
            }
          }}
          onError={() => {
            if (playInfo) setPlayerErr('视频加载或解码失败，可尝试右下角「兼容转码」');
          }}
          className="w-full h-full object-contain bg-black cursor-pointer"
        >
          {vttBlobUrl && <track kind="subtitles" src={vttBlobUrl} default label="字幕" />}
        </video>

        <div ref={assContainerRef} className="pointer-events-none absolute inset-0 z-10 overflow-hidden" />
        <DanmakuOverlay latestMessage={latestDanmaku} settings={danmakuSettings} />

        {isWebFullscreen && (
          <button
            onClick={() => setIsWebFullscreen(false)}
            className="absolute top-3 left-3 z-40 rounded-full bg-black/60 border border-white/20 px-3 py-1.5 text-xs text-white backdrop-blur flex items-center gap-1.5"
          >
            <Minimize className="w-3.5 h-3.5" />
            退出全屏
          </button>
        )}

        {!playInfo && !loadingMedia && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/85 text-slate-300 p-6 text-center">
            <Play className="w-12 h-12 sm:w-14 sm:h-14 text-pink-400/70 mb-3" />
            <p className="text-sm font-medium text-slate-200">尚未选择播放片源</p>
            <p className="text-xs text-slate-400 mt-1">请在「片单」中添加 OpenList / 本地文件 / 网页视频流</p>
          </div>
        )}

        {(loadingMedia || buffering) && playInfo && !mediaError && !playerErr && (
          <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/40">
            <Loader2 className="w-9 h-9 text-pink-400 animate-spin mb-2" />
            <span className="text-xs text-slate-200 bg-black/60 px-3 py-1 rounded-full">
              {loadingMedia ? '正在解析片源与音轨兼容封装...' : '缓冲中...'}
            </span>
          </div>
        )}

        {(mediaError || playerErr) && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/80 p-5 text-center">
            <AlertTriangle className="w-9 h-9 text-amber-400 mb-2" />
            <p className="text-xs sm:text-sm text-red-300 max-w-md">{mediaError || playerErr}</p>
            <div className="flex gap-2 mt-4">
              <button
                onClick={onResync}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-1.5 text-xs text-white"
              >
                重试加载
              </button>
              {!forceRemux && (
                <button
                  onClick={onToggleForceRemux}
                  className="rounded-xl bg-pink-500 hover:bg-pink-400 px-3.5 py-1.5 text-xs text-white"
                >
                  启用 FFmpeg 兼容转码
                </button>
              )}
            </div>
          </div>
        )}

        {autoplayBlocked && playInfo && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
            <button
              onClick={() => {
                setAutoplayBlocked(false);
                const video = videoRef.current;
                if (video) {
                  video.currentTime = computeTargetTime(playbackRef.current);
                  video.play().catch(() => {});
                }
              }}
              className="flex items-center gap-2 rounded-2xl bg-pink-500 hover:bg-pink-400 px-5 py-3 text-sm font-semibold text-white shadow-xl"
            >
              <Play className="w-5 h-5 fill-current" />
              点击加入同步播放
            </button>
          </div>
        )}

        <PlayerControls
          playInfo={playInfo}
          playback={playback}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          muted={muted}
          canControl={canControl}
          hasPrev={hasPrev}
          hasNext={hasNext}
          forceRemux={forceRemux}
          isFullscreen={isFullscreen}
          isWebFullscreen={isWebFullscreen}
          supportsIosNativeFs={supportsIosNativeFs}
          controlsVisible={controlsVisible}
          isPlayingLocal={isPlayingLocal}
          isSyncing={isSyncing}
          selectedSubId={selectedSubId}
          danmakuSettings={danmakuSettings}
          onSelectSubtitle={setSelectedSubId}
          onUpdateDanmakuSettings={setDanmakuSettings}
          onSeekStart={() => {
            isDraggingSeekRef.current = true;
            bumpControls();
          }}
          onSeekChange={setCurrentTime}
          onSeekCommit={(val) => {
            isDraggingSeekRef.current = false;
            if (canControl) {
              if (videoRef.current) videoRef.current.currentTime = val;
              onSeek(val);
            }
          }}
          onSeekCancel={() => {
            isDraggingSeekRef.current = false;
          }}
          onTogglePlayPause={togglePlayPause}
          onPrev={onPrev}
          onNext={onNext}
          onToggleMute={toggleMute}
          onVolumeChange={handleVolumeChange}
          onResync={() => {
            bumpControls();
            onResync();
          }}
          onRateChange={onRateChange}
          onToggleForceRemux={onToggleForceRemux}
          onOpenIosNativeFullscreen={openIosNativeFullscreen}
          onToggleFullscreen={toggleFullscreen}
        />
      </div>

      {/* Quick Danmaku Bar */}
      <form
        onSubmit={handleQuickDanmaku}
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 px-3 sm:px-3.5 py-2.5 shadow-xs"
      >
        <div
          onClick={() => setDanmakuSettings((d) => ({ ...d, enabled: !d.enabled }))}
          className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer select-none transition ${
            danmakuSettings.enabled
              ? 'border-pink-400/50 bg-pink-500/12 text-pink-700 dark:text-pink-200'
              : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          <span>弹幕</span>
          <ToggleSwitch
            checked={danmakuSettings.enabled}
            onChange={(val) => setDanmakuSettings((d) => ({ ...d, enabled: val }))}
            size="sm"
            ariaLabel="弹幕开关"
          />
        </div>

        <select
          value={dmMode}
          onChange={(e) => setDmMode(e.target.value as 'scroll' | 'top' | 'bottom')}
          className="rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-2 py-1 text-xs text-slate-700 dark:text-slate-300"
        >
          <option value="scroll">滚动</option>
          <option value="top">顶部</option>
          <option value="bottom">底部</option>
        </select>

        <div className="flex items-center gap-1">
          {['#ffffff', '#f472b6', '#38bdf8', '#fb7185', '#facc15', '#4ade80'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setDmColor(c)}
              className={`w-4 h-4 rounded-full border transition ${
                dmColor === c
                  ? 'border-slate-900 dark:border-white scale-115 ring-2 ring-pink-400/50'
                  : 'border-slate-300 dark:border-slate-700 opacity-75 hover:opacity-100'
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>

        <input
          type="text"
          disabled={isMutedInRoom}
          value={dmText}
          onChange={(e) => setDmText(e.target.value)}
          placeholder={isMutedInRoom ? '你已被禁言，无法发送弹幕' : '发一条实时吐槽弹幕...'}
          className="flex-1 min-w-[150px] rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-3 py-1.5 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-pink-400 disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={isMutedInRoom || !dmText.trim()}
          className="flex items-center gap-1.5 rounded-xl bg-pink-500 hover:bg-pink-400 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 transition shadow-xs"
        >
          <Send className="w-3.5 h-3.5" />
          发射
        </button>
      </form>
    </div>
  );
};
