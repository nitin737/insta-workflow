import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { LayoutGrid, Loader2, PanelLeft, RefreshCw, Sparkles } from 'lucide-react';
import type { InstagramAccount } from '../../services/instaApi';
import type { AutoQueueInboxLayout } from '../../utils/autoQueueHelpers';
import type { AutoQueueSubTab } from '../../hooks/useAutoQueueController';

export const AUTO_QUEUE_TAB_IDS = {
  inbox: 'aq-tab-inbox',
  backlog: 'aq-tab-backlog',
  schedule: 'aq-tab-schedule',
} as const satisfies Record<AutoQueueSubTab, string>;

export const AUTO_QUEUE_PANEL_IDS = {
  inbox: 'aq-panel-inbox',
  backlog: 'aq-panel-backlog',
  schedule: 'aq-panel-schedule',
} as const satisfies Record<AutoQueueSubTab, string>;

const SUB_TAB_ORDER: readonly AutoQueueSubTab[] = ['inbox', 'backlog', 'schedule'];

export interface AutoQueueToolbarProps {
  subTab: AutoQueueSubTab;
  onSelectTab: (tab: AutoQueueSubTab) => boolean | void;
  inboxLayout: AutoQueueInboxLayout;
  onSelectLayout: (layout: AutoQueueInboxLayout) => void;
  accounts: readonly InstagramAccount[];
  slotFilterAccount: string;
  onChangeSlotFilterAccount: (accountId: string) => void;
  awaitingCount: number;
  blockedCount: number;
  lowFormatsCount: number;
  schedDirty: boolean;
  enabledSchedulesCount: number;
  inFlightCount: number;
  isFetchingSlots: boolean;
  onRefreshSlots: () => void;
  isTriggering: boolean;
  useMultiRunAll: boolean;
  canRunToolbarTrigger: boolean;
  onTrigger: () => void;
  hideSubTabs?: boolean;
  windowLabel?: string;
  windowControls?: ReactNode;
  scheduleZoneLabel?: string;
}

