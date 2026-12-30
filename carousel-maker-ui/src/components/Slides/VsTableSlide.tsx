import SlideWrapper from './SlideWrapper';
import type { BaseSlideProps, VsTableSlideData } from '../../types/carousel';

export type VsTableSlideProps = BaseSlideProps<VsTableSlideData>;

export default function VsTableSlide({
  slideData,
  slideNumber = 3,
  totalSlides = 6,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: VsTableSlideProps) {
  const headline = typeof slideData?.headline === 'string' ? slideData.headline : '';
  const optionALabel =
    typeof slideData?.optionALabel === 'string' && slideData.optionALabel.trim()
      ? slideData.optionALabel
      : 'Option A';
  const optionBLabel =
    typeof slideData?.optionBLabel === 'string' && slideData.optionBLabel.trim()
      ? slideData.optionBLabel
      : 'Option B';
  const rows = Array.isArray(slideData?.rows) ? slideData.rows.slice(0, 6) : [];
  const verdict = typeof slideData?.verdict === 'string' ? slideData.verdict : '';
  const backgroundImage =
    typeof slideData?.backgroundImage === 'string' && slideData.backgroundImage
      ? slideData.backgroundImage
      : '/background.png';

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      isScalingActive={isScalingActive}
      aspectRatio={aspectRatio}
      showSafeZone={showSafeZone}
      brandTokens={brandTokens}
      isCustomBrandKit={isCustomBrandKit}
      exportSingleSlide={exportSingleSlide}
      onOverflowChange={onOverflowChange}
      backgroundImage={backgroundImage}
      badgeText="COMPARISON"
      badgeClass="badge-go"
      handle={handle}
      footerAction={slideNumber < totalSlides ? 'Swipe →' : 'Save Post'}
    >
      <div className="slide-content vs-table-content">
        <h2 className="s3-heading-title vs-table-title">{headline}</h2>

        <div className="vs-table-shell">
          <table className="vs-table">
            <thead>
              <tr>
                <th className="vs-col-criterion">Criterion</th>
                <th className="vs-col-a">{optionALabel}</th>
                <th className="vs-col-b">{optionBLabel}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const winner =
                  typeof row?.winner === 'string' ? row.winner.trim().toUpperCase() : '';
                const aWins = winner === 'A';
                const bWins = winner === 'B';
                const isTie = winner === 'TIE';
                return (
                  <tr key={idx}>
                    <td className="vs-cell-criterion">
                      <span>{typeof row?.criterion === 'string' ? row.criterion : ''}</span>
                      {isTie && <span className="vs-winner-badge vs-winner-badge--tie">TIE</span>}
                    </td>
                    <td className={aWins ? 'vs-cell-win' : ''}>
                      <span>{typeof row?.optionA === 'string' ? row.optionA : ''}</span>
                      {aWins && <span className="vs-winner-badge">WIN</span>}
                    </td>
                    <td className={bWins ? 'vs-cell-win' : ''}>
                      <span>{typeof row?.optionB === 'string' ? row.optionB : ''}</span>
                      {bWins && <span className="vs-winner-badge">WIN</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {verdict && (
          <div className="vs-table-verdict">
            <span className="vs-table-verdict-label">VERDICT</span>
            <p className="vs-table-verdict-text">{verdict}</p>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
