import React, { memo, useEffect, useRef, useState } from 'react';
import type { ChatMessage, DanmakuSettings } from '../types';

interface ActiveBullet {
  id: string;
  text: string;
  color: string;
  mode: 'scroll' | 'top' | 'bottom';
  lane: number;
  durationMs: number;
  containerWidth: number;
}

interface Props {
  latestMessage: ChatMessage | null;
  settings: DanmakuSettings;
}

function pickAvailableLane(laneUntil: number[], maxLanes: number, now: number): number {
  const idx = laneUntil.findIndex((t, i) => i < maxLanes && t <= now);
  if (idx !== -1) return idx;
  if (laneUntil.length < maxLanes) return laneUntil.length;
  return Math.floor(Math.random() * maxLanes);
}

const DanmakuOverlayComponent: React.FC<Props> = ({ latestMessage, settings }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [bullets, setBullets] = useState<ActiveBullet[]>([]);
  const scrollLaneUntil = useRef<number[]>([]);
  const topLaneUntil = useRef<number[]>([]);
  const bottomLaneUntil = useRef<number[]>([]);
  const seenIds = useRef<Set<string>>(new Set());
  const timersRef = useRef<Set<number>>(new Set());

  const clearAllTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current.clear();
  };

  useEffect(() => {
    return () => clearAllTimers();
  }, []);

  useEffect(() => {
    if (!settings.enabled) {
      clearAllTimers();
      setBullets([]);
    }
  }, [settings.enabled]);

  useEffect(() => {
    if (!latestMessage || !latestMessage.isDanmaku || latestMessage.isSystem) return;
    if (seenIds.current.has(latestMessage.id)) return;

    seenIds.current.add(latestMessage.id);
    if (seenIds.current.size > 300) {
      const first = seenIds.current.values().next().value;
      if (first) seenIds.current.delete(first);
    }

    const activeSettings = settingsRef.current;
    if (!activeSettings.enabled) return;

    const containerHeight = containerRef.current?.clientHeight || 400;
    const containerWidth = containerRef.current?.clientWidth || 640;
    const usableHeight = Math.max(120, containerHeight * activeSettings.areaRatio);
    const laneHeight = Math.round(activeSettings.fontSize * 1.45);
    const maxLanes = Math.max(3, Math.floor(usableHeight / laneHeight));
    const now = Date.now();

    let chosenLane = 0;
    let durationMs = 4200;

    if (latestMessage.mode === 'scroll') {
      chosenLane = pickAvailableLane(scrollLaneUntil.current, maxLanes, now);
      durationMs = activeSettings.speedSeconds * 1000;
      scrollLaneUntil.current[chosenLane] = now + Math.min(2200, Math.max(900, latestMessage.text.length * 110));
    } else if (latestMessage.mode === 'top') {
      chosenLane = pickAvailableLane(topLaneUntil.current, maxLanes, now);
      topLaneUntil.current[chosenLane] = now + durationMs;
    } else {
      chosenLane = pickAvailableLane(bottomLaneUntil.current, maxLanes, now);
      bottomLaneUntil.current[chosenLane] = now + durationMs;
    }

    const bullet: ActiveBullet = {
      id: latestMessage.id,
      text: latestMessage.text,
      color: latestMessage.color,
      mode: latestMessage.mode,
      lane: chosenLane,
      durationMs,
      containerWidth,
    };

    setBullets((prev) => [...prev, bullet]);
    const timeoutId = window.setTimeout(() => {
      timersRef.current.delete(timeoutId);
      setBullets((prev) => prev.filter((b) => b.id !== bullet.id));
    }, durationMs + 250);
    timersRef.current.add(timeoutId);
  }, [latestMessage]);

  if (!settings.enabled) return null;

  const laneHeight = Math.round(settings.fontSize * 1.45);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 overflow-hidden z-20 select-none"
      style={{ opacity: settings.opacity }}
    >
      {bullets.map((b) => {
        if (b.mode === 'scroll') {
          return (
            <div
              key={b.id}
              className="absolute left-full whitespace-nowrap font-bold tracking-wide"
              style={
                {
                  top: `${8 + b.lane * laneHeight}px`,
                  color: b.color,
                  fontSize: `${settings.fontSize}px`,
                  textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.75)',
                  '--dm-w': `${b.containerWidth}px`,
                  animation: `danmaku-scroll ${b.durationMs}ms linear forwards`,
                } as React.CSSProperties
              }
            >
              {b.text}
            </div>
          );
        }

        const isTop = b.mode === 'top';
        return (
          <div
            key={b.id}
            className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap font-bold tracking-wide text-center"
            style={{
              ...(isTop
                ? { top: `${12 + b.lane * laneHeight}px` }
                : { bottom: `${56 + b.lane * laneHeight}px` }),
              color: b.color,
              fontSize: `${settings.fontSize}px`,
              textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.75)',
            }}
          >
            {b.text}
          </div>
        );
      })}
    </div>
  );
};

export const DanmakuOverlay = memo(DanmakuOverlayComponent);
