import React, { useState } from 'react';
import { Film } from 'lucide-react';
import { apiFetch } from '../../api';
import { ToggleSwitch } from '../ToggleSwitch';

interface Props {
  roomId: string;
  submitting: boolean;
  onSubmittingChange: (loading: boolean) => void;
  onError: (message: string) => void;
  onAdded: () => void;
  onClose: () => void;
}

export const WebStreamTab: React.FC<Props> = ({
  roomId,
  submitting,
  onSubmittingChange,
  onError,
  onAdded,
  onClose,
}) => {
  const [webTitle, setWebTitle] = useState('');
  const [webUrl, setWebUrl] = useState('');
  const [webProxy, setWebProxy] = useState(false);
  const [webReferer, setWebReferer] = useState('');
  const [webUserAgent, setWebUserAgent] = useState('');
  const [webSubUrl, setWebSubUrl] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webUrl.trim()) return;
    onSubmittingChange(true);
    onError('');
    try {
      const fallbackTitle = webUrl.split('/').pop()?.split('?')[0] || '网页视频流';
      await apiFetch(`/api/rooms/${roomId}/playlist`, {
        method: 'POST',
        body: JSON.stringify({
          items: [
            {
              sourceType: 'web',
              title: webTitle.trim() || fallbackTitle,
              sourceRef: webUrl.trim(),
              meta: {
                useProxy: webProxy,
                referer: webReferer.trim() || undefined,
                userAgent: webUserAgent.trim() || undefined,
                subtitleUrl: webSubUrl.trim() || undefined,
              },
            },
          ],
        }),
      });
      onAdded();
      onClose();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      onSubmittingChange(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div>
        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
          视频流地址（支持 .m3u8 / .mp4 / .flv 等直链）
        </label>
        <input
          type="url"
          required
          value={webUrl}
          onChange={(e) => setWebUrl(e.target.value)}
          placeholder="https://example.com/video/ep01.m3u8"
          className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
        />
      </div>
      <div>
        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">显示标题（选填）</label>
        <input
          type="text"
          value={webTitle}
          onChange={(e) => setWebTitle(e.target.value)}
          placeholder="例如：电影标题或第 01 集"
          className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
        />
      </div>
      <div>
        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
          外挂字幕 URL（选填，支持 .vtt / .srt / .ass）
        </label>
        <input
          type="url"
          value={webSubUrl}
          onChange={(e) => setWebSubUrl(e.target.value)}
          placeholder="https://example.com/sub/ep01.ass"
          className="w-full h-10 sm:h-9 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
        />
      </div>

      <div
        onClick={() => setWebProxy((v) => !v)}
        className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1 select-none"
      >
        <ToggleSwitch checked={webProxy} onChange={setWebProxy} size="sm" ariaLabel="启用后端流代理" />
        <span>启用后端流代理（用于绕过 CORS 跨域或携带防盗链 Referer）</span>
      </div>

      {webProxy && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">自定义 Referer（选填）</label>
            <input
              type="text"
              value={webReferer}
              onChange={(e) => setWebReferer(e.target.value)}
              placeholder="https://example.com/"
              className="w-full h-9 sm:h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">自定义 User-Agent（选填）</label>
            <input
              type="text"
              value={webUserAgent}
              onChange={(e) => setWebUserAgent(e.target.value)}
              placeholder="留空则使用默认浏览器 UA"
              className="w-full h-9 sm:h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 transition"
            />
          </div>
        </div>
      )}

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 px-4 text-xs font-medium text-white shadow-xs active:scale-[0.98] disabled:opacity-40 transition"
        >
          <Film className="w-4 h-4" />
          添加到播放列表
        </button>
      </div>
    </form>
  );
};
