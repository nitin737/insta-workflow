import SlideWrapper from './SlideWrapper';
import type { BaseSlideProps, HookStatSlideData } from '../../types/carousel';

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
  const variant =
    typeof slideData?.variant === 'string' && slideData.variant.trim().toLowerCase() === 'quote'
      ? 'quote'
      : 'stat';
  const kicker = typeof slideData?.kicker === 'string' ? slideData.kicker.trim() : '';
  const value = typeof slideData?.value === 'string' ? slideData.value : '';
  const headline = typeof slideData?.headline === 'string' ? slideData.headline : '';
  const attribution =
    typeof slideData?.attribution === 'string' ? slideData.attribution.trim() : '';
  const backgroundImage =
    typeof slideData?.backgroundImage === 'string' && slideData.backgroundImage
      ? slideData.backgroundImage
      : '/slide1-bg.jpg';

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
      badgeText={variant === 'quote' ? 'QUOTE' : 'KEY STAT'}
      badgeClass={variant === 'quote' ? 'badge-ai' : 'badge-go'}
      handle={handle}
      footerAction={slideNumber < totalSlides ? 'Swipe →' : 'Save Post'}
    >
      <div className="glow-accent-1" />
      <div className="glow-accent-2" />

      <div className={`slide-content hook-stat-content hook-stat-content--${variant}`}>
        {kicker && <div className="hook-stat-kicker">{kicker}</div>}

        {value && (
          <div className={`hook-stat-value hook-stat-value--${variant}`}>
            {variant === 'quote' ? `“${value}”` : value}
          </div>
        )}

        <h2 className="hook-stat-headline">{headline}</h2>

        {attribution && <div className="hook-stat-attribution">— {attribution}</div>}
      </div>
    </SlideWrapper>
  );
}
