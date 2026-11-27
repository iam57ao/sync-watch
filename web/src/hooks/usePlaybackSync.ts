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
  onAutoplayBlocked: () => void;
  onTimeAligned: (time: number) => void;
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

  const isCatchingUpRef = useRef(false);
  const lastHardSeekAtRef = useRef(0);
  const lastReportedDeltaRef = useRef(0);

  const computeTargetTime = useCallback((pb: PlaybackState): number => {
    if (!pb.isPlaying) return pb.baseTime;
    const serverNow = Date.now() + clockOffsetRef.current;
    const elapsed = Math.max(0, (serverNow - pb.updatedAt) / 1000);
    return pb.baseTime + elapsed * pb.playbackRate;
  }, []);

  const resetCatchUp = useCallback(() => {
    isCatchingUpRef.current = false;
  }, []);

  // Apply authoritative playback state events immediately (1.2s tolerance avoids local echo stutter)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playInfo || playInfo.itemId !== playback.itemId || video.readyState < 1) return;

    const target = computeTargetTime(playback);
    if (Math.abs(video.currentTime - target) > 1.2) {
      try {
        video.currentTime = target;
        lastHardSeekAtRef.current = Date.now();
      } catch {
        // ignore
      }
    }

    isCatchingUpRef.current = false;
    if (playback.isPlaying) {
      if (video.paused) {
        video.play().catch(onAutoplayBlocked);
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
    onAutoplayBlocked,
    videoRef,
  ]);

  // Force align on explicit manual sync trigger even if playback.version didn't change
  useEffect(() => {
    if (!manualSyncTick) return;
    const video = videoRef.current;
    const pb = playbackRef.current;
    if (!video || !playInfo || playInfo.itemId !== pb.itemId || video.readyState < 1) return;

    const target = computeTargetTime(pb);
    isCatchingUpRef.current = false;
    video.playbackRate = pb.playbackRate || 1;

    if (Math.abs(video.currentTime - target) > 0.15) {
      try {
        video.currentTime = target;
        onTimeAligned(target);
        lastHardSeekAtRef.current = Date.now();
      } catch {
        // ignore
      }
    }

    if (pb.isPlaying) {
      if (video.paused) {
        video.play().catch(onAutoplayBlocked);
      }
    } else if (!video.paused) {
      video.pause();
    }

    lastReportedDeltaRef.current = 0;
    onSyncDelta?.(0);
  }, [manualSyncTick, computeTargetTime, onAutoplayBlocked, onSyncDelta, onTimeAligned, playInfo, videoRef]);

  // Gentle hysteresis drift correction every 4 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const pb = playbackRef.current;
      if (!video || !playInfo || playInfo.itemId !== pb.itemId || video.readyState < 2) return;
      if (isDraggingSeekRef.current || bufferingRef.current) return;

      const target = computeTargetTime(pb);
      const diff = target - video.currentTime;
      const absDiff = Math.abs(diff);

      if (Math.abs(diff - lastReportedDeltaRef.current) >= 0.15) {
        lastReportedDeltaRef.current = diff;
        onSyncDelta?.(diff);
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
          video.currentTime = target;
        }
        isCatchingUpRef.current = false;
        return;
      }

      if (video.paused && !autoplayBlocked) {
        video.play().catch(onAutoplayBlocked);
      }

      const baseRate = pb.playbackRate || 1;
      const now = Date.now();

      if (absDiff >= 4.5 && now - lastHardSeekAtRef.current > 10000) {
        video.currentTime = target;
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
    isDraggingSeekRef,
    onAutoplayBlocked,
    onSyncDelta,
    videoRef,
  ]);

  return {
    playbackRef,
    computeTargetTime,
    resetCatchUp,
  };
}
