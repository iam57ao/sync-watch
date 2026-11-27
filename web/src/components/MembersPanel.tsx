import React from 'react';
import { Crown, Shield, MicOff, Mic, UserX, Ban, ArrowRightLeft } from 'lucide-react';
import type { OnlineMember, User } from '../types';

interface Props {
  members: OnlineMember[];
  hostId: number;
  currentUser: User;
  canManage: boolean;
  onAction: (userId: number, action: 'kick' | 'ban' | 'mute' | 'unmute' | 'transfer_host') => void;
}

export const MembersPanel: React.FC<Props> = ({ members, hostId, currentUser, canManage, onAction }) => {
  return (
    <div className="p-3 space-y-2 overflow-y-auto h-full">
      <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">当前在线 ({members.length})</div>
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
                  onClick={() => onAction(m.userId, m.isMuted ? 'unmute' : 'mute')}
                  title={m.isMuted ? '解除禁言' : '禁言'}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-300"
                >
                  {m.isMuted ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                </button>
                {!isHost && (
                  <button
                    onClick={() => onAction(m.userId, 'transfer_host')}
                    title="转让房主"
                    className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={() => onAction(m.userId, 'kick')}
                  title="踢出房间"
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                >
                  <UserX className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onAction(m.userId, 'ban')}
                  title="封禁出房"
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-500"
                >
                  <Ban className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
