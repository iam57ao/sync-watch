import React, { useState } from 'react';
import { Cloud, HardDrive, Globe } from 'lucide-react';
import { LocalMediaTab } from './mediaPicker/LocalMediaTab';
import { OpenListTab } from './mediaPicker/OpenListTab';
import { WebStreamTab } from './mediaPicker/WebStreamTab';
import { Modal } from './ui/Modal';
import type { User } from '../types';

interface Props {
  roomId: string;
  user: User;
  onClose: () => void;
  onAdded: () => void;
}

export const MediaPickerModal: React.FC<Props> = ({ roomId, user, onClose, onAdded }) => {
  const [tab, setTab] = useState<'openlist' | 'local' | 'web'>('openlist');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const switchTab = (next: 'openlist' | 'local' | 'web') => {
    setTab(next);
    setError('');
  };

  return (
    <Modal open title="添加片源到播放列表" onClose={onClose} maxWidth="2xl">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => switchTab('openlist')}
            className={`h-8 inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
              tab === 'openlist'
                ? 'bg-pink-500 text-white shadow-xs'
                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            OpenList
          </button>
          <button
            type="button"
            onClick={() => switchTab('local')}
            className={`h-8 inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
              tab === 'local'
                ? 'bg-pink-500 text-white shadow-xs'
                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            本地文件
          </button>
          <button
            type="button"
            onClick={() => switchTab('web')}
            className={`h-8 inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
              tab === 'web'
                ? 'bg-pink-500 text-white shadow-xs'
                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            网页视频流
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {tab === 'openlist' && (
          <OpenListTab
            roomId={roomId}
            submitting={submitting}
            onSubmittingChange={setSubmitting}
            onError={setError}
            onAdded={onAdded}
            onClose={onClose}
          />
        )}
        {tab === 'local' && (
          <LocalMediaTab
            roomId={roomId}
            canAccessLocalMedia={user.canAccessLocalMedia}
            submitting={submitting}
            onSubmittingChange={setSubmitting}
            onError={setError}
            onAdded={onAdded}
            onClose={onClose}
          />
        )}
        {tab === 'web' && (
          <WebStreamTab
            roomId={roomId}
            submitting={submitting}
            onSubmittingChange={setSubmitting}
            onError={setError}
            onAdded={onAdded}
            onClose={onClose}
          />
        )}
      </div>
    </Modal>
  );
};
