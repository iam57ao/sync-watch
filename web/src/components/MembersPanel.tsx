import React, { memo, useCallback, useEffect, useState } from 'react';
import { Crown, Shield, MicOff, Mic, UserX, Ban, ArrowRightLeft, UserCheck } from 'lucide-react';
import { apiFetch } from '../api';
import { ConfirmDialog } from './ui/ConfirmDialog';
import type { OnlineMember, User } from '../types';

interface BannedUser {
  id: number;
  username: string;
  display_name: string;
}

interface PendingConfirm {
  member: OnlineMember;
  action: 'kick' | 'ban' | 'transfer_host';
}

interface Props {
  roomId: string;
  members: OnlineMember[];
  hostId: number;
  currentUser: User;
  canManage: boolean;
  onAction: (userId: number, action: 'kick' | 'ban' | 'unban' | 'mute' | 'unmute' | 'transfer_host') => void | Promise<void>;
}

export const MembersPanel: React.FC<Props> = memo(({ roomId, members, hostId, currentUser, canManage, onAction }) => {
  const [banned, setBanned] = useState<BannedUser[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const loadBanned = useCallback(async () => {
    if (!canManage) {
      setBanned([]);
      return;
    }
    try {
      const res = await apiFetch<{ banned: BannedUser[] }>(`/api/rooms/${roomId}/banned`);
      setBanned(res.banned);
    } catch {
      // Ignore transient error
    }
  }, [roomId, canManage]);

  useEffect(() => {
    void loadBanned();
  }, [loadBanned]);

  const confirmTextMap = {
    kick: {
      title: '踢出房间',
      desc: (m: OnlineMember) => `确定将「${m.displayName}」踢出当前放映室吗？对方仍可凭房间链接重新加入。`,
      btn: '确认踢出',
      tone: 'danger' as const,
    },
    ban: {
      title: '封禁出房',
      desc: (m: OnlineMember) => `确定封禁「${m.displayName}」吗？封禁后对方将被踢出且无法再次进入，直到被解封。`,
      btn: '确认封禁',
      tone: 'danger' as const,
    },
    transfer_host: {
      title: '转让房主',
      desc: (m: OnlineMember) => `确定将当前放映室的房主权限转让给「${m.displayName}」吗？`,
      btn: '确认转让',
      tone: 'primary' as const,
    },
  };

  return (
    <div className="p-3 space-y-4 overflow-y-auto h-full">
      <div className="space-y-2">
        <div className="text-xs text-slate-500 dark:text-slate-400">当前在线 ({members.length})</div>
        {members.map((m) => {
          const isHost = m.userId === hostId;
          const isSelf = m.userId === currentUser.id;
          const targetIsAdmin = m.role === 'admin';
          const showModActions = canManage && !isSelf && (currentUser.role === 'admin' || !targetIsAdmin);

          return (
            <div
              key={m.userId}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 px-3 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-medium text-slate-900 dark:text-white truncate">{m.displayName}</span>
                  {isHost && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                      <Crown className="w-2.5 h-2.5" /> 房主
                    </span>
                  )}
                  {m.role === 'admin' && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-pink-500/20 px-1.5 py-0.5 text-[10px] text-pink-700 dark:text-pink-300">
                      <Shield className="w-2.5 h-2.5" /> 超管
                    </span>
                  )}
                  {m.isMuted && (
                    <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] text-red-700 dark:text-red-300">
                      禁言中
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-500">@{m.username}</div>
              </div>

              {showModActions && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onAction(m.userId, m.isMuted ? 'unmute' : 'mute')}
                    title={m.isMuted ? '解除禁言' : '禁言'}
                    className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300 transition"
                  >
                    {m.isMuted ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  </button>
                  {!isHost && (
                    <button
                      type="button"
                      onClick={() => setPendingConfirm({ member: m, action: 'transfer_host' })}
                      title="转让房主"
                      className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-300 transition"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPendingConfirm({ member: m, action: 'kick' })}
                    title="踢出房间"
                    className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition"
                  >
                    <UserX className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingConfirm({ member: m, action: 'ban' })}
                    title="封禁出房"
                    className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-500 transition"
                  >
                    <Ban className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {canManage && banned.length > 0 && (
        <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">已封禁名单 ({banned.length})</div>
          {banned.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-800 dark:text-slate-200 truncate">{b.display_name}</div>
                <div className="text-[10px] text-slate-500">@{b.username}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onAction(b.id, 'unban');
                  await loadBanned();
                }}
                className="h-7 inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0 transition"
              >
                <UserCheck className="w-3 h-3" />
                解封
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm ? confirmTextMap[pendingConfirm.action].title : ''}
        description={pendingConfirm ? confirmTextMap[pendingConfirm.action].desc(pendingConfirm.member) : ''}
        confirmText={pendingConfirm ? confirmTextMap[pendingConfirm.action].btn : '确认'}
        tone={pendingConfirm ? confirmTextMap[pendingConfirm.action].tone : 'danger'}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          await onAction(pendingConfirm.member.userId, pendingConfirm.action);
          if (pendingConfirm.action === 'ban') {
            await loadBanned();
          }
        }}
        onClose={() => setPendingConfirm(null)}
      />
    </div>
  );
});
