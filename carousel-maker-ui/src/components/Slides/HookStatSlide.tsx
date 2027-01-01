import SlideWrapper from './SlideWrapper';
import type { BaseSlideProps, HookStatSlideData } from '../../types/carousel';
import { resolveHookStatView } from '../../utils/hookStatHelpers';

export type HookStatSlideProps = BaseSlideProps<HookStatSlideData>;

export default function HookStatSlide({
  slideData,
  slideNumber = 1,
  totalSlides = 6,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: HookStatSlideProps) {
  const kicker = typeof slideData?.kicker === 'string' ? slideData.kicker.trim() : '';
  const value = typeof slideData?.value === 'string' ? slideData.value : '';
  const headline = typeof slideData?.headline === 'string' ? slideData.headline : '';
  const attribution =
    typeof slideData?.attribution === 'string' ? slideData.attribution.trim() : '';
  const backgroundImage =
    typeof slideData?.backgroundImage === 'string' && slideData.backgroundImage
      ? slideData.backgroundImage
      : '/slide1-bg.jpg';

  const view = resolveHookStatView(slideData?.variant, value, headline);

  const backdrop = view.watermark ? (
    <div className="hook-stat-wm-frame" aria-hidden="true">
      <span
        className={`hook-stat-watermark${view.variant === 'quote' ? ' hook-stat-watermark--quote' : ''}`}
      >
        {view.watermark}
      </span>
    </div>
  ) : undefined;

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
      badgeText={view.variant === 'quote' ? 'QUOTE' : 'KEY STAT'}
      badgeClass={view.variant === 'quote' ? 'badge-ai' : 'badge-go'}
      handle={handle}
      footerAction={slideNumber < totalSlides ? 'Swipe →' : 'Save Post'}
      backdrop={backdrop}
    >
      <div className="glow-accent-1" />
      <div className="glow-accent-2" />

      <div className={`slide-content hook-stat-content hook-stat-content--${view.variant}`}>
        {kicker && <div className="hook-stat-kicker">{kicker}</div>}

        {view.variant === 'stat' && view.metricToken ? (
          <div className="hook-stat-hero-row">
            <div className={`hook-stat-value hook-stat-value--stat hook-stat-value--${view.valueTier}`}>
              {view.metricToken}
            </div>
            {view.wafflePercent !== null && (
              <div className="hook-stat-meter" aria-hidden="true">
                <div className="hook-stat-waffle">
                  {Array.from({ length: 10 }, (_, idx) => (
                    <span
                      key={idx}
                      className={`hook-stat-waffle-cell${idx < view.waffleLitBlocks ? ' is-lit' : ''}`}
                    />
                  ))}
                </div>
                <div className="hook-stat-meter-legend">
                  <strong>{view.waffleLitBlocks} / 10</strong>
                  <span>{view.wafflePercent}%</span>
                </div>
              </div>
            )}
          </div>
        ) : value ? (
          <div className={`hook-stat-value hook-stat-value--${view.variant} hook-stat-value--${view.valueTier}`}>
            {view.variant === 'quote' ? `“${value}”` : value}
          </div>
        ) : null}

        {view.statement && <h2 className="hook-stat-headline">{view.statement}</h2>}

        {view.supportingLine && (
          <div className="hook-stat-sub-chip">
            <span className="hook-stat-sub-arrow" aria-hidden="true">→</span>
            <span>{view.supportingLine}</span>
          </div>
        )}

        {attribution && <div className="hook-stat-attribution">— {attribution}</div>}
      </div>
    </SlideWrapper>
  );
}
