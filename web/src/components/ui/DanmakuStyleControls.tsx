import React from 'react';

export const DANMAKU_COLORS = ['#ffffff', '#f472b6', '#38bdf8', '#fb7185', '#facc15', '#4ade80'];

interface Props {
  mode: 'scroll' | 'top' | 'bottom';
  color: string;
  onModeChange: (mode: 'scroll' | 'top' | 'bottom') => void;
  onColorChange: (color: string) => void;
  compact?: boolean;
}

const MODES: Array<{ key: 'scroll' | 'top' | 'bottom'; label: string }> = [
  { key: 'scroll', label: '滚' },
  { key: 'top', label: '顶' },
  { key: 'bottom', label: '底' },
];

export const DanmakuStyleControls: React.FC<Props> = ({
  mode,
  color,
  onModeChange,
  onColorChange,
  compact = false,
}) => {
  return (
    <div className="flex items-center gap-2">
      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-0.5">
        {MODES.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => onModeChange(opt.key)}
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition ${
              mode === opt.key
                ? 'bg-pink-500 text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1">
        {DANMAKU_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onColorChange(c)}
            aria-label={`弹幕颜色 ${c}`}
            className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} rounded-full ring-1 ring-inset ring-black/15 dark:ring-white/20 transition ${
              color === c
                ? 'scale-115 ring-2 ring-pink-500 dark:ring-pink-400'
                : 'opacity-80 hover:opacity-100'
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
    </div>
  );
};
