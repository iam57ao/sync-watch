import React, { useState } from 'react';
import { Cloud, HardDrive, Globe, X } from 'lucide-react';
import { LocalMediaTab } from './mediaPicker/LocalMediaTab';
import { OpenListTab } from './mediaPicker/OpenListTab';
import { WebStreamTab } from './mediaPicker/WebStreamTab';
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
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[92dvh]">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">添加片源到播放列表</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 px-4 sm:px-6 pt-3.5">
          <button
            onClick={() => switchTab('openlist')}
            className={`flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2 text-xs font-medium transition ${
              tab === 'openlist'
                ? 'bg-cyan-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Cloud className="w-4 h-4" />
            OpenList
          </button>
          <button
            onClick={() => switchTab('local')}
            className={`flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2 text-xs font-medium transition ${
              tab === 'local'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <HardDrive className="w-4 h-4" />
            本地文件
          </button>
          <button
            onClick={() => switchTab('web')}
            className={`flex items-center gap-1.5 rounded-xl px-3 sm:px-4 py-2 text-xs font-medium transition ${
              tab === 'web'
                ? 'bg-pink-500 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Globe className="w-4 h-4" />
            网页视频流
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
          {error && (
            <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-300">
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
      </div>
    </div>
  );
};
