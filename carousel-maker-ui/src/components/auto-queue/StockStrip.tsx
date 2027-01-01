import { Button } from '@mantine/core';
import { Loader2, Wand2 } from 'lucide-react';
import type { DeckFormat } from '../../services/instaApi';
import {
  formatCountdownSeconds,
  formatShortDeckLabel,
  type FormatStockCount,
} from '../../utils/autoQueueHelpers';
import '../../styles/auto-queue-v2-backlog.css';

export interface StockStripProps {
  stockCounts: readonly FormatStockCount[];
  firstLowFormat: DeckFormat | null;
  isInventingTopics: boolean;
  isQuotaBlocked: boolean;
  retryCountdownSeconds: number;
  onJumpToBacklog: (format: DeckFormat | '') => void;
  onInventLowFormat: (format: DeckFormat, count: number) => void;
  extraClassName?: string;
  showManageButton?: boolean;
  recommendedPillar?: string | null;
  onInventPreviewLabel?: string;
}

export default function StockStrip({
  stockCounts,
  firstLowFormat,
  isInventingTopics,
  isQuotaBlocked,
  retryCountdownSeconds,
  onJumpToBacklog,
  onInventLowFormat,
  extraClassName,
  showManageButton = false,
  recommendedPillar,
  onInventPreviewLabel,
}: StockStripProps) {
  const trimmedRecommendedPillar = recommendedPillar?.trim() || '';

  return (
    <div
      className={`aq-stock-strip${extraClassName ? ` ${extraClassName}` : ''}`}
      aria-label="Pending Topic Stock by Format"
    >
      <div className="aq-stock-left">
        <span className="aq-kpi-label">Pending Stock</span>
        <div className="aq-stock-pills">
          {stockCounts.map(({ deckFormat, count }) => {
            if (deckFormat === 'REPO_CARD_LEGACY') {
              return (
                <button
                  key={deckFormat}
                  type="button"
                  className="aq-stock-pill aq-stock-pill--ok"
                  onClick={() => onJumpToBacklog(deckFormat)}
                  title="GitHub discovery automatic + pinned backlog"
                >
                  {formatShortDeckLabel(deckFormat)}: Auto{count > 0 ? ` (+${count} pinned)` : ''}
                </button>
              );
            }
            const stateClass =
              count === 0 ? 'aq-stock-pill--low' : count === 1 ? 'aq-stock-pill--warn' : '';
            return (
              <button
                key={deckFormat}
                type="button"
                className={`aq-stock-pill ${stateClass}`}
                onClick={() => onJumpToBacklog(deckFormat)}
                title={`Jump to Topic Backlog filtered to ${deckFormat}`}
              >
                {deckFormat}: {count}
                {count === 0 ? ' ⚠' : ''}
              </button>
            );
          })}
          {trimmedRecommendedPillar && (
            <span
              className="aq-insights-chip aq-insights-chip--static"
              title="Winning pillar advisory from published post insights"
            >
              Insights pick: {trimmedRecommendedPillar}
            </span>
          )}
        </div>
      </div>

      <div className="aq-actions">
        {showManageButton && (
          <Button
            size="xs"
            variant="default"
            onClick={() => onJumpToBacklog('')}
          >
            Manage Backlog
          </Button>
        )}
        {firstLowFormat && (
          <Button
            size="xs"
            disabled={isInventingTopics || isQuotaBlocked}
            onClick={() => onInventLowFormat(firstLowFormat, 2)}
            leftSection={
              isInventingTopics ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <Wand2 size={13} aria-hidden="true" />
              )
            }
          >
            {isQuotaBlocked
              ? `Retry in ${formatCountdownSeconds(retryCountdownSeconds)}`
              : (onInventPreviewLabel ?? `Invent 2 ${firstLowFormat}`)}
          </Button>
        )}
      </div>
    </div>
  );
}
