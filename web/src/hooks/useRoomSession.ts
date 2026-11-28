import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { apiFetch, getToken } from '../api';
import { formatMediaTime } from '../lib/formatTime';
import { useClockSync } from './useClockSync';
import type { ChatMessage, OnlineMember, PlaybackState, PlaylistItem } from '../types';

export interface RoomDetail {
  id: string;
  name: string;
  hostId: number;
  hostName: string;
  hasPassword: boolean;
  controlMode: 'all' | 'host_only';
  currentItemId: number | null;
}

export function useRoomSession(roomId: string, initialPassword: string | undefined, onLeave: (notice?: string) => void) {
  const socketRef = useRef<Socket | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;
  const initialPasswordRef = useRef(initialPassword);
  initialPasswordRef.current = initialPassword;

  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [roomAccessToken, setRoomAccessToken] = useState<string>('');
  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [playback, setPlayback] = useState<PlaybackState>({
    itemId: null,
    isPlaying: false,
    baseTime: 0,
    updatedAt: Date.now(),
    playbackRate: 1,
    version: 0,
  });
  const [members, setMembers] = useState<OnlineMember[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [latestDanmaku, setLatestDanmaku] = useState<ChatMessage | null>(null);
  const [manualSyncTick, setManualSyncTick] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState('');

  const { clockOffsetMs, rttMs, applySample, pingOnce, runBurstCalibration, clearBurstTimers } = useClockSync();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    let pingInterval: number | undefined;

    const init = async () => {
      try {
        const res = await apiFetch<{
          room: RoomDetail;
          playlist: PlaylistItem[];
          playback: PlaybackState;
          members: OnlineMember[];
          chatHistory: ChatMessage[];
          roomAccessToken?: string;
        }>(`/api/rooms/${roomId}/join`, {
          method: 'POST',
          body: JSON.stringify({ password: initialPasswordRef.current }),
        });

        if (!active) return;
        setRoom(res.room);
        setRoomAccessToken(res.roomAccessToken || '');
        setPlaylist(res.playlist);
        setPlayback(res.playback);
        setMembers(res.members);
        setChatMessages(res.chatHistory);

        const socket = io({
          auth: { token: getToken() },
        });
        socketRef.current = socket;

        socket.on('connect', () => {
          runBurstCalibration(socket, () => active);
          socket.emit(
            'room:join',
            { roomId, password: initialPasswordRef.current },
            (joinAck: {
              ok: boolean;
              error?: string;
              playback?: PlaybackState;
              members?: OnlineMember[];
              chatHistory?: ChatMessage[];
            }) => {
              if (!joinAck.ok) {
                onLeaveRef.current(joinAck.error || '加入房间失败');
                return;
              }
              if (joinAck.playback) setPlayback(joinAck.playback);
              if (joinAck.members) setMembers(joinAck.members);
              if (joinAck.chatHistory) setChatMessages(joinAck.chatHistory);
            }
          );
        });

        pingInterval = window.setInterval(() => pingOnce(socket, false), 45000);

        socket.on('playback:state', (state: PlaybackState) => setPlayback(state));

        socket.on('playlist:updated', (data: { playlist: PlaylistItem[]; currentItemId: number | null }) => {
          setPlaylist(data.playlist);
          setRoom((prev) => (prev ? { ...prev, currentItemId: data.currentItemId } : prev));
        });

        socket.on('room:updated', (updated: RoomDetail) => setRoom(updated));
        socket.on('room:members', (list: OnlineMember[]) => setMembers(list));

        socket.on('chat:message', (msg: ChatMessage) => {
          setChatMessages((prev) => [...prev.slice(-150), msg]);
          if (msg.isDanmaku && !msg.isSystem) {
            setLatestDanmaku(msg);
          }
        });

        socket.on('room:kicked', (data: { reason?: string }) => {
          onLeaveRef.current(data.reason || '你已被移出房间');
        });

        socket.on('room:deleted', () => {
          onLeaveRef.current('房间已被房主或管理员解散');
        });

        socket.on('room:error', (data: { error?: string }) => {
          if (data.error) showToast(data.error);
        });
      } catch (err) {
        if (active) {
          onLeaveRef.current((err as Error).message || '进入房间失败');
        }
      }
    };

    init();

    return () => {
      active = false;
      clearBurstTimers();
      if (pingInterval) window.clearInterval(pingInterval);
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [roomId, clearBurstTimers, pingOnce, runBurstCalibration, showToast]);

  const handleResync = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      showToast('连接尚未就绪，无法同步');
      return;
    }

    setIsSyncing(true);
    const t0 = Date.now();
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setIsSyncing(false);
        showToast('同步请求超时，请检查网络');
      }
    }, 5000);

    socket.emit('playback:sync_request', (res: { playback?: PlaybackState; serverTime?: number }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      setIsSyncing(false);

      if (!res?.playback) {
        showToast('同步失败：未获取到房间进度');
        return;
      }

      const offset =
        typeof res.serverTime === 'number'
          ? applySample(t0, res.serverTime, { forceAccept: true })
          : clockOffsetMs;

      setPlayback(res.playback);
      setManualSyncTick((n) => n + 1);

      if (!res.playback.itemId) {
        showToast('当前房间暂未选择播放片源');
        return;
      }

      const targetTime = res.playback.isPlaying
        ? res.playback.baseTime +
          Math.max(0, (Date.now() + offset - res.playback.updatedAt) / 1000) * (res.playback.playbackRate || 1)
        : res.playback.baseTime;

      showToast(
        res.playback.isPlaying
          ? `已同步至服务器进度 ${formatMediaTime(targetTime)}`
          : `已同步（当前暂停于 ${formatMediaTime(targetTime)}）`
      );
    });
  }, [applySample, clockOffsetMs, showToast]);

  const emitPlayback = useCallback((event: string, payload: Record<string, unknown>) => {
    socketRef.current?.emit(event, payload);
  }, []);

  const sendChatOrDanmaku = useCallback(
    (text: string, isDanmaku: boolean, color: string, mode: 'scroll' | 'top' | 'bottom') => {
      socketRef.current?.emit('chat:send', { text, isDanmaku, color, mode });
    },
    []
  );

  return {
    room,
    roomAccessToken,
    playlist,
    playback,
    members,
    chatMessages,
    latestDanmaku,
    clockOffsetMs,
    rttMs,
    manualSyncTick,
    isSyncing,
    toast,
    showToast,
    handleResync,
    emitPlayback,
    sendChatOrDanmaku,
  };
}
