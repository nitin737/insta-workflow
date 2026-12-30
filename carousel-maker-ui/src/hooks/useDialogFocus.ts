import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface UseDialogFocusOptions {
  isOpen: boolean;
  dialogRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onEscape?: () => void;
}

// Track stacked dialogs so only the topmost open dialog handles Tab/Escape.
const openDialogStack: HTMLElement[] = [];

const getFocusableElements = (container: HTMLElement): HTMLElement[] =>
  Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.getClientRects().length > 0 && window.getComputedStyle(el).visibility !== 'hidden',
  );

/**
 * Traps keyboard Tab focus inside an open dialog, handles Escape via the latest
 * callback without resetting focus on re-renders, and restores focus to the
 * element that triggered the dialog on close/unmount.
 */
export function useDialogFocus({
  isOpen,
  dialogRef,
  initialFocusRef,
  onEscape,
}: UseDialogFocusOptions): void {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!isOpen) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const mountedDialog = dialogRef.current;
    if (mountedDialog && !openDialogStack.includes(mountedDialog)) {
      openDialogStack.push(mountedDialog);
    }

    const focusTimer = window.setTimeout(() => {
      const container = dialogRef.current;
      if (!container) return;
      if (!openDialogStack.includes(container)) {
        openDialogStack.push(container);
      }
      const initial = initialFocusRef?.current;
      if (initial && container.contains(initial) && initial.getClientRects().length > 0) {
        initial.focus();
        return;
      }
      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      const container = dialogRef.current;
      if (!container) return;
      if (
        openDialogStack.length > 0 &&
        openDialogStack[openDialogStack.length - 1] !== container
      ) {
        return;
      }

      if (event.key === 'Escape') {
        if (onEscapeRef.current) {
          event.preventDefault();
          event.stopPropagation();
          onEscapeRef.current();
        }
        return;
      }

      if (event.key !== 'Tab') return;

      const focusables = getFocusableElements(container);
      if (focusables.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;

      if (event.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown, true);
      if (mountedDialog) {
        const idx = openDialogStack.lastIndexOf(mountedDialog);
        if (idx !== -1) openDialogStack.splice(idx, 1);
      }
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [isOpen, dialogRef, initialFocusRef]);
}
