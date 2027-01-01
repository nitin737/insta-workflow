import type { ReactNode } from 'react';
import { Group, Title } from '@mantine/core';
import ExportBundleButtons from './ExportBundleButtons';
import type { ExportBundleFormat } from '../utils/exportCarousel';

interface HeaderProps {
  onExportBundle: (format: ExportBundleFormat) => void;
  exportingFormat: ExportBundleFormat | null;
  exportedFormat: ExportBundleFormat | null;
  disabled?: boolean;
  publishAction?: ReactNode;
  title?: string;
  subtitle?: ReactNode;
}

export default function Header({
  onExportBundle,
  exportingFormat,
  exportedFormat,
  disabled = false,
  publishAction,
  title = 'Instagram Carousel Builder',
  subtitle,
}: HeaderProps) {
  return (
    <header className="studio-header">
      <Group gap="sm" wrap="wrap">
        <Title order={4} fw={600}>
          {title}
        </Title>
        {subtitle}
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
