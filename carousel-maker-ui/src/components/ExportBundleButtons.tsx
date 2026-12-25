import { Check, FileArchive, FileText, Loader2 } from 'lucide-react';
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
    <div className="header-actions">
      <button
        type="button"
        className="btn"
        onClick={() => onExportBundle('pdf')}
        disabled={isDisabled}
        aria-busy={isPdfExporting}
      >
        {isPdfExporting ? (
          <Loader2 size={16} className="auto-icon-spin" aria-hidden="true" />
        ) : isPdfExported ? (
          <Check size={16} aria-hidden="true" />
        ) : (
          <FileText size={16} aria-hidden="true" />
        )}
        <span>{pdfLabel}</span>
      </button>

      <button
        type="button"
        className="btn btn-primary"
        onClick={() => onExportBundle('zip')}
        disabled={isDisabled}
        aria-busy={isZipExporting}
      >
        {isZipExporting ? (
          <Loader2 size={16} className="auto-icon-spin" aria-hidden="true" />
        ) : isZipExported ? (
          <Check size={16} aria-hidden="true" />
        ) : (
          <FileArchive size={16} aria-hidden="true" />
        )}
        <span>{zipLabel}</span>
      </button>
    </div>
  );
}
