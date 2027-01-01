import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  busyConfirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  isBusy?: boolean;
  requireAckLabel?: string;
  details?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  busyConfirmLabel = 'Working…',
  cancelLabel = 'Cancel',
  tone = 'danger',
  isBusy = false,
  requireAckLabel,
  details,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const ackId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const [ackChecked, setAckChecked] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setAckChecked(false);
    }
  }, [isOpen, requireAckLabel]);

  const handleEscape = () => {
    if (!isBusy) {
      onCancel();
    }
  };

  useDialogFocus({
    isOpen,
    dialogRef,
    initialFocusRef: cancelBtnRef,
    onEscape: handleEscape,
  });

  if (!isOpen) return null;

  const confirmDisabled = isBusy || (Boolean(requireAckLabel) && !ackChecked);

  return createPortal(
    <div
      className="publish-modal-backdrop"
      role="presentation"
      style={{ zIndex: 1200 }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="publish-modal"
        style={{ maxWidth: 460 }}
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
                  tone === 'danger' ? 'var(--color-status-danger)' : 'var(--color-tertiary)',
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
            disabled={isBusy}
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

        {details && <div className="confirm-dialog-details">{details}</div>}

        {requireAckLabel && (
          <label htmlFor={ackId} className="confirm-dialog-ack">
            <input
              id={ackId}
              type="checkbox"
              checked={ackChecked}
              disabled={isBusy}
              data-testid="confirm-dialog-ack"
              onChange={(e) => setAckChecked(e.target.checked)}
            />
            <span>{requireAckLabel}</span>
          </label>
        )}

        <div className="publish-modal-footer">
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn btn-sm"
            disabled={isBusy}
            onClick={onCancel}
            data-testid="confirm-dialog-cancel"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tone === 'danger' ? 'btn-danger-outline' : 'btn-primary'}`}
            disabled={confirmDisabled}
            aria-busy={isBusy}
            onClick={() => {
              if (!confirmDisabled) onConfirm();
            }}
            data-testid="confirm-dialog-confirm"
          >
            {isBusy ? (
              <>
                <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                {busyConfirmLabel}
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
