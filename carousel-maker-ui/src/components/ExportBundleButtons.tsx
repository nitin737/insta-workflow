import { Button } from '@mantine/core';
import { Check, FileArchive, FileText } from 'lucide-react';
import type { ExportBundleFormat } from '../utils/exportCarousel';

interface ExportBundleButtonsProps {
  onExportBundle: (format: ExportBundleFormat) => void;
  exportingFormat: ExportBundleFormat | null;
  exportedFormat: ExportBundleFormat | null;
  disabled?: boolean;
}

export default function ExportBundleButtons({
  onExportBundle,
  exportingFormat,
  exportedFormat,
  disabled = false,
}: ExportBundleButtonsProps) {
  const isBusy = exportingFormat !== null;
  const isDisabled = disabled || isBusy;

  const isZipExporting = exportingFormat === 'zip';
  const isZipExported = exportedFormat === 'zip';
  const isPdfExporting = exportingFormat === 'pdf';
  const isPdfExported = exportedFormat === 'pdf';

  const zipLabel = isZipExporting ? 'Exporting ZIP…' : isZipExported ? 'ZIP Downloaded!' : 'Export ZIP';
  const pdfLabel = isPdfExporting ? 'Exporting PDF…' : isPdfExported ? 'PDF Downloaded!' : 'Export PDF';

  return (
    <>
      <Button
        variant="default"
        size="sm"
        onClick={() => onExportBundle('pdf')}
        disabled={isDisabled}
        loading={isPdfExporting}
        leftSection={
          isPdfExported ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <FileText size={16} aria-hidden="true" />
          )
        }
      >
        {pdfLabel}
      </Button>

      <Button
        size="sm"
        onClick={() => onExportBundle('zip')}
        disabled={isDisabled}
        loading={isZipExporting}
        leftSection={
          isZipExported ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <FileArchive size={16} aria-hidden="true" />
          )
        }
      >
        {zipLabel}
      </Button>
    </>
  );
}
