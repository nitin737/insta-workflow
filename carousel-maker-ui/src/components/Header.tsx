interface HeaderProps {
  exportAllSlides: () => void;
  isExporting: boolean;
  isExported: boolean;
}

export default function Header({ exportAllSlides, isExporting, isExported }: HeaderProps) {
  const icon = isExporting ? '⏳' : isExported ? '✅' : '📥';
  const label = isExporting ? 'Exporting…' : isExported ? 'Downloaded!' : 'Export Slides (PNG)';

  return (
    <header>
      <div className="logo-container">
        <div className="logo-badge">GO-AI</div>
        <h1 className="app-title">Instagram Carousel Builder</h1>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={exportAllSlides}
          disabled={isExporting}
        >
          <span aria-hidden="true">{icon}</span> {label}
        </button>
      </div>
    </header>
  );
}
