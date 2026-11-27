import { useCallback, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

export function useClockSync() {
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);

  const offsetRef = useRef(0);
  const bestRttRef = useRef(Infinity);
  const initializedRef = useRef(false);

  const applySample = useCallback((t0: number, serverTime: number, options: { forceAccept?: boolean; isBurst?: boolean } = {}) => {
    const t1 = Date.now();
    const rtt = Math.max(0, t1 - t0);
    const sampleOffset = serverTime - (t0 + rtt / 2);

    if (!initializedRef.current || options.forceAccept) {
      initializedRef.current = true;
      bestRttRef.current = options.forceAccept ? rtt : Math.min(bestRttRef.current, rtt);
      offsetRef.current = sampleOffset;
      setRttMs(rtt);
      setClockOffsetMs(sampleOffset);
      return sampleOffset;
    }

    if (options.isBurst) {
      if (rtt < bestRttRef.current) {
        bestRttRef.current = rtt;
        offsetRef.current = sampleOffset;
        setRttMs(rtt);
        setClockOffsetMs(sampleOffset);
      }
      return offsetRef.current;
    }

    if (rtt > bestRttRef.current * 2 + 150) {
      return offsetRef.current;
    }

    bestRttRef.current = Math.min(bestRttRef.current, rtt);
    const smoothed = offsetRef.current * 0.8 + sampleOffset * 0.2;
    offsetRef.current = smoothed;
    setRttMs(rtt);
    setClockOffsetMs(smoothed);
    return smoothed;
  }, []);

  const pingOnce = useCallback(
    (socket: Socket, isBurst = false) => {
      const t0 = Date.now();
      socket.emit('sync:ping', t0, (pong: { clientTime: number; serverTime: number }) => {
        if (typeof pong?.serverTime === 'number') {
          applySample(t0, pong.serverTime, { isBurst });
        }
      });
    },
    [applySample]
  );

  const runBurstCalibration = useCallback(
    (socket: Socket, isActive: () => boolean) => {
      bestRttRef.current = Infinity;
      initializedRef.current = false;
      pingOnce(socket, true);
      window.setTimeout(() => isActive() && pingOnce(socket, true), 300);
      window.setTimeout(() => isActive() && pingOnce(socket, true), 600);
    },
    [pingOnce]
  );

  return {
    clockOffsetMs,
    rttMs,
    applySample,
    pingOnce,
    runBurstCalibration,
  };
}
