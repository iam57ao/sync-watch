import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, ListVideo, Users, XCircle, ListEnd, PauseCircle } from 'lucide-react';
import { apiFetch } from '../api';
import { useRoomSession } from '../hooks/useRoomSession';
import { copyText } from '../lib/clipboard';
import { getSameFolderSiblings } from '../lib/playlistFolders';
import { useTheme } from '../theme';
import { VideoPlayer } from '../components/VideoPlayer';
import { ChatPanel } from '../components/ChatPanel';
import { PlaylistPanel } from '../components/PlaylistPanel';
import { MembersPanel } from '../components/MembersPanel';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { RoomHeader } from '../components/RoomHeader';
import { InviteModal, RoomSettingsModal } from '../components/RoomModals';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { PlayInfo, User } from '../types';

interface Props {
  roomId: string;
  initialPassword?: string;
  user: User;
  onLeave: (notice?: string) => void;
}

export const RoomPage: React.FC<Props> = ({ roomId, initialPassword, user, onLeave }) => {
  const { theme, toggleTheme } = useTheme();
  const {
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
  } = useRoomSession(roomId, initialPassword, onLeave);

  const [syncDelta, setSyncDelta] = useState(0);
  const [syncMode, setSyncMode] = useState<'auto' | 'manual'>('auto');
  const [playInfo, setPlayInfo] = useState<PlayInfo | null>(null);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [forceRemux, setForceRemux] = useState(false);

  const [sideTab, setSideTab] = useState<'chat' | 'playlist' | 'members'>('chat');
  const [showPicker, setShowPicker] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);
  const [copied, setCopied] = useState(false);
  const [autoNext, setAutoNext] = useState<boolean>(() => {
    try {
      return localStorage.getItem('syncwatch_auto_next') !== 'false';
    } catch {
      return true;
    }
  });

  const canManage = Boolean(room && (user.role === 'admin' || room.hostId === user.id));
  const canControl = Boolean(room && (user.role === 'admin' || room.hostId === user.id || room.controlMode === 'all'));
  const myMember = members.find((m) => m.userId === user.id);
  const isMutedInRoom = Boolean(myMember?.isMuted && user.role !== 'admin');
  const inviteUrl = `${window.location.origin}/?room=${roomId}`;

  const activeItemId = playback.version > 0 ? playback.itemId : (room?.currentItemId ?? null);
  const activePlaylistItem = playlist.find((p) => p.id === activeItemId) ?? null;
  useEffect(() => {
    setForceRemux(false);
  }, [activeItemId]);

  useEffect(() => {
    if (!activeItemId) {
      setPlayInfo(null);
      setLoadingMedia(false);
      setMediaError('');
      return;
    }
    let cancelled = false;
    setLoadingMedia(true);
    setMediaError('');

    const q = forceRemux ? '?forceRemux=1' : '';
    const headers: Record<string, string> = {};
    if (roomAccessToken) {
      headers['X-Room-Access-Token'] = roomAccessToken;
    }

    apiFetch<PlayInfo>(`/api/media/play-info/${roomId}/${activeItemId}${q}`, { headers })
      .then((info) => {
        if (!cancelled) setPlayInfo(info);
      })
      .catch((err) => {
        if (!cancelled) {
          setPlayInfo(null);
          setMediaError((err as Error).message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMedia(false);
      });

    return () => {
      cancelled = true;
    };
  }, [roomId, activeItemId, forceRemux, roomAccessToken]);

  const { prevItem, nextItem } = useMemo(
    () => getSameFolderSiblings(playlist, activeItemId),
    [playlist, activeItemId]
  );
  const hasPrev = Boolean(prevItem);
  const hasNext = Boolean(nextItem);

  const toggleAutoNext = () => {
    setAutoNext((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('syncwatch_auto_next', next ? 'true' : 'false');
      } catch {
        // ignore
      }
      showToast(next ? '已开启：播完自动播放同目录下一集' : '已关闭：播完后暂停播放');
      return next;
    });
  };

  const toggleControlLock = async () => {
    if (!room || !canManage) return;
    try {
      const nextMode = room.controlMode === 'all' ? 'host_only' : 'all';
      await apiFetch(`/api/rooms/${roomId}`, {
        method: 'PATCH',
        body: JSON.stringify({ controlMode: nextMode }),
      });
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleSelectEpisode = (itemId: number) => {
    emitPlayback('playback:select', { itemId, autoPlay: true });
  };

  const handleRemoveEpisode = async (itemId: number) => {
    try {
      await apiFetch(`/api/rooms/${roomId}/playlist/${itemId}`, { method: 'DELETE' });
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleRemoveBatch = async (itemIds: number[]) => {
    if (itemIds.length === 0) return;
    try {
      await apiFetch(`/api/rooms/${roomId}/playlist/batch-delete`, {
        method: 'POST',
        body: JSON.stringify({ itemIds }),
      });
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleClearPlaylist = async () => {
    try {
      await apiFetch(`/api/rooms/${roomId}/playlist`, { method: 'DELETE' });
      showToast('已清空全部片源');
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleCancelPlayback = () => {
    emitPlayback('playback:clear', {});
    showToast('已取消当前播放');
  };

  const handleVideoEnded = (endedItemId: number, movieTime: number) => {
    if (!canControl) return;
    if (autoNext && nextItem) {
      emitPlayback('playback:ended', {
        itemId: endedItemId,
        autoNext: true,
        nextItemId: nextItem.id,
        time: movieTime,
      });
      showToast(`自动连播下一集: ${nextItem.title}`);
    } else {
      emitPlayback('playback:ended', {
        itemId: endedItemId,
        autoNext: false,
        time: movieTime,
      });
      showToast(autoNext ? '本目录已全部播放完毕' : '当前视频已播放完毕');
    }
  };

  const handleMemberAction = async (
    targetUserId: number,
    action: 'kick' | 'ban' | 'unban' | 'mute' | 'unmute' | 'transfer_host'
  ) => {
    try {
      await apiFetch(`/api/rooms/${roomId}/members/${targetUserId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleSaveRoomSettings = async (payload: { name: string; controlMode: 'all' | 'host_only'; password?: string }) => {
    try {
      await apiFetch(`/api/rooms/${roomId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setShowSettings(false);
      showToast('房间设置已更新');
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleDeleteRoom = async () => {
    try {
      await apiFetch(`/api/rooms/${roomId}`, { method: 'DELETE' });
      onLeave();
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleInviteClick = async () => {
    const ok = await copyText(inviteUrl);
    if (ok) {
      setCopied(true);
      showToast('已复制邀请链接');
      setTimeout(() => setCopied(false), 2000);
    } else {
      setShowInviteModal(true);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 transition-colors pb-safe">
      <RoomHeader
        roomId={roomId}
        room={room}
        rttMs={rttMs}
        syncDelta={syncDelta}
        syncMode={syncMode}
        canManage={canManage}
        copied={copied}
        theme={theme}
        onLeave={() => onLeave()}
        onToggleSyncMode={() => setSyncMode((m) => (m === 'auto' ? 'manual' : 'auto'))}
        onToggleControlLock={toggleControlLock}
        onInviteClick={handleInviteClick}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => setShowSettings(true)}
      />

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] rounded-xl border border-pink-400/50 bg-white/95 dark:bg-slate-900/95 px-4 py-2 text-xs font-medium text-pink-700 dark:text-pink-200 shadow-xl backdrop-blur">
          {toast}
        </div>
      )}

      <div className="flex-1 max-w-[1600px] w-full mx-auto p-2.5 sm:p-3 lg:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-2.5 sm:gap-3">
          <VideoPlayer
            playInfo={playInfo}
            loadingMedia={loadingMedia}
            mediaError={mediaError}
            playback={playback}
            clockOffsetMs={clockOffsetMs}
            syncMode={syncMode}
            manualSyncTick={manualSyncTick}
            isSyncing={isSyncing}
            canControl={canControl}
            isMutedInRoom={isMutedInRoom}
            hasPrev={hasPrev}
            hasNext={hasNext}
            forceRemux={forceRemux}
            onToggleForceRemux={() => setForceRemux((v) => !v)}
            onPlay={(t) => emitPlayback('playback:play', { time: t })}
            onPause={(t) => emitPlayback('playback:pause', { time: t })}
            onSeek={(t) => emitPlayback('playback:seek', { time: t })}
            onRateChange={(rate) => emitPlayback('playback:rate', { rate })}
            onPrev={() => prevItem && handleSelectEpisode(prevItem.id)}
            onNext={() => nextItem && handleSelectEpisode(nextItem.id)}
            onResync={handleResync}
            onEnded={handleVideoEnded}
            onSendDanmaku={(text, color, mode) => sendChatOrDanmaku(text, true, color, mode)}
            latestDanmaku={latestDanmaku}
            onSyncDelta={setSyncDelta}
          />

          {activeItemId !== null && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/50 px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                正在播放: {playInfo?.title || activePlaylistItem?.title || '加载中...'}
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] ml-auto">
                {playInfo && (
                  <span className="rounded bg-pink-500/10 dark:bg-slate-800 px-2 py-0.5 text-pink-600 dark:text-pink-300">
                    {playInfo.mode}
                  </span>
                )}
                {playInfo?.probe?.videoCodec && (
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-600 dark:text-slate-300">
                    {playInfo.probe.videoCodec.toUpperCase()} / {(playInfo.probe.audioCodec || 'N/A').toUpperCase()}
                  </span>
                )}
                {canControl && (
                  <>
                    <button
                      type="button"
                      onClick={toggleAutoNext}
                      title="切换当前视频播放完后的行为：自动播放同目录下一集 / 暂停播放"
                      className="font-sans h-7 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition"
                    >
                      {autoNext ? (
                        <ListEnd className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400" />
                      ) : (
                        <PauseCircle className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      )}
                      {autoNext ? '播完连播' : '播完暂停'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelPlayback}
                      title="取消当前正在播放的视频并停止同步"
                      className="font-sans h-7 inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50/80 dark:bg-red-500/10 hover:bg-red-100/80 dark:hover:bg-red-500/20 px-2.5 text-[11px] font-medium text-red-600 dark:text-red-300 transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      取消播放
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 flex flex-col h-[56dvh] min-h-[380px] lg:h-[calc(100vh-110px)] overflow-hidden shadow-xs">
          <div className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-xs">
            <button
              onClick={() => setSideTab('chat')}
              className={`flex items-center justify-center gap-1.5 py-3 font-medium border-b-2 transition ${
                sideTab === 'chat'
                  ? 'border-pink-500 text-pink-600 dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              聊天
            </button>
            <button
              onClick={() => setSideTab('playlist')}
              className={`flex items-center justify-center gap-1.5 py-3 font-medium border-b-2 transition ${
                sideTab === 'playlist'
                  ? 'border-pink-500 text-pink-600 dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ListVideo className="w-3.5 h-3.5" />
              片单 ({playlist.length})
            </button>
            <button
              onClick={() => setSideTab('members')}
              className={`flex items-center justify-center gap-1.5 py-3 font-medium border-b-2 transition ${
                sideTab === 'members'
                  ? 'border-pink-500 text-pink-600 dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              成员 ({members.length})
            </button>
          </div>

          <div className="flex-1 min-h-0">
            {sideTab === 'chat' && (
              <ChatPanel
                messages={chatMessages}
                isMuted={isMutedInRoom}
                onSend={(text, isDm, color, mode) => sendChatOrDanmaku(text, isDm, color, mode)}
              />
            )}
            {sideTab === 'playlist' && (
              <PlaylistPanel
                playlist={playlist}
                currentItemId={activeItemId}
                canControl={canControl}
                onSelect={handleSelectEpisode}
                onRemove={handleRemoveEpisode}
                onRemoveBatch={handleRemoveBatch}
                onClearAll={handleClearPlaylist}
                onOpenAdd={() => setShowPicker(true)}
              />
            )}
            {sideTab === 'members' && room && (
              <MembersPanel
                roomId={roomId}
                members={members}
                hostId={room.hostId}
                currentUser={user}
                canManage={canManage}
                onAction={handleMemberAction}
              />
            )}
          </div>
        </div>
      </div>

      {showPicker && (
        <MediaPickerModal
          roomId={roomId}
          user={user}
          onClose={() => setShowPicker(false)}
          onAdded={() => {}}
        />
      )}

      {showInviteModal && (
        <InviteModal
          inviteUrl={inviteUrl}
          roomName={room?.name || ''}
          onClose={() => setShowInviteModal(false)}
          onCopied={() => showToast('已复制邀请链接')}
        />
      )}

      {showSettings && room && (
        <RoomSettingsModal
          room={room}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveRoomSettings}
          onDelete={() => {
            setShowSettings(false);
            setConfirmDeleteRoom(true);
          }}
        />
      )}

      <ConfirmDialog
        open={confirmDeleteRoom}
        title="解散放映室"
        description={`确定要解散房间「${room?.name || ''}」吗？房间与片单将被永久删除，所有成员将被移出。`}
        confirmText="确认解散"
        onConfirm={handleDeleteRoom}
        onClose={() => setConfirmDeleteRoom(false)}
      />
    </div>
  );
};