export default function AutoQueueToolbar({
  subTab,
  onSelectTab,
  inboxLayout,
  onSelectLayout,
  accounts,
  slotFilterAccount,
  onChangeSlotFilterAccount,
  awaitingCount,
  blockedCount,
  lowFormatsCount,
  schedDirty,
  enabledSchedulesCount,
  inFlightCount,
  isFetchingSlots,
  onRefreshSlots,
  isTriggering,
  useMultiRunAll,
  canRunToolbarTrigger,
  onTrigger,
  hideSubTabs = false,
  windowLabel,
  windowControls,
  scheduleZoneLabel,
}: AutoQueueToolbarProps) {
  const tabRefs = useRef<Record<AutoQueueSubTab, HTMLButtonElement | null>>({
    inbox: null,
    backlog: null,
    schedule: null,
  });

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    current: AutoQueueSubTab,
  ) => {
    const currentIndex = SUB_TAB_ORDER.indexOf(current);
    let nextIndex = -1;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % SUB_TAB_ORDER.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + SUB_TAB_ORDER.length) % SUB_TAB_ORDER.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = SUB_TAB_ORDER.length - 1;
    }
    if (nextIndex < 0) return;

    event.preventDefault();
    event.stopPropagation();
    const nextTab = SUB_TAB_ORDER[nextIndex];
    if (onSelectTab(nextTab) !== false) {
      tabRefs.current[nextTab]?.focus();
    }
  };

  return (
    <div className="aq-subtabs-row">
      {!hideSubTabs && (
        <div className="aq-subtabs" role="tablist" aria-label="Auto-Queue Views">
          <button
            ref={(el) => {
              tabRefs.current.inbox = el;
            }}
            id={AUTO_QUEUE_TAB_IDS.inbox}
            type="button"
            role="tab"
            aria-selected={subTab === 'inbox'}
            aria-controls={AUTO_QUEUE_PANEL_IDS.inbox}
            tabIndex={subTab === 'inbox' ? 0 : -1}
            className={`aq-subtab${subTab === 'inbox' ? ' active' : ''}`}
            onClick={() => onSelectTab('inbox')}
            onKeyDown={(e) => handleTabKeyDown(e, 'inbox')}
          >
            Review Inbox
            <span
              className={`aq-count-chip${blockedCount > 0 ? ' aq-count-chip--err' : awaitingCount > 0 ? ' aq-count-chip--warn' : ''}`}
            >
              {awaitingCount + blockedCount}
            </span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.backlog = el;
            }}
            id={AUTO_QUEUE_TAB_IDS.backlog}
            type="button"
            role="tab"
            aria-selected={subTab === 'backlog'}
            aria-controls={AUTO_QUEUE_PANEL_IDS.backlog}
            tabIndex={subTab === 'backlog' ? 0 : -1}
            className={`aq-subtab${subTab === 'backlog' ? ' active' : ''}`}
            onClick={() => onSelectTab('backlog')}
            onKeyDown={(e) => handleTabKeyDown(e, 'backlog')}
          >
            Topic Backlog
            {lowFormatsCount > 0 && (
              <span className="aq-count-chip aq-count-chip--err">{lowFormatsCount} low</span>
            )}
          </button>
          <button
            ref={(el) => {
              tabRefs.current.schedule = el;
            }}
            id={AUTO_QUEUE_TAB_IDS.schedule}
            type="button"
            role="tab"
            aria-selected={subTab === 'schedule'}
            aria-controls={AUTO_QUEUE_PANEL_IDS.schedule}
            tabIndex={subTab === 'schedule' ? 0 : -1}
            className={`aq-subtab${subTab === 'schedule' ? ' active' : ''}`}
            onClick={() => onSelectTab('schedule')}
            onKeyDown={(e) => handleTabKeyDown(e, 'schedule')}
          >
            Schedules &amp; Rotation
            {schedDirty ? (
              <span className="aq-count-chip aq-count-chip--warn" title="Unsaved changes">
                ●
              </span>
            ) : (
              <span className="aq-count-chip">{enabledSchedulesCount} ON</span>
            )}
          </button>
        </div>
      )}

      <div className="aq-toolbar-right">
        {subTab === 'inbox' && (
          <div className="aq-layout-seg" role="group" aria-label="Inbox layout">
            <button
              type="button"
              className={`aq-layout-btn${inboxLayout === 'desk' ? ' active' : ''}`}
              aria-pressed={inboxLayout === 'desk'}
              data-testid="aq-layout-desk"
              onClick={() => onSelectLayout('desk')}
            >
              <PanelLeft size={13} aria-hidden="true" />
              Review Desk
            </button>
            <button
              type="button"
              className={`aq-layout-btn${inboxLayout === 'grid' ? ' active' : ''}`}
              aria-pressed={inboxLayout === 'grid'}
              data-testid="aq-layout-grid"
              onClick={() => onSelectLayout('grid')}
            >
              <LayoutGrid size={13} aria-hidden="true" />
              Broadcast Grid
            </button>
          </div>
        )}
        {windowControls}
        <span className="aq-window-pill">
          {inFlightCount > 0 ? '● 10s poll · ' : ''}
          {windowLabel ?? 'Last 3d → Next 7d'}
          {scheduleZoneLabel ? ` · ${scheduleZoneLabel}` : ''}
        </span>
        <select
          className="aq-input aq-input--compact"
          aria-label="Filter slots by account"
          value={slotFilterAccount}
          onChange={(e) => onChangeSlotFilterAccount(e.target.value)}
        >
          <option value="ALL">All Accounts ({accounts.length})</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.handle}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="aq-btn aq-btn--sm"
          onClick={onRefreshSlots}
          disabled={isFetchingSlots}
          title="Refresh queue slots"
        >
          <RefreshCw
            size={13}
            className={isFetchingSlots ? 'auto-icon-spin' : ''}
            aria-hidden="true"
          />
          Refresh
        </button>
        <button
          type="button"
          className="aq-btn aq-btn--primary aq-btn--sm"
          disabled={!canRunToolbarTrigger || isTriggering}
          onClick={onTrigger}
        >
          {isTriggering ? (
            <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
          ) : (
            <Sparkles size={13} aria-hidden="true" />
          )}
          {useMultiRunAll ? 'Run All Tomorrow' : 'Generate Tomorrow Now'}
        </button>
      </div>
    </div>
  );
}
