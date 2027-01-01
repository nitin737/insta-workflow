import { useEffect, useState, type ReactNode } from 'react';
import { Button, Checkbox, Group, Modal, Stack, Text } from '@mantine/core';
import { AlertTriangle } from 'lucide-react';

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
  const [ackChecked, setAckChecked] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setAckChecked(false);
    }
  }, [isOpen, requireAckLabel]);

  const confirmDisabled = isBusy || (Boolean(requireAckLabel) && !ackChecked);

  return (
    <Modal
      opened={isOpen}
      onClose={() => {
        if (!isBusy) onCancel();
      }}
      centered
      size={460}
      zIndex={1200}
      closeOnClickOutside={!isBusy}
      closeOnEscape={!isBusy}
      withCloseButton={!isBusy}
      role="alertdialog"
      data-testid="confirm-dialog"
      closeButtonProps={{ 'aria-label': 'Close confirmation dialog' }}
      classNames={{
        content: 'publish-modal',
        header: 'publish-modal-header',
        title: 'publish-modal-title',
      }}
      title={
        <Group gap={10} wrap="nowrap">
          <AlertTriangle
            size={18}
            aria-hidden="true"
            style={{
              color:
                tone === 'danger' ? 'var(--color-status-danger)' : 'var(--color-tertiary)',
              flexShrink: 0,
            }}
          />
          <Text fw={600} size="md" component="span">
            {title}
          </Text>
        </Group>
      }
    >
      <Stack gap="md">
        <Text size="sm" c="var(--color-text-secondary)" style={{ lineHeight: 1.5 }}>
          {message}
        </Text>

        {details && <div className="confirm-dialog-details">{details}</div>}

        {requireAckLabel && (
          <Checkbox
            checked={ackChecked}
            disabled={isBusy}
            label={requireAckLabel}
            data-testid="confirm-dialog-ack"
            onChange={(e) => setAckChecked(e.currentTarget.checked)}
          />
        )}

        <Group justify="flex-end" gap="sm" mt="xs">
          <Button
            variant="default"
            size="sm"
            disabled={isBusy}
            onClick={onCancel}
            data-testid="confirm-dialog-cancel"
            data-autofocus
          >
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'light' : 'filled'}
            color={tone === 'danger' ? 'red' : 'cyan'}
            size="sm"
            loading={isBusy}
            disabled={confirmDisabled}
            onClick={() => {
              if (!confirmDisabled) onConfirm();
            }}
            data-testid="confirm-dialog-confirm"
          >
            {isBusy ? busyConfirmLabel : confirmLabel}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
