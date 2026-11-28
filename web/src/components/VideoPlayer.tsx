import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Minimize, Send, AlertTriangle, Loader2 } from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { usePlaybackSync } from '../hooks/usePlaybackSync';
import { createMediaEngine, type MediaEngine } from '../lib/mediaEngine';
import { shiftAssTimestamps, shiftVttTimestamps } from '../lib/subtitleShift';
import { DanmakuOverlay } from './DanmakuOverlay';
import { PlayerControls } from './PlayerControls';
import { ToggleSwitch } from './ToggleSwitch';
import { DANMAKU_COLORS, DanmakuStyleControls } from './ui/DanmakuStyleControls';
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
  onEnded?: (itemId: number, movieTime: number) => void;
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
  onEnded,
  onSendDanmaku,
  latestDanmaku,
  onSyncDelta,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const assContainerRef = useRef<HTMLDivElement | null>(null);
  const assInstanceRef = useRef<{ destroy(): void } | null>(null);
  const engineRef = useRef<MediaEngine | null>(null);

  const isDraggingSeekRef = useRef(false);
  const bufferingRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);

  const [isPlayingLocal, setIsPlayingLocal] = useState(false);
  const isPlayingLocalRef = useRef(false);
  isPlayingLocalRef.current = isPlayingLocal;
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
  const [remuxState, setRemuxState] = useState<{ key: string; offset: number }>({ key: '', offset: 0 });

  const isRemuxMode = playInfo?.mode === 'remux-hls';
  const playKey = playInfo ? `${playInfo.itemId}:${playInfo.playUrl}` : '';
  const remuxOffset = isRemuxMode && remuxState.key === playKey ? remuxState.offset : 0;
  const remuxOffsetRef = useRef(0);
  remuxOffsetRef.current = remuxOffset;

  const [dmText, setDmText] = useState('');
  const [dmColor, setDmColor] = useState(DANMAKU_COLORS[0]);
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

  const requestRemuxSeek = useCallback(
    (targetMovieTime: number) => {
      if (!playKey || !isRemuxMode) return;
      const nextOffset = Math.max(0, Math.floor(targetMovieTime / 10) * 10);
      setRemuxState((prev) => (prev.key === playKey && prev.offset === nextOffset ? prev : { key: playKey, offset: nextOffset }));
    },
    [playKey, isRemuxMode]
  );

  const { playbackRef, computeTargetTime, resetCatchUp, seekVideoToMovieTime } = usePlaybackSync({
    videoRef,
    playInfo,
    playback,
    clockOffsetMs,
    syncMode,
    manualSyncTick,
    autoplayBlocked,
    isDraggingSeekRef,
    bufferingRef,
    remuxOffset,
    isRemuxMode,
    onRequestRemuxSeek: requestRemuxSeek,
    onAutoplayBlocked: handleAutoplayBlocked,
    onTimeAligned: setCurrentTime,
    onSyncDelta,
  });

  // Initialize remux offset & probe duration when playInfo changes
  useEffect(() => {
    if (!playInfo) {
      setRemuxState({ key: '', offset: 0 });
      setDuration(0);
      setCurrentTime(0);
      return;
    }
    setSelectedSubId(playInfo.subtitles.length > 0 ? playInfo.subtitles[0].id : 'off');
    setDuration(playInfo.probe?.duration || 0);
    setCurrentTime(0);
    if (playInfo.mode === 'remux-hls') {
      const target = playbackRef.current.itemId === playInfo.itemId ? computeTargetTime(playbackRef.current) : 0;
      const initialOffset = target >= 20 ? Math.floor(target / 10) * 10 : 0;
      setRemuxState({ key: playKey, offset: initialOffset });
    } else {
      setRemuxState({ key: playKey, offset: 0 });
    }
  }, [playKey, playInfo, computeTargetTime, playbackRef]);

  // Load media engine whenever playInfo or remuxOffset changes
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

    if (playInfo.mode === 'remux-hls' && remuxState.key !== playKey) {
      return;
    }

    const activeOffset = playInfo.mode === 'remux-hls' ? remuxOffset : 0;
    const effectiveUrl =
      playInfo.mode === 'remux-hls' && activeOffset > 0
        ? `${playInfo.playUrl}${playInfo.playUrl.includes('?') ? '&' : '?'}start=${activeOffset}`
        : playInfo.playUrl;

    const engine = createMediaEngine(playInfo.mode);
    engineRef.current = engine;
    engine.attach(video, effectiveUrl, {
      onReady: () => {
        const pb = playbackRef.current;
        const target = pb.itemId === playInfo.itemId ? computeTargetTime(pb) : 0;
        const localTarget = Math.max(0, target - activeOffset);
        if (Number.isFinite(localTarget) && localTarget > 0.2) {
          try {
            video.currentTime = localTarget;
          } catch {
            // ignore
          }
        }
        video.playbackRate = pb.playbackRate || 1;
        if (pb.itemId === playInfo.itemId && pb.isPlaying) {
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
  }, [playKey, remuxOffset, remuxState.key, playInfo, computeTargetTime, handleAutoplayBlocked, playbackRef, resetCatchUp]);

  // Subtitle loading (VTT / ASS) with automatic remux offset shifting
  useEffect(() => {
    const video = videoRef.current;
    const container = assContainerRef.current;
    let revokedUrl: string | null = null;
    let cancelled = false;

    assInstanceRef.current?.destroy();
    assInstanceRef.current = null;
    setVttBlobUrl(null);

    if (!video || !playInfo || selectedSubId === 'off') return;
    if (playInfo.mode === 'remux-hls' && remuxState.key !== playKey) return;
    const track = playInfo.subtitles.find((s) => s.id === selectedSubId);
    if (!track) return;

    const activeOffset = playInfo.mode === 'remux-hls' ? remuxOffset : 0;

    fetch(track.url)
      .then((r) => {
        if (!r.ok) throw new Error('字幕加载失败');
        return r.text();
      })
      .then(async (text) => {
        if (cancelled) return;
        const shiftedText =
          activeOffset > 0
            ? track.format === 'ass'
              ? shiftAssTimestamps(text, activeOffset)
              : shiftVttTimestamps(text, activeOffset)
            : text;

        if (track.format === 'ass' && container) {
          const { default: ASS } = await import('assjs');
          if (cancelled) return;
          assInstanceRef.current = new ASS(shiftedText, video, {
            container,
            resampling: 'video_height',
          });
        } else {
          const blob = new Blob([shiftedText], { type: 'text/vtt' });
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
  }, [selectedSubId, playKey, remuxOffset, remuxState.key, playInfo]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const bumpControls = () => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (isPlayingLocalRef.current) setControlsVisible(false);
    }, 3500);
  };

  const syncDurationFromVideo = (v: HTMLVideoElement) => {
    const rawDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    const probed = playInfo?.probe?.duration || 0;
    if (isRemuxMode) {
      setDuration(Math.max(probed, remuxOffsetRef.current + rawDur));
    } else {
      setDuration(rawDur > 0 ? rawDur : probed);
    }
  };

  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video || !canControl || !playInfo) return;
    const movieTime = remuxOffsetRef.current + video.currentTime;
    if (playback.isPlaying) {
      onPause(movieTime);
    } else if (video.ended || (duration > 0 && movieTime >= duration - 1)) {
      if (isRemuxMode && remuxOffsetRef.current > 0) {
        requestRemuxSeek(0);
      } else {
        video.currentTime = 0;
      }
      onPlay(0);
    } else {
      onPlay(movieTime);
    }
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

  const shortcutCtxRef = useRef({
    canControl,
    hasPlayInfo: Boolean(playInfo),
    duration,
    volume,
    muted,
    togglePlayPause,
    toggleMute,
    toggleFullscreen,
    handleVolumeChange,
    onSeek,
    seekVideoToMovieTime,
    bumpControls,
  });
  shortcutCtxRef.current = {
    canControl,
    hasPlayInfo: Boolean(playInfo),
    duration,
    volume,
    muted,
    togglePlayPause,
    toggleMute,
    toggleFullscreen,
    handleVolumeChange,
    onSeek,
    seekVideoToMovieTime,
    bumpControls,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const ctx = shortcutCtxRef.current;
      const video = videoRef.current;
      if (!ctx.hasPlayInfo || !video) return;

      const seekRelative = (delta: number) => {
        if (!ctx.canControl) return;
        const maxDur = ctx.duration > 0 ? ctx.duration : 1e9;
        const movieNow = remuxOffsetRef.current + video.currentTime;
        const nextVal = Math.max(0, Math.min(maxDur, movieNow + delta));
        ctx.seekVideoToMovieTime(video, nextVal);
        setCurrentTime(nextVal);
        ctx.onSeek(nextVal);
        ctx.bumpControls();
      };

      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          if (ctx.canControl) {
            e.preventDefault();
            ctx.togglePlayPause();
            ctx.bumpControls();
          }
          break;
        case 'ArrowLeft':
          if (ctx.canControl) {
            e.preventDefault();
            seekRelative(-5);
          }
          break;
        case 'ArrowRight':
          if (ctx.canControl) {
            e.preventDefault();
            seekRelative(5);
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          ctx.handleVolumeChange(Math.min(1, Math.round((ctx.muted ? 0 : ctx.volume) * 20 + 2) / 20));
          ctx.bumpControls();
          break;
        case 'ArrowDown':
          e.preventDefault();
          ctx.handleVolumeChange(Math.max(0, Math.round((ctx.muted ? 0 : ctx.volume) * 20 - 2) / 20));
          ctx.bumpControls();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          ctx.toggleMute();
          ctx.bumpControls();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          ctx.toggleFullscreen();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3">
      <div
        ref={wrapperRef}
        onMouseMove={bumpControls}
        onMouseLeave={() => isPlayingLocal && setControlsVisible(false)}
        className={
          isWebFullscreen
            ? 'fixed inset-0 z-[100] w-screen h-[100dvh] bg-black overflow-hidden flex items-center justify-center'
            : 'relative w-full aspect-video bg-black rounded-xl sm:rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-lg sm:shadow-xl group'
        }
      >
        <video
          ref={videoRef}
          playsInline
          webkit-playsinline="true"
          crossOrigin={playInfo?.playUrl.startsWith('/') ? 'anonymous' : undefined}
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
              setCurrentTime(remuxOffsetRef.current + videoRef.current.currentTime);
            }
          }}
          onDurationChange={() => {
            if (videoRef.current) syncDurationFromVideo(videoRef.current);
          }}
          onLoadedMetadata={() => {
            if (videoRef.current) {
              syncDurationFromVideo(videoRef.current);
              videoRef.current.volume = volume;
              videoRef.current.muted = muted;
            }
          }}
          onEnded={() => {
            const video = videoRef.current;
            const movieTime = remuxOffsetRef.current + (video?.currentTime || 0);
            if (isRemuxMode && playInfo?.probe?.duration && movieTime < playInfo.probe.duration - 5) {
              return;
            }
            setIsPlayingLocal(false);
            if (playInfo) {
              onEnded?.(playInfo.itemId, movieTime);
            }
          }}
          onError={() => {
            if (playInfo) setPlayerErr('视频加载或解码失败，可尝试右下角「兼容转码」');
          }}
          className="w-full h-full object-contain bg-black cursor-pointer"
        >
          {vttBlobUrl && <track key={vttBlobUrl} kind="subtitles" src={vttBlobUrl} default label="字幕" />}
        </video>

        <div ref={assContainerRef} className="pointer-events-none absolute inset-0 z-10 overflow-hidden" />
        <DanmakuOverlay latestMessage={latestDanmaku} settings={danmakuSettings} />

        {isWebFullscreen && (
          <button
            type="button"
            onClick={() => setIsWebFullscreen(false)}
            className="absolute top-3 left-3 z-40 h-8 rounded-lg bg-black/60 hover:bg-black/75 border border-white/20 px-3 text-xs font-medium text-white backdrop-blur inline-flex items-center gap-1.5 transition"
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
                type="button"
                onClick={onResync}
                className="h-8 inline-flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 px-3.5 text-xs font-medium text-white transition"
              >
                重试加载
              </button>
              {!forceRemux && (
                <button
                  type="button"
                  onClick={onToggleForceRemux}
                  className="h-8 inline-flex items-center justify-center rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-3.5 text-xs font-medium text-white shadow-xs transition"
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
              type="button"
              onClick={() => {
                setAutoplayBlocked(false);
                const video = videoRef.current;
                if (video) {
                  const target = computeTargetTime(playbackRef.current);
                  seekVideoToMovieTime(video, target);
                  video.play().catch(() => {});
                }
              }}
              className="flex items-center gap-2 rounded-xl bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-5 py-3 text-sm font-semibold text-white shadow-xl active:scale-[0.98] transition"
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
              const video = videoRef.current;
              if (video) {
                seekVideoToMovieTime(video, val);
              }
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
        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 px-3 sm:px-3.5 py-2.5 shadow-xs"
      >
        <div
          onClick={() => setDanmakuSettings((d) => ({ ...d, enabled: !d.enabled }))}
          title="控制播放器画面上是否显示弹幕"
          className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer select-none transition ${
            danmakuSettings.enabled
              ? 'border-pink-400/50 bg-pink-500/12 text-pink-700 dark:text-pink-200'
              : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          <span>显示弹幕</span>
          <ToggleSwitch
            checked={danmakuSettings.enabled}
            onChange={(val) => setDanmakuSettings((d) => ({ ...d, enabled: val }))}
            size="sm"
            ariaLabel="弹幕开关"
          />
        </div>

        <DanmakuStyleControls
          mode={dmMode}
          color={dmColor}
          onModeChange={setDmMode}
          onColorChange={setDmColor}
        />

        <input
          type="text"
          disabled={isMutedInRoom}
          value={dmText}
          onChange={(e) => setDmText(e.target.value)}
          placeholder={isMutedInRoom ? '你已被禁言，无法发送弹幕' : '发一条实时吐槽弹幕...'}
          className="flex-1 min-w-[150px] h-9 sm:h-8 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 disabled:opacity-50 transition"
        />

        <button
          type="submit"
          disabled={isMutedInRoom || !dmText.trim()}
          className="h-9 sm:h-8 inline-flex items-center gap-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-3.5 text-xs font-medium text-white shadow-xs active:scale-[0.98] disabled:opacity-40 transition"
        >
          <Send className="w-3.5 h-3.5" />
          发射
        </button>
      </form>
    </div>
  );
};
