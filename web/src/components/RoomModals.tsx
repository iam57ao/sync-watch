import React, { useEffect, useState } from 'react';
import { Copy, Share2, Trash2, X } from 'lucide-react';
import { copyText } from '../lib/clipboard';
import type { RoomDetail } from '../hooks/useRoomSession';

interface InviteModalProps {
  inviteUrl: string;
  roomName: string;
  onClose: () => void;
  onCopied: () => void;
}

export const InviteModal: React.FC<InviteModalProps> = ({ inviteUrl, roomName, onClose, onCopied }) => {
  const handleSystemShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `SyncWatch · ${roomName || '追番放映室'}`,
          text: '一起来 SyncWatch 看番吧！',
          url: inviteUrl,
        });
      } catch {
        // User cancelled
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">邀请好友加入房间</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
          在非 HTTPS 局域网环境下系统剪贴板可能受限，你可以长按下方链接全选复制，或直接调用系统分享：
        </p>
        <input
          type="text"
          readOnly
          value={inviteUrl}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-3.5 py-2.5 text-base sm:text-sm font-mono text-slate-900 dark:text-white mb-4"
        />
        <div className="flex justify-end gap-2">
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
            <button
              onClick={handleSystemShare}
              className="flex items-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 px-4 py-2 text-xs font-medium text-white"
            >
              <Share2 className="w-3.5 h-3.5" />
              系统分享
            </button>
          )}
          <button
            onClick={async () => {
              const ok = await copyText(inviteUrl);
              if (ok) {
                onCopied();
                onClose();
              }
            }}
            className="flex items-center gap-1.5 rounded-xl bg-pink-500 hover:bg-pink-400 px-4 py-2 text-xs font-medium text-white"
          >
            <Copy className="w-3.5 h-3.5" />
            再次尝试复制
          </button>
        </div>
      </div>
    </div>
  );
};

interface RoomSettingsModalProps {
  room: RoomDetail;
  onClose: () => void;
  onSave: (payload: { name: string; controlMode: 'all' | 'host_only'; password?: string }) => Promise<void>;
  onDelete: () => Promise<void>;
}

export const RoomSettingsModal: React.FC<RoomSettingsModalProps> = ({ room, onClose, onSave, onDelete }) => {
  const [editName, setEditName] = useState(room.name);
  const [editPassword, setEditPassword] = useState('__UNCHANGED__');
  const [editControlMode, setEditControlMode] = useState<'all' | 'host_only'>(room.controlMode);

  useEffect(() => {
    setEditName(room.name);
    setEditControlMode(room.controlMode);
  }, [room.name, room.controlMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: { name: string; controlMode: 'all' | 'host_only'; password?: string } = {
      name: editName,
      controlMode: editControlMode,
    };
    if (editPassword !== '__UNCHANGED__') {
      payload.password = editPassword;
    }
    await onSave(payload);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">房间设置</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">房间名称</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-3.5 py-2 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              房间密码（留空可清除密码，保持不变则勿改动）
            </label>
            <input
              type="password"
              value={editPassword === '__UNCHANGED__' ? '' : editPassword}
              placeholder={room.hasPassword ? '已设密码（输入新密码或点击下方清空）' : '未设密码'}
              onChange={(e) => setEditPassword(e.target.value)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-3.5 py-2 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400"
            />
            {room.hasPassword && editPassword === '__UNCHANGED__' && (
              <button
                type="button"
                onClick={() => setEditPassword('')}
                className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline mt-1"
              >
                点击移除现有房间密码
              </button>
            )}
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">控制模式</label>
            <select
              value={editControlMode}
              onChange={(e) => setEditControlMode(e.target.value as 'all' | 'host_only')}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 px-3 py-2 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400"
            >
              <option value="all">全员可控播放与切集</option>
              <option value="host_only">仅房主与系统管理员可控</option>
            </select>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onDelete}
              className="flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 px-3 py-2 text-xs text-red-600 dark:text-red-300"
            >
              <Trash2 className="w-3.5 h-3.5" />
              解散房间
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-xl bg-pink-500 hover:bg-pink-400 px-4 py-2 text-sm font-medium text-white"
              >
                保存
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
