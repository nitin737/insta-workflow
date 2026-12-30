import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useDialogFocus({
    isOpen,
    dialogRef,
    initialFocusRef: cancelBtnRef,
    onEscape: onCancel,
  });

  if (!isOpen) return null;

  return createPortal(
    <div
      className="publish-modal-backdrop"
      role="presentation"
      style={{ zIndex: 1200 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="publish-modal"
        style={{ maxWidth: 440 }}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        data-testid="confirm-dialog"
      >
        <div className="publish-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertTriangle
              size={18}
              aria-hidden="true"
              style={{
                color:
                  tone === 'danger' ? 'var(--color-status-warning)' : 'var(--color-tertiary)',
                flexShrink: 0,
              }}
            />
            <h2 id={titleId} className="publish-modal-title" style={{ fontSize: '1.05rem' }}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="publish-modal-close"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p
          id={descId}
          className="publish-modal-subtitle"
          style={{ margin: 0, lineHeight: 1.5, color: 'var(--color-text-secondary)' }}
        >
          {message}
        </p>

        <div className="publish-modal-footer">
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn btn-sm"
            onClick={onCancel}
            data-testid="confirm-dialog-cancel"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tone === 'danger' ? 'btn-danger-outline' : 'btn-primary'}`}
            onClick={onConfirm}
            data-testid="confirm-dialog-confirm"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
