import ExportBundleButtons from './ExportBundleButtons';
import type { ExportBundleFormat } from '../utils/exportCarousel';

interface HeaderProps {
  onExportBundle: (format: ExportBundleFormat) => void;
  exportingFormat: ExportBundleFormat | null;
  exportedFormat: ExportBundleFormat | null;
  disabled?: boolean;
}

export default function Header({
  onExportBundle,
  exportingFormat,
  exportedFormat,
  disabled = false,
}: HeaderProps) {
  return (
    <header>
      <div className="logo-container">
        <div className="logo-badge">GO-AI</div>
        <h1 className="app-title">Instagram Carousel Builder</h1>
      </div>

      <ExportBundleButtons
        onExportBundle={onExportBundle}
        exportingFormat={exportingFormat}
        exportedFormat={exportedFormat}
        disabled={disabled}
      />
    </header>
  );
}
