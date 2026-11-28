import React, { memo, useEffect, useRef, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { ToggleSwitch } from './ToggleSwitch';
import { DANMAKU_COLORS, DanmakuStyleControls } from './ui/DanmakuStyleControls';
import type { ChatMessage } from '../types';

interface Props {
  messages: ChatMessage[];
  isMuted: boolean;
  onSend: (text: string, isDanmaku: boolean, color: string, mode: 'scroll' | 'top' | 'bottom') => void;
}

export const ChatPanel: React.FC<Props> = memo(({ messages, isMuted, onSend }) => {
  const [text, setText] = useState('');
  const [isDanmaku, setIsDanmaku] = useState(true);
  const [color, setColor] = useState(DANMAKU_COLORS[0]);
  const [mode, setMode] = useState<'scroll' | 'top' | 'bottom'>('scroll');
  const listRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);
  const lastMessageId = messages[messages.length - 1]?.id;

  useEffect(() => {
    const el = listRef.current;
    if (!el || !lastMessageId) return;
    if (initializedRef.current) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
      initializedRef.current = true;
    }
  }, [lastMessageId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || isMuted) return;
    onSend(text.trim(), isDanmaku, color, mode);
    setText('');
  };

  return (
    <div className="flex flex-col h-full">
      <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-2.5">
        {messages.length === 0 && (
          <div className="text-center text-xs text-slate-400 dark:text-slate-500 py-10">
            暂无消息，发一条弹幕打个招呼吧~
          </div>
        )}
        {messages.map((m) =>
          m.isSystem ? (
            <div key={m.id} className="text-center text-[11px] text-slate-400 dark:text-slate-500 py-0.5">
              {m.text}
            </div>
          ) : (
            <div key={m.id} className="text-xs leading-relaxed">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="font-semibold text-pink-600 dark:text-pink-300">{m.displayName}</span>
                {m.role === 'admin' && (
                  <span className="rounded bg-amber-500/20 px-1 py-0.2 text-[10px] text-amber-700 dark:text-amber-300">
                    管
                  </span>
                )}
                {m.isDanmaku && (
                  <span className="text-[10px] text-pink-500/90 dark:text-pink-400/80" title="已同步为弹幕">
                    [弹]
                  </span>
                )}
                <span className="text-[10px] text-slate-400 dark:text-slate-600 ml-auto">
                  {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="text-slate-800 dark:text-slate-200 break-words bg-slate-100 dark:bg-slate-800/50 rounded-lg px-2.5 py-1.5">
                {m.text}
              </p>
            </div>
          )
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-2.5 bg-slate-50/90 dark:bg-slate-900/90"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div
            onClick={() => setIsDanmaku((v) => !v)}
            title="开启后聊天消息将同步以弹幕形式飘过播放器"
            className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 cursor-pointer select-none transition ${
              isDanmaku
                ? 'border-pink-400/50 bg-pink-500/10 text-pink-700 dark:text-pink-200'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Sparkles className={`w-3 h-3 ${isDanmaku ? 'text-pink-500 dark:text-pink-400' : 'text-slate-400'}`} />
            <span className="font-medium">同步弹幕</span>
            <ToggleSwitch checked={isDanmaku} onChange={setIsDanmaku} size="sm" ariaLabel="同步发送弹幕" />
          </div>

          {isDanmaku && (
            <DanmakuStyleControls
              mode={mode}
              color={color}
              onModeChange={setMode}
              onColorChange={setColor}
              compact
            />
          )}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            disabled={isMuted}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={isMuted ? '你已被禁言' : '发送消息或实时弹幕...'}
            className="flex-1 h-10 sm:h-9 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 text-base sm:text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-400/20 disabled:opacity-50 transition"
          />
          <button
            type="submit"
            disabled={isMuted || !text.trim()}
            className="h-10 sm:h-9 px-3.5 inline-flex items-center justify-center rounded-lg bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400 text-white shadow-xs active:scale-[0.98] disabled:opacity-40 transition"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
});
