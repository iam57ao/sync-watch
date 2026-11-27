import React from 'react';

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  ariaLabel?: string;
}

export const ToggleSwitch: React.FC<Props> = ({
  checked,
  onChange,
  disabled = false,
  size = 'sm',
  ariaLabel,
}) => {
  const trackSize = size === 'md' ? 'w-10 h-5.5' : 'w-8 h-4.5';
  const knobSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const translate = size === 'md' ? 'translate-x-4.5' : 'translate-x-3.5';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${trackSize} ${
        checked ? 'bg-pink-500 shadow-inner shadow-pink-600/20' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block rounded-full bg-white shadow-sm transition-transform duration-200 ${knobSize} ${
          checked ? translate : 'translate-x-0'
        }`}
      />
    </button>
  );
};
