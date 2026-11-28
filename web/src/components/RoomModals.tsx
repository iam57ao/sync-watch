import React, { useEffect, useState } from 'react';
import { Copy, Share2, Trash2 } from 'lucide-react';
import { copyText } from '../lib/clipboard';
import { Modal } from './ui/Modal';
import { PasswordInput } from './ui/PasswordInput';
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
          title: `SyncWatch · ${roomName || '同步放映室'}`,
          text: '一起来 SyncWatch 同步观影吧！',
          url: inviteUrl,
        });
      } catch {
        // User cancelled
      }
    }
  };

  return (
    <Modal open title="邀请好友加入房间" onClose={onClose} maxWidth="md">
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
        在非 HTTPS 局域网环境下系统剪贴板可能受限，你可以长按下方链接全选复制，或直接调用系统分享：
      </p>
      <input
        type="text"
        readOnly
        value={inviteUrl}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full h-10 sm:h-9 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm font-mono text-slate-900 dark:text-white mb-4 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20"
      />
      <div className="flex justify-end gap-2">
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <button
            type="button"
            onClick={handleSystemShare}
            className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-pink-300 dark:hover:border-pink-500/40 hover:bg-pink-50/60 dark:hover:bg-pink-500/10 hover:text-pink-600 dark:hover:text-pink-300 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-2xs transition"
          >
            <Share2 className="w-3.5 h-3.5" />
            系统分享
          </button>
        )}
        <button
          type="button"
          onClick={async () => {
            const ok = await copyText(inviteUrl);
            if (ok) {
              onCopied();
              onClose();
            }
          }}
          className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-xs font-medium text-white shadow-xs active:scale-[0.98] transition"
        >
          <Copy className="w-3.5 h-3.5" />
          再次尝试复制
        </button>
      </div>
    </Modal>
  );
};

interface RoomSettingsModalProps {
  room: RoomDetail;
  onClose: () => void;
  onSave: (payload: { name: string; controlMode: 'all' | 'host_only'; password?: string }) => Promise<void>;
  onDelete: () => void;
}

export const RoomSettingsModal: React.FC<RoomSettingsModalProps> = ({ room, onClose, onSave, onDelete }) => {
  const [editName, setEditName] = useState(room.name);
  const [editPassword, setEditPassword] = useState('__UNCHANGED__');
  const [editControlMode, setEditControlMode] = useState<'all' | 'host_only'>(room.controlMode);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEditName(room.name);
    setEditControlMode(room.controlMode);
  }, [room.name, room.controlMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: { name: string; controlMode: 'all' | 'host_only'; password?: string } = {
        name: editName,
        controlMode: editControlMode,
      };
      if (editPassword !== '__UNCHANGED__') {
        payload.password = editPassword;
      }
      await onSave(payload);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open title="房间设置" onClose={onClose} maxWidth="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">房间名称</label>
          <input
            type="text"
            required
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
            房间密码（留空可清除密码，保持不变则勿改动）
          </label>
          <PasswordInput
            value={editPassword === '__UNCHANGED__' ? '' : editPassword}
            placeholder={room.hasPassword ? '已设密码（输入新密码或点击下方清空）' : '未设密码'}
            onChange={(e) => setEditPassword(e.target.value)}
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
            className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
          >
            <option value="all">全员可控播放与切集</option>
            <option value="host_only">仅房主与系统管理员可控</option>
          </select>
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onDelete}
            className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50/80 dark:bg-red-500/10 hover:bg-red-100/80 dark:hover:bg-red-500/20 px-3 text-xs font-medium text-red-600 dark:text-red-300 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            解散房间
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 inline-flex items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 inline-flex items-center justify-center rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
