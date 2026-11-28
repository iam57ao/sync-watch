import React, { useState } from 'react';
import { Modal } from './Modal';

interface Props {
  open: boolean;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export const ConfirmDialog: React.FC<Props> = ({
  open,
  title,
  description,
  confirmText = '确认',
  cancelText = '取消',
  tone = 'danger',
  onConfirm,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title={title} onClose={() => !busy && onClose()} maxWidth="sm" zIndexClass="z-[70]">
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">{description}</p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="h-9 inline-flex items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
        >
          {cancelText}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleConfirm()}
          className={`h-9 inline-flex items-center justify-center rounded-lg px-4 text-sm font-medium text-white shadow-xs active:scale-[0.98] transition disabled:opacity-50 ${
            tone === 'danger'
              ? 'bg-red-500 hover:bg-red-600 dark:hover:bg-red-400'
              : 'bg-pink-500 hover:bg-pink-600 dark:hover:bg-pink-400'
          }`}
        >
          {busy ? '处理中...' : confirmText}
        </button>
      </div>
    </Modal>
  );
};
