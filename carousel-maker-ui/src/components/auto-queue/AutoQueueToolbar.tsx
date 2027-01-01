import type { ReactNode } from 'react';
import { Badge, Button, NativeSelect, SegmentedControl, Tabs } from '@mantine/core';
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
  return (
    <div className="aq-subtabs-row">
      {!hideSubTabs && (
        <Tabs
          value={subTab}
          onChange={(val) => {
            if (val) onSelectTab(val as AutoQueueSubTab);
          }}
          variant="pills"
        >
          <Tabs.List className="aq-subtabs" aria-label="Auto-Queue Views">
            <Tabs.Tab
              value="inbox"
              id={AUTO_QUEUE_TAB_IDS.inbox}
              aria-controls={AUTO_QUEUE_PANEL_IDS.inbox}
              rightSection={
                <Badge
                  size="xs"
                  variant="light"
                  color={blockedCount > 0 ? 'red' : awaitingCount > 0 ? 'yellow' : 'gray'}
                >
                  {awaitingCount + blockedCount}
                </Badge>
              }
            >
              Review Inbox
            </Tabs.Tab>
            <Tabs.Tab
              value="backlog"
              id={AUTO_QUEUE_TAB_IDS.backlog}
              aria-controls={AUTO_QUEUE_PANEL_IDS.backlog}
              rightSection={
                lowFormatsCount > 0 ? (
                  <Badge size="xs" variant="light" color="red">
                    {lowFormatsCount} low
                  </Badge>
                ) : undefined
              }
            >
              Topic Backlog
            </Tabs.Tab>
            <Tabs.Tab
              value="schedule"
              id={AUTO_QUEUE_TAB_IDS.schedule}
              aria-controls={AUTO_QUEUE_PANEL_IDS.schedule}
              rightSection={
                schedDirty ? (
                  <Badge size="xs" variant="light" color="yellow" title="Unsaved changes">
                    ●
                  </Badge>
                ) : (
                  <Badge size="xs" variant="light" color="gray">
                    {enabledSchedulesCount} ON
                  </Badge>
                )
              }
            >
              Schedules &amp; Rotation
            </Tabs.Tab>
          </Tabs.List>
        </Tabs>
      )}

      <div className="aq-toolbar-right">
        {subTab === 'inbox' && (
          <SegmentedControl
            size="xs"
            value={inboxLayout}
            onChange={(val) => onSelectLayout(val as AutoQueueInboxLayout)}
            aria-label="Inbox layout"
            data={[
              {
                value: 'desk',
                label: (
                  <span data-testid="aq-layout-desk" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <PanelLeft size={13} aria-hidden="true" />
                    Review Desk
                  </span>
                ),
              },
              {
                value: 'grid',
                label: (
                  <span data-testid="aq-layout-grid" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <LayoutGrid size={13} aria-hidden="true" />
                    Broadcast Grid
                  </span>
                ),
              },
            ]}
          />
        )}
        {windowControls}
        <span className="aq-window-pill">
          {inFlightCount > 0 ? '● 10s poll · ' : ''}
          {windowLabel ?? 'Last 3d → Next 7d'}
          {scheduleZoneLabel ? ` · ${scheduleZoneLabel}` : ''}
        </span>
        <NativeSelect
          size="xs"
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
        </NativeSelect>
        <Button
          size="xs"
          variant="default"
          onClick={onRefreshSlots}
          disabled={isFetchingSlots}
          title="Refresh queue slots"
          leftSection={
            <RefreshCw
              size={13}
              className={isFetchingSlots ? 'auto-icon-spin' : ''}
              aria-hidden="true"
            />
          }
        >
          Refresh
        </Button>
        <Button
          size="xs"
          disabled={!canRunToolbarTrigger || isTriggering}
          onClick={onTrigger}
          leftSection={
            isTriggering ? (
              <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={13} aria-hidden="true" />
            )
          }
        >
          {useMultiRunAll ? 'Run All Tomorrow' : 'Generate Tomorrow Now'}
        </Button>
      </div>
    </div>
  );
}
