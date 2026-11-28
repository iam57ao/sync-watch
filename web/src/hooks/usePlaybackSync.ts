import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { PlayInfo, PlaybackState } from '../types';

interface Options {
  videoRef: RefObject<HTMLVideoElement | null>;
  playInfo: PlayInfo | null;
  playback: PlaybackState;
  clockOffsetMs: number;
  syncMode: 'auto' | 'manual';
  manualSyncTick: number;
  autoplayBlocked: boolean;
  isDraggingSeekRef: RefObject<boolean>;
  bufferingRef: RefObject<boolean>;
  remuxOffset?: number;
  isRemuxMode?: boolean;
  onRequestRemuxSeek?: (targetMovieTime: number) => void;
  onAutoplayBlocked: () => void;
  onTimeAligned: (movieTime: number) => void;
  onSyncDelta?: (deltaSeconds: number) => void;
}

export function usePlaybackSync({
  videoRef,
  playInfo,
  playback,
  clockOffsetMs,
  syncMode,
  manualSyncTick,
  autoplayBlocked,
  isDraggingSeekRef,
  bufferingRef,
  remuxOffset = 0,
  isRemuxMode = false,
  onRequestRemuxSeek,
  onAutoplayBlocked,
  onTimeAligned,
  onSyncDelta,
}: Options) {
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const clockOffsetRef = useRef(clockOffsetMs);
  clockOffsetRef.current = clockOffsetMs;
  const syncModeRef = useRef(syncMode);
  syncModeRef.current = syncMode;
  const remuxOffsetRef = useRef(remuxOffset);
  remuxOffsetRef.current = remuxOffset;
  const isRemuxModeRef = useRef(isRemuxMode);
  isRemuxModeRef.current = isRemuxMode;
  const onRequestRemuxSeekRef = useRef(onRequestRemuxSeek);
  onRequestRemuxSeekRef.current = onRequestRemuxSeek;
  const onAutoplayBlockedRef = useRef(onAutoplayBlocked);
  onAutoplayBlockedRef.current = onAutoplayBlocked;
  const onTimeAlignedRef = useRef(onTimeAligned);
  onTimeAlignedRef.current = onTimeAligned;
  const onSyncDeltaRef = useRef(onSyncDelta);
  onSyncDeltaRef.current = onSyncDelta;

  const isCatchingUpRef = useRef(false);
  const lastHardSeekAtRef = useRef(0);
  const lastReportedDeltaRef = useRef(0);
  const lastRemuxRequestAtRef = useRef(0);

  const computeTargetTime = useCallback((pb: PlaybackState): number => {
    if (!pb.isPlaying) return pb.baseTime;
    const serverNow = Date.now() + clockOffsetRef.current;
    const elapsed = Math.max(0, (serverNow - pb.updatedAt) / 1000);
    return pb.baseTime + elapsed * pb.playbackRate;
  }, []);

  const resetCatchUp = useCallback(() => {
    isCatchingUpRef.current = false;
  }, []);

  const isAtMediaEnd = useCallback((video: HTMLVideoElement, targetMovieTime: number): boolean => {
    if (!video.ended) return false;
    const localDur = Number.isFinite(video.duration) ? video.duration : 0;
    return localDur <= 0 || targetMovieTime >= remuxOffsetRef.current + localDur - 1.5;
  }, []);

  const seekVideoToMovieTime = useCallback((video: HTMLVideoElement, targetMovieTime: number): boolean => {
    if (!isRemuxModeRef.current) {
      video.currentTime = targetMovieTime;
      return true;
    }

    const offset = remuxOffsetRef.current;
    const localDur = Number.isFinite(video.duration) ? video.duration : 0;
    if (targetMovieTime >= offset - 0.5 && localDur > 0 && targetMovieTime <= offset + Math.max(0, localDur - 1)) {
      video.currentTime = Math.max(0, targetMovieTime - offset);
      return true;
    }

    if (Date.now() - lastRemuxRequestAtRef.current > 1500) {
      lastRemuxRequestAtRef.current = Date.now();
      onRequestRemuxSeekRef.current?.(targetMovieTime);
    }
    return false;
  }, []);

  // Apply authoritative playback state events immediately (1.2s tolerance avoids local echo stutter)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playInfo || playInfo.itemId !== playback.itemId || video.readyState < 1) return;

    const target = computeTargetTime(playback);
    const currentMovieTime = remuxOffsetRef.current + video.currentTime;
    if (Math.abs(currentMovieTime - target) > 1.2) {
      try {
        if (seekVideoToMovieTime(video, target)) {
          lastHardSeekAtRef.current = Date.now();
        }
      } catch {
        // ignore
      }
    }

    isCatchingUpRef.current = false;
    if (playback.isPlaying) {
      if (video.paused && !isAtMediaEnd(video, target)) {
        video.play().catch(() => onAutoplayBlockedRef.current());
      }
      video.playbackRate = playback.playbackRate || 1;
    } else {
      if (!video.paused) video.pause();
      video.playbackRate = playback.playbackRate || 1;
    }
  }, [
    playback.version,
    playback.isPlaying,
    playback.baseTime,
    playback.playbackRate,
    playback.itemId,
    playInfo?.itemId,
    computeTargetTime,
    isAtMediaEnd,
    seekVideoToMovieTime,
    videoRef,
  ]);

  // Force align on explicit manual sync trigger even if playback.version didn't change
  useEffect(() => {
    if (!manualSyncTick) return;
    const video = videoRef.current;
    const pb = playbackRef.current;
    if (!video || !playInfo || playInfo.itemId !== pb.itemId || video.readyState < 1) return;

    const target = computeTargetTime(pb);
    const currentMovieTime = remuxOffsetRef.current + video.currentTime;
    isCatchingUpRef.current = false;
    video.playbackRate = pb.playbackRate || 1;

    if (Math.abs(currentMovieTime - target) > 0.15) {
      try {
        if (seekVideoToMovieTime(video, target)) {
          onTimeAlignedRef.current(target);
          lastHardSeekAtRef.current = Date.now();
        }
      } catch {
        // ignore
      }
    }

    if (pb.isPlaying) {
      if (video.paused && !isAtMediaEnd(video, target)) {
        video.play().catch(() => onAutoplayBlockedRef.current());
      }
    } else if (!video.paused) {
      video.pause();
    }

    lastReportedDeltaRef.current = 0;
    onSyncDeltaRef.current?.(0);
  }, [
    manualSyncTick,
    computeTargetTime,
    isAtMediaEnd,
    seekVideoToMovieTime,
    playInfo,
    videoRef,
  ]);

  // Gentle hysteresis drift correction every 4 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const pb = playbackRef.current;
      if (!video || !playInfo || playInfo.itemId !== pb.itemId || video.readyState < 2) return;
      if (isDraggingSeekRef.current || bufferingRef.current) return;

      const target = computeTargetTime(pb);
      if (isAtMediaEnd(video, target)) {
        isCatchingUpRef.current = false;
        return;
      }
      const currentMovieTime = remuxOffsetRef.current + video.currentTime;
      const diff = target - currentMovieTime;
      const absDiff = Math.abs(diff);

      if (Math.abs(diff - lastReportedDeltaRef.current) >= 0.15) {
        lastReportedDeltaRef.current = diff;
        onSyncDeltaRef.current?.(diff);
      }

      if (syncModeRef.current === 'manual') {
        const baseRate = pb.playbackRate || 1;
        if (Math.abs(video.playbackRate - baseRate) > 0.01) {
          video.playbackRate = baseRate;
        }
        return;
      }

      if (!pb.isPlaying) {
        if (!video.paused) video.pause();
        if (absDiff > 1.0) {
          seekVideoToMovieTime(video, target);
        }
        isCatchingUpRef.current = false;
        return;
      }

      if (video.paused && !autoplayBlocked) {
        video.play().catch(() => onAutoplayBlockedRef.current());
      }

      const baseRate = pb.playbackRate || 1;
      const now = Date.now();

      if (absDiff >= 4.5 && now - lastHardSeekAtRef.current > 10000) {
        seekVideoToMovieTime(video, target);
        video.playbackRate = baseRate;
        lastHardSeekAtRef.current = now;
        isCatchingUpRef.current = false;
      } else if ((!isCatchingUpRef.current && absDiff >= 1.5) || (isCatchingUpRef.current && absDiff >= 0.5)) {
        isCatchingUpRef.current = true;
        video.playbackRate = diff > 0 ? Math.min(2, baseRate + 0.04) : Math.max(0.5, baseRate - 0.04);
      } else {
        isCatchingUpRef.current = false;
        if (Math.abs(video.playbackRate - baseRate) > 0.01) {
          video.playbackRate = baseRate;
        }
      }
    }, 4000);

    return () => window.clearInterval(timer);
  }, [
    playInfo?.itemId,
    autoplayBlocked,
    bufferingRef,
    computeTargetTime,
    isAtMediaEnd,
    seekVideoToMovieTime,
    isDraggingSeekRef,
    videoRef,
  ]);

  return {
    playbackRef,
    computeTargetTime,
    resetCatchUp,
    seekVideoToMovieTime,
  };
}
