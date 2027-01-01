import type { ReactNode } from 'react';
import { Badge, Group, Title } from '@mantine/core';
import ExportBundleButtons from './ExportBundleButtons';
import type { ExportBundleFormat } from '../utils/exportCarousel';

interface HeaderProps {
  onExportBundle: (format: ExportBundleFormat) => void;
  exportingFormat: ExportBundleFormat | null;
  exportedFormat: ExportBundleFormat | null;
  disabled?: boolean;
  publishAction?: ReactNode;
}

export default function Header({
  onExportBundle,
  exportingFormat,
  exportedFormat,
  disabled = false,
  publishAction,
}: HeaderProps) {
  return (
    <header className="studio-header">
      <Group gap="sm">
        <Badge variant="light" radius="sm" size="md">
          GO-AI
        </Badge>
        <Title order={4} fw={600}>
          Instagram Carousel Builder
        </Title>
      </Group>

      <Group gap="sm" justify="flex-end" wrap="wrap">
        {publishAction}
        <ExportBundleButtons
          onExportBundle={onExportBundle}
          exportingFormat={exportingFormat}
          exportedFormat={exportedFormat}
          disabled={disabled}
        />
      </Group>
    </header>
  );
}
