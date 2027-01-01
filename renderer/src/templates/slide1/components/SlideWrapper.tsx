import React, { ReactNode } from 'react';
import { resolveBgStyle, resolveThemePreset, sanitizeLogoDataUrl, type BgStyle, type ThemePreset } from '../../../themes';

interface SlideWrapperProps {
  slideNumber: number;
  backgroundImage: string;
  showHeader?: boolean;
  badgeText?: string;
  badgeClass?: string;
  handle?: string;
  footerAction?: string;
  totalSlides?: number;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
  isCustomBrandKit?: boolean;
  backdrop?: ReactNode;
  children?: ReactNode;
}

function sanitizeCssUrl(raw?: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/['"()\\<>\r\n]/.test(trimmed)) return '';
  return trimmed;
}

export default function SlideWrapper({
  slideNumber,
  backgroundImage,
  showHeader = true,
  badgeText = '',
  badgeClass = 'badge-go',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  totalSlides = 5,
  logoDataUrl,
  bgStyle,
  themePreset,
  isCustomBrandKit = false,
  backdrop,
  children
}: SlideWrapperProps) {
  const safeBg = sanitizeCssUrl(backgroundImage);
  const safeLogoDataUrl = sanitizeLogoDataUrl(logoDataUrl);
  const resolvedBgStyle = resolveBgStyle(bgStyle, 'radial');
  const resolvedPreset = resolveThemePreset(themePreset, 'obsidian-bento');
  const usePlainPresetCanvas = isCustomBrandKit || resolvedPreset !== 'obsidian-bento';
  const innerClassName = usePlainPresetCanvas
    ? `slide-inner slide-inner--bg-${resolvedBgStyle}`
    : 'slide-inner';
  const innerStyle = usePlainPresetCanvas
    ? { backgroundColor: 'var(--color-primary)' }
    : safeBg
      ? {
          backgroundImage: `linear-gradient(180deg, rgba(11, 15, 25, 0.36) 0%, rgba(11, 15, 25, 0.46) 100%), url('${safeBg}')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }
      : undefined;

  return (
    <div 
      className={`slide-wrapper actual-size`} 
      id={`slide-${slideNumber}-wrap`}
    >
      <div 
        className={innerClassName}
        id={`slide-${slideNumber}`}
        data-theme-preset={resolvedPreset}
        style={innerStyle}
      >
        {backdrop}
        {showHeader && (
          <div className="slide-header">
            <div className="slide-header-left">
              {safeLogoDataUrl && (
                <img
                  className="slide-header-logo"
                  src={safeLogoDataUrl}
                  alt=""
                />
              )}
              <div className={`slide-badge ${badgeClass}`}>{badgeText}</div>
            </div>
            <div className="slide-header-right">
              <div className="slide-progress-track" aria-hidden="true">
                <div
                  className="slide-progress-fill"
                  style={{ width: `${Math.min(100, Math.max(10, Math.round((slideNumber / Math.max(1, totalSlides)) * 100)))}%` }}
                />
              </div>
              <div className="footer-page">{slideNumber} / {totalSlides}</div>
            </div>
          </div>
        )}
        
        {children}
        
        <div className="slide-footer">
          <div className="footer-handle">{handle}</div>
          {footerAction && <div className="footer-action">{footerAction}</div>}
        </div>
      </div>
    </div>
  );
}
