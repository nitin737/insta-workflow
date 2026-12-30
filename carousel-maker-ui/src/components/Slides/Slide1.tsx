import { useState } from 'react';
import SlideWrapper from './SlideWrapper';
import type { BaseSlideProps, Slide1Data } from '../../types/carousel';
import { resolveAvatarSlots, resolvePrimaryLanguageLabel } from '../../utils/slideHelpers';

export type Slide1Props = BaseSlideProps<Slide1Data>;

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
};

const AVATAR_INITIALS = ['CO', 'MN', 'DV', 'PR'];

export default function Slide1({
  slideData,
  slideNumber = 1,
  totalSlides = 5,
  headerTheme,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: Slide1Props) {
  const [failedAvatarUrls, setFailedAvatarUrls] = useState<Record<string, true>>({});

  const {
    owner = 'owner',
    repo = 'repo',
    stars = '0.0k',
    bigTitle = 'Repository',
    highlightedText = 'Go (golang)',
    description = '',
    about = '',
    tags = [],
    license = '',
    activity = '',
    watchers = 0,
    forks = 0,
    latestRelease = 'Latest',
    contributorsCount = 7,
    contributorAvatars = [],
    langGoPct = 90.0,
    langOtherPct = 10.0,
    backgroundImage = '/slide1-bg.jpg',
  } = slideData ?? {};

  const safeDescription = typeof description === 'string' ? description : String(description ?? '');
  const safeHighlight = typeof highlightedText === 'string' ? highlightedText : '';
  const safeTags = Array.isArray(tags) ? tags.slice(0, 6) : [];
  const safeContributors = Math.floor(clamp(contributorsCount, 0, 999999, 0));
  const primaryLanguageLabel = resolvePrimaryLanguageLabel(safeHighlight);

  const rawGoPct = clamp(langGoPct, 0, 100, 0);
  const rawOtherPct = clamp(langOtherPct, 0, 100, 0);
  const pctTotal = rawGoPct + rawOtherPct;
  const safeGoPct = pctTotal > 100 ? Number(((rawGoPct / pctTotal) * 100).toFixed(1)) : rawGoPct;
  const safeOtherPct = pctTotal > 100 ? Number((100 - safeGoPct).toFixed(1)) : rawOtherPct;

  const renderGithubHeader = () => {
    if (headerTheme === 'terminal') {
      return (
        <div className="github-pill-header theme-terminal">
          <div className="terminal-left-group">
            <div className="terminal-dots" aria-hidden="true">
              <span className="terminal-dot dot-red"></span>
              <span className="terminal-dot dot-yellow"></span>
              <span className="terminal-dot dot-green"></span>
            </div>
            <div className="terminal-path">
              ~/{owner}/<span className="accent">{repo}</span>
            </div>
          </div>
          <div className="terminal-git-status">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M11.75 2.5a.75.75 0 01.75-.75h1a.75.75 0 01.75.75v1a.75.75 0 01-.75.75h-1a.75.75 0 01-.75-.75v-1zm-6 3a.75.75 0 01.75-.75h5a.75.75 0 01.75.75v5a.75.75 0 01-.75.75h-5a.75.75 0 01-.75-.75v-5z"></path>
            </svg>
            <span>main</span>
            <span className="github-pill-slash">|</span>
            <span>★ {stars}</span>
          </div>
        </div>
      );
    }

    const headerClass = `github-pill-header ${headerTheme && headerTheme !== 'classic' ? `theme-${headerTheme}` : ''}`;
    return (
      <div className={headerClass}>
        <div className="github-pill-left">
          <svg viewBox="0 0 16 16" width="22" height="22" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M2 2.5A2.5 2.5 0 014.5 0h8.75a.75.75 0 01.75.75v12.5a.75.75 0 01-.75.75h-2.5a.75.75 0 110-1.5h1.75v-2h-8a1 1 0 00-.714 1.7.75.75 0 01-1.072 1.05A2.495 2.495 0 012 11.5v-9zm10.5-1V9h-8c-.356 0-.694.074-1 .208V2.5a1 1 0 011-1h8zM5 12.25v3.25a.25.25 0 00.4.2l1.45-1.087a.25.25 0 01.3 0L8.6 15.7a.25.25 0 00.4-.2v-3.25a.25.25 0 00-.25-.25h-3.5a.25.25 0 00-.25.25z"></path>
          </svg>
          <span className="github-pill-repo-owner">{owner}</span>
          <span className="github-pill-slash">/</span>
          <span className="github-pill-repo-name">{repo}</span>
          <span className="github-pill-public-badge">Public</span>
        </div>
        <div className="github-pill-right" aria-hidden="true">
          <span className="github-btn-star">
            <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25zm0 2.445L6.615 5.5a.75.75 0 01-.564.41l-3.097.45 2.24 2.184a.75.75 0 01.216.664l-.528 3.084 2.769-1.456a.75.75 0 01.698 0l2.77 1.456-.53-3.084a.75.75 0 01.216-.664l2.24-2.183-3.096-.45a.75.75 0 01-.564-.41L8 2.694z"></path>
            </svg>
            <span>Star</span>
            <span className="github-star-count">{stars}</span>
          </span>
          <span className="github-btn-arrow">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M4.427 7.427l3.396 3.396a.25.25 0 00.354 0l3.396-3.396A.25.25 0 0011.396 7H4.604a.25.25 0 00-.177.427z"></path>
            </svg>
          </span>
        </div>
      </div>
    );
  };

  const renderSlide1Description = () => {
    const trimmedHighlight = safeHighlight.trim();
    if (!trimmedHighlight) {
      return safeDescription;
    }
    if (safeDescription.toLowerCase().includes(trimmedHighlight.toLowerCase())) {
      const regex = new RegExp(`(${trimmedHighlight.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi');
      const parts = safeDescription.split(regex);
      return (
        <>
          {parts.map((part, i) =>
            part.toLowerCase() === trimmedHighlight.toLowerCase() ? (
              <span key={i} className="github-description-highlight">{part}</span>
            ) : part
          )}
        </>
      );
    }
    return (
      <>
        <span className="github-description-highlight">{trimmedHighlight}</span> {safeDescription}
      </>
    );
  };

  const renderContributors = () => {
    const showCount = Math.min(4, safeContributors);
    const avatarSlots = resolveAvatarSlots(contributorAvatars, showCount);
    const items = [];
    for (let i = 0; i < showCount; i++) {
      const avatarUrl = avatarSlots[i];
      if (avatarUrl && !failedAvatarUrls[avatarUrl]) {
        items.push(
          <img
            key={`${i}-${avatarUrl}`}
            className="github-avatar-img"
            src={avatarUrl}
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            alt=""
            onError={() =>
              setFailedAvatarUrls((prev) =>
                prev[avatarUrl] ? prev : { ...prev, [avatarUrl]: true }
              )
            }
          />
        );
      } else {
        items.push(
          <div
            key={i}
            className={`github-avatar-initials ${i % 2 === 1 ? 'github-avatar-initials--violet' : ''}`}
            aria-hidden="true"
          >
            {AVATAR_INITIALS[i % AVATAR_INITIALS.length]}
          </div>
        );
      }
    }

    if (safeContributors > 4) {
      items.push(
        <div key="more" className="github-contributors-more">
          +{safeContributors - 4}
        </div>
      );
    }

    return items;
  };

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
      showHeader={false}
      handle={handle}
      footerAction="Swipe →"
    >
      <div className="glow-accent-1"></div>

      {renderGithubHeader()}

      <div className="github-hero-center">
        <div className="github-logo-title-row">
          <div className="github-logo-circle">
            <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z"></path>
            </svg>
          </div>
          <h2 className="github-hero-title">{bigTitle}</h2>
        </div>

        <div className="github-hero-description">
          {renderSlide1Description()}
        </div>

        {about && (
          <p className="github-about-text">{about}</p>
        )}

        <div className="github-stats-grid">
          <div className="github-stat-card">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span>{watchers} watching</span>
          </div>
          <div className="github-stat-card">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="18" r="3" />
              <circle cx="6" cy="6" r="3" />
              <circle cx="18" cy="6" r="3" />
              <path d="M18 9v1a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9" />
              <path d="M12 12v3" />
            </svg>
            <span>{forks} forks</span>
          </div>
          <div className="github-stat-card github-stat-card--accent">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
              <line x1="7" y1="7" x2="7.01" y2="7" />
            </svg>
            <span>{latestRelease}</span>
          </div>
          {license && (
            <div className="github-stat-card">
              <span>{license}</span>
            </div>
          )}
          {activity && (
            <div className="github-stat-card">
              <span>{activity}</span>
            </div>
          )}
        </div>

        {safeTags.length > 0 && (
          <div className="github-tag-cloud">
            {safeTags.map((tag, i) => (
              <span key={i} className="github-tag">#{tag}</span>
            ))}
          </div>
        )}
      </div>

      <div className="github-language-vertical-bar">
        <div className="language-bar-track">
          <div className="language-bar-fill go" style={{ height: `${safeGoPct}%` }}></div>
          <div className="language-bar-fill other" style={{ height: `${safeOtherPct}%` }}></div>
        </div>
        <div className="language-bar-labels">
          <span>
            <span className="indicator go" aria-hidden="true"></span>
            {primaryLanguageLabel} {safeGoPct}%
          </span>
          <span>
            <span className="indicator other" aria-hidden="true"></span>
            Other {safeOtherPct}%
          </span>
        </div>
      </div>

      <div className="github-contributors-container">
        <div className="contributors-header">
          <div className="github-contributors-label">
            <span>Contributors</span>
            <span className="github-contributors-badge">{safeContributors}</span>
          </div>
        </div>
        <div className="github-avatar-row">
          {renderContributors()}
        </div>
      </div>
    </SlideWrapper>
  );
}
