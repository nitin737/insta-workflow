import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Group, Skeleton, Stack } from '@mantine/core';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Sparkles } from 'lucide-react';
import {
  useAutoQueueController,
  type UseAutoQueueControllerOptions,
} from '../hooks/useAutoQueueController';
import {
  formatCountdownSeconds,
  getBroadcastGridTemplateColumns,
} from '../utils/autoQueueHelpers';
import AutoQueueToolbar, {
  AUTO_QUEUE_PANEL_IDS,
  AUTO_QUEUE_TAB_IDS,
} from './auto-queue/AutoQueueToolbar';
import BroadcastGrid from './auto-queue/BroadcastGrid';
import InboxFiltersBar from './auto-queue/InboxFiltersBar';
import InventTopicsPreviewModal from './auto-queue/InventTopicsPreviewModal';
import ReviewDesk from './auto-queue/ReviewDesk';
import ScheduleEditorTab from './auto-queue/ScheduleEditorTab';
import StockStrip from './auto-queue/StockStrip';
import TopicBacklogTab from './auto-queue/TopicBacklogTab';

export type AutoQueuePanelProps = UseAutoQueueControllerOptions;

export default function AutoQueuePanel(props: AutoQueuePanelProps = {}) {
  const c = useAutoQueueController(props);

  const renderUnsavedBar = () => {
    if (!c.pendingNav) return null;
    return (
      <Alert
        color="yellow"
        variant="light"
        icon={<AlertTriangle size={14} aria-hidden="true" />}
        title="You have unsaved schedule changes."
      >
        <Group justify="space-between" align="center" gap="xs" wrap="wrap">
          <span>Discard edits and switch?</span>
          <Group gap="xs">
            <Button size="xs" color="red" onClick={c.discardAndProceed}>
              Discard &amp; Switch
            </Button>
            <Button size="xs" variant="subtle" onClick={c.cancelPendingNav}>
              Keep Editing
            </Button>
          </Group>
        </Group>
      </Alert>
    );
  };

  const renderEmptyInbox = () => {
    if (c.accounts.length === 0) {
      return (
        <div className="aq-empty-box">
          <Badge size="xs" variant="light" color="yellow">STEP 1 OF 2</Badge>
          <h3>Connect an Instagram account first</h3>
          <p className="aq-muted aq-empty-desc">
            Planner runs per account so each handle gets its own daily slot rotation and
            Brand Kit.
          </p>
          <Button
            size="sm"
            onClick={() => c.openAccountsModal()}
          >
            Manage Accounts
          </Button>
        </div>
      );
    }
    if (c.schedules.length === 0) {
      return (
        <div className="aq-empty-box">
          <Badge size="xs" variant="light" color="cyan">STEP 2 OF 2</Badge>
          <h3>No daily schedule configured yet</h3>
          <p className="aq-muted aq-empty-desc">
            Save your night-before generation time and mixed rotation to start queuing
            tomorrow&apos;s carousels.
          </p>
          <Button
            size="sm"
            onClick={() => c.requestSubTab('schedule')}
          >
            Configure Schedule
          </Button>
        </div>
      );
    }
    if (c.slotFilterAccount !== 'ALL') {
      return (
        <div className="aq-empty-box">
          <Badge size="xs" variant="light" color="gray">0 MATCHES</Badge>
          <h3>No slots match the active account filter</h3>
          <Button
            size="xs"
            variant="default"
            onClick={() => c.setSlotFilterAccount('ALL')}
          >
            Clear filter
          </Button>
        </div>
      );
    }
    return (
      <div className="aq-empty-box">
        <Badge size="xs" variant="light" color="teal">ALL CAUGHT UP</Badge>
        <h3>No pending slots in the {c.windowLabel} window</h3>
        <p className="aq-muted aq-empty-desc">
          Next night-before generation runs automatically at{' '}
          <strong>{c.broadcastCornerLabel}</strong> ({c.scheduleZoneLabel}).
        </p>
        <Button
          size="xs"
          variant="default"
          disabled={!c.canTriggerSelectedAccount || c.isTriggering}
          onClick={() => void c.handleTriggerTomorrow()}
          leftSection={
            c.isTriggering ? (
              <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={13} aria-hidden="true" />
            )
          }
        >
          Generate Tomorrow Now
        </Button>
      </div>
    );
  };

  const filtersBar = (
    <InboxFiltersBar
      filters={c.inboxFilters}
      statusCounts={c.inboxStatusCounts}
      availableDeckFormats={c.availableDeckFormats}
      onChangeFilters={c.setInboxFilters}
      onClearFilters={c.clearInboxFilters}
      windowControls={{
        window: c.dateWindow,
        onShift: c.handleShiftDateWindow,
        onToday: c.handleResetDateWindowToday,
        onChangeSpan: c.handleChangeDateWindowSpan,
        disabled: c.slotsQuery.isFetching,
      }}
      filteredSlots={c.filteredSlots}
      scheduleByAccountId={c.scheduleByAccountId}
      defaultTimeZone={c.activeQueryTimeZone}
      onBatchComplete={() => c.invalidateAll()}
      disabled={c.isTriggering}
    />
  );

  return (
    <div className="aq-workspace" data-testid="auto-queue-panel">
      {/* Feedback & Live Gemini 429 Countdown */}
      {c.feedbackError && (
        <Alert
          color="red"
          variant="light"
          icon={<AlertTriangle size={14} aria-hidden="true" />}
          data-testid="aq-error-banner"
        >
          <Group justify="space-between" align="flex-start" gap="sm" wrap="wrap">
            <Stack gap={6}>
              <strong>{c.feedbackError}</strong>
              {(c.feedbackErrorCode || c.feedbackQuotaMeta.length > 0 || c.quotaBannerActive) && (
                <Group gap={6} wrap="wrap">
                  {c.feedbackErrorCode && (
                    <Badge size="xs" variant="light" color="red">{c.feedbackErrorCode}</Badge>
                  )}
                  {c.feedbackQuotaMeta.map((meta) => (
                    <Badge key={meta} size="xs" variant="light" color="gray">
                      {meta}
                    </Badge>
                  ))}
                  {c.quotaBannerActive && (
                    <Badge
                      size="xs"
                      variant="light"
                      color={c.isQuotaBlocked ? 'yellow' : 'teal'}
                    >
                      {c.isQuotaBlocked
                        ? `RETRY IN: ${formatCountdownSeconds(c.retryCountdownSeconds)}`
                        : 'READY TO RETRY'}
                    </Badge>
                  )}
                </Group>
              )}
            </Stack>
            <Group gap="xs">
              {c.feedbackError.includes('in Queue') && c.selectedSlot?.jobId && (
                <Button
                  component={Link}
                  to={`/queue?jobId=${encodeURIComponent(c.selectedSlot.jobId)}`}
                  size="xs"
                  variant="default"
                  leftSection={<ExternalLink size={12} aria-hidden="true" />}
                  data-testid="aq-error-open-queue"
                >
                  Open in Queue
                </Button>
              )}
              <Button size="xs" variant="subtle" onClick={c.dismissError}>
                Dismiss
              </Button>
            </Group>
          </Group>
        </Alert>
      )}

      {c.feedbackNotice && !c.feedbackError && (
        <Alert
          color="teal"
          variant="light"
          role="status"
          aria-live="polite"
          icon={<CheckCircle2 size={14} aria-hidden="true" />}
          withCloseButton
          onClose={c.dismissNotice}
        >
          {c.feedbackNotice}
        </Alert>
      )}

      <AutoQueueToolbar
        subTab={c.subTab}
        onSelectTab={c.requestSubTab}
        inboxLayout={c.inboxLayout}
        onSelectLayout={c.setInboxLayoutSafely}
        accounts={c.accounts}
        slotFilterAccount={c.slotFilterAccount}
        onChangeSlotFilterAccount={c.setSlotFilterAccount}
        awaitingCount={c.awaitingCount}
        blockedCount={c.blockedCount}
        lowFormatsCount={c.lowFormats.length}
        schedDirty={c.schedDirty}
        enabledSchedulesCount={c.enabledSchedulesCount}
        inFlightCount={c.inFlightCount}
        isFetchingSlots={c.slotsQuery.isFetching}
        onRefreshSlots={() => void c.slotsQuery.refetch()}
        isTriggering={c.isTriggering}
        useMultiRunAll={c.useMultiRunAll}
        canRunToolbarTrigger={c.canRunToolbarTrigger}
        windowLabel={c.windowLabel}
        scheduleZoneLabel={c.scheduleZoneLabel}
        onTrigger={() =>
          void (c.useMultiRunAll ? c.handleRunAllTomorrow() : c.handleTriggerTomorrow())
        }
      />

      {c.subTab === 'inbox' && (
        <div
          id={AUTO_QUEUE_PANEL_IDS.inbox}
          role="tabpanel"
          aria-labelledby={AUTO_QUEUE_TAB_IDS.inbox}
        >
          {renderUnsavedBar()}
          {c.inboxLayout === 'desk' && (
            <StockStrip
              stockCounts={c.stockCounts}
              firstLowFormat={c.firstLowFormat}
              isInventingTopics={c.isInventingTopics}
              isQuotaBlocked={c.isQuotaBlocked}
              retryCountdownSeconds={c.retryCountdownSeconds}
              recommendedPillar={c.recommendedPillar}
              onJumpToBacklog={c.jumpToBacklog}
              onInventLowFormat={(fmt, count) => void c.handleInventTopics(fmt, count)}
            />
          )}

          {c.slotsQuery.isLoading ? (
            c.inboxLayout === 'grid' ? (
              <div
                className="aq-bcast-wrap"
                role="status"
                aria-busy="true"
                data-testid="aq-slots-skeleton"
              >
                <span className="aq-sr-only">Loading Planner slots…</span>
                <div
                  className="aq-bcast-grid"
                  style={{
                    gridTemplateColumns: getBroadcastGridTemplateColumns(c.visibleAccounts.length),
                  }}
                  aria-hidden="true"
                >
                  <div className="aq-bcast-corner">
                    <Skeleton height={12} width="70%" radius="sm" />
                  </div>
                  {Array.from({ length: Math.max(1, c.visibleAccounts.length) }).map(
                    (_, colIdx) => (
                      <div key={`skel-head-${colIdx}`} className="aq-bcast-col-head">
                        <Stack gap={6}>
                          <Skeleton height={14} width="65%" radius="sm" />
                          <Skeleton height={10} width="45%" radius="sm" />
                        </Stack>
                      </div>
                    ),
                  )}
                  {Array.from({ length: 2 }).flatMap((_, rowIdx) => [
                    <div key={`skel-time-${rowIdx}`} className="aq-bcast-time-cell">
                      <Stack gap={6}>
                        <Skeleton height={14} width="60%" radius="sm" />
                        <Skeleton height={10} width="40%" radius="sm" />
                      </Stack>
                    </div>,
                    ...Array.from({ length: Math.max(1, c.visibleAccounts.length) }).map(
                      (__, colIdx) => (
                        <div
                          key={`skel-cell-${rowIdx}-${colIdx}`}
                          className="aq-skeleton-card aq-skeleton-card--grid"
                        >
                          <Group gap="xs">
                            <Skeleton height={18} width={64} radius="xl" />
                            <Skeleton height={18} width={54} radius="xl" />
                          </Group>
                          <Group gap={6}>
                            {[0, 1, 2, 3].map((thumbIdx) => (
                              <Skeleton key={thumbIdx} height={44} width={36} radius="sm" />
                            ))}
                          </Group>
                          <Skeleton height={14} width="75%" radius="sm" />
                        </div>
                      ),
                    ),
                  ])}
                </div>
              </div>
            ) : (
              <div
                className="aq-desk-grid"
                role="status"
                aria-busy="true"
                data-testid="aq-slots-skeleton"
              >
                <span className="aq-sr-only">Loading Planner slots…</span>
                <Stack gap="xs" aria-hidden="true">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={`skel-desk-${idx}`} className="aq-skeleton-card aq-skeleton-card--desk">
                      <Group justify="space-between" mb={6}>
                        <Skeleton height={12} width={72} radius="sm" />
                        <Skeleton height={18} width={64} radius="xl" />
                      </Group>
                      <Skeleton height={14} width="80%" radius="sm" mb={6} />
                      <Skeleton height={10} width="50%" radius="sm" />
                    </div>
                  ))}
                </Stack>
                <div
                  className="aq-skeleton-card aq-skeleton-card--pane aq-review-pane--desktop"
                  aria-hidden="true"
                >
                  <Group justify="space-between" mb="sm">
                    <Skeleton height={12} width={96} radius="sm" />
                    <Skeleton height={18} width={72} radius="xl" />
                  </Group>
                  <div className="aq-review-body">
                    <Skeleton height={220} width={176} radius="md" />
                    <Stack gap="xs" style={{ flex: 1 }}>
                      <Skeleton height={16} width="70%" radius="sm" />
                      <Skeleton height={12} width="100%" radius="sm" />
                      <Skeleton height={12} width="90%" radius="sm" />
                      <Skeleton height={10} width="55%" radius="sm" />
                    </Stack>
                  </div>
                </div>
              </div>
            )
          ) : c.inboxLayout === 'desk' && c.slots.length === 0 && !c.isInboxFiltered ? (
            renderEmptyInbox()
          ) : c.inboxLayout === 'grid' &&
            (c.accounts.length === 0 || (c.schedules.length === 0 && c.slots.length === 0)) ? (
            renderEmptyInbox()
          ) : c.inboxLayout === 'grid' ? (
            <>
              {c.broadcastRows.length === 0 && !c.isInboxFiltered ? (
                renderEmptyInbox()
              ) : (
                <BroadcastGrid
                  visibleAccounts={c.visibleAccounts}
                  broadcastRows={c.broadcastRows}
                  accountById={c.accountById}
                  scheduleByAccountId={c.scheduleByAccountId}
                  brandKitNameById={c.brandKitNameById}
                  browserTimeZone={c.browserTimeZone}
                  activeTimeZone={c.activeQueryTimeZone}
                  todayYmd={c.todayYmd}
                  cornerLabel={c.broadcastCornerLabel}
                  cornerTitle={`${c.scheduleZoneLabel} Slots`}
                  filtersBar={filtersBar}
                  isFiltered={c.isInboxFiltered}
                  onClearFilters={c.clearInboxFilters}
                  awaitingCount={c.awaitingCount}
                  overdueCount={c.overdueCount}
                  scheduledApprovedCount={c.scheduledApprovedCount}
                  blockedCount={c.blockedCount}
                  selectedSlot={c.selectedSlot}
                  gridDrawerOpen={c.gridDrawerOpen}
                  onOpenGridSlotDrawer={c.openGridSlotDrawer}
                  onCloseGridDrawer={c.closeGridDrawer}
                  onOpenAccountSchedule={c.requestOpenAccountSchedule}
                  onTriggerAccountForDate={(accId, dateKey, cellKey) =>
                    void c.handleTriggerAccountForDate(accId, dateKey, cellKey)
                  }
                  busyTriggerCells={c.busyTriggerCells}
                  isTriggering={c.isTriggering}
                  busySlotIds={c.busySlotIds}
                  slideIdx={c.slideIdx}
                  onChangeSlideIdx={c.setSlideIdx}
                  copiedSlotId={c.copiedSlotId}
                  isQuotaBlocked={c.isQuotaBlocked}
                  retryCountdownSeconds={c.retryCountdownSeconds}
                  confirmSkipSlotId={c.confirmSkipSlotId}
                  onRequestSkipConfirm={c.setConfirmSkipSlotId}
                  onCopyCaption={(slot) => void c.handleCopyCaption(slot)}
                  onJumpToBacklog={c.jumpToBacklog}
                  onOpenAccountsModal={() => c.openAccountsModal()}
                  onRunSlotAction={c.runSlotAction}
                  onApproveSlot={c.handleApproveSlot}
                />
              )}
              <StockStrip
                stockCounts={c.stockCounts}
                firstLowFormat={c.firstLowFormat}
                isInventingTopics={c.isInventingTopics}
                isQuotaBlocked={c.isQuotaBlocked}
                retryCountdownSeconds={c.retryCountdownSeconds}
                recommendedPillar={c.recommendedPillar}
                onJumpToBacklog={c.jumpToBacklog}
                onInventLowFormat={(fmt, count) => void c.handleInventTopics(fmt, count)}
                extraClassName="aq-bcast-stock-bottom"
                showManageButton
              />
            </>
          ) : (
            <ReviewDesk
              slotsByDay={c.slotsByDay}
              selectedSlot={c.selectedSlot}
              accountById={c.accountById}
              scheduleByAccountId={c.scheduleByAccountId}
              defaultTimeZone={c.activeQueryTimeZone}
              browserTimeZone={c.browserTimeZone}
              awaitingCount={c.awaitingCount}
              overdueCount={c.overdueCount}
              scheduledApprovedCount={c.scheduledApprovedCount}
              blockedCount={c.blockedCount}
              slideIdx={c.slideIdx}
              onChangeSlideIdx={c.setSlideIdx}
              busySlotIds={c.busySlotIds}
              copiedSlotId={c.copiedSlotId}
              isQuotaBlocked={c.isQuotaBlocked}
              retryCountdownSeconds={c.retryCountdownSeconds}
              confirmSkipSlotId={c.confirmSkipSlotId}
              onRequestSkipConfirm={c.setConfirmSkipSlotId}
              onSelectSlot={c.selectDeskSlot}
              onCopyCaption={(slot) => void c.handleCopyCaption(slot)}
              onJumpToBacklog={c.jumpToBacklog}
              onOpenAccountsModal={() => c.openAccountsModal()}
              onRunSlotAction={c.runSlotAction}
              isMobileViewport={c.isMobileViewport}
              mobileSheetOpen={c.mobileSheetOpen}
              onCloseMobileSheet={c.closeMobileSheet}
              filtersBar={filtersBar}
              isFiltered={c.isInboxFiltered}
              onClearFilters={c.clearInboxFilters}
            />
          )}
        </div>
      )}

      {c.subTab === 'backlog' && (
        <div
          id={AUTO_QUEUE_PANEL_IDS.backlog}
          role="tabpanel"
          aria-labelledby={AUTO_QUEUE_TAB_IDS.backlog}
        >
          {renderUnsavedBar()}
          <StockStrip
            stockCounts={c.stockCounts}
            firstLowFormat={c.firstLowFormat}
            isInventingTopics={c.isInventingTopics}
            isQuotaBlocked={c.isQuotaBlocked}
            retryCountdownSeconds={c.retryCountdownSeconds}
            recommendedPillar={c.recommendedPillar}
            onJumpToBacklog={c.jumpToBacklog}
            onInventLowFormat={(fmt, count) => void c.handleInventTopics(fmt, count)}
          />
          <TopicBacklogTab
            accounts={c.accounts}
            accountById={c.accountById}
            topics={c.topics}
            isLoadingTopics={c.topicsQuery.isLoading}
            topicStatusFilter={c.topicStatusFilter}
            onChangeTopicStatusFilter={c.setTopicStatusFilter}
            topicFormatFilter={c.topicFormatFilter}
            onChangeTopicFormatFilter={c.setTopicFormatFilter}
            newTopicFormat={c.newTopicFormat}
            onChangeNewTopicFormat={c.setNewTopicFormat}
            newTopicPillar={c.newTopicPillar}
            onChangeNewTopicPillar={c.setNewTopicPillar}
            newTopicTone={c.newTopicTone}
            onChangeNewTopicTone={c.setNewTopicTone}
            newTopicSlideCount={c.newTopicSlideCount}
            onChangeNewTopicSlideCount={c.setNewTopicSlideCount}
            newTopicAccountScope={c.newTopicAccountScope}
            onChangeNewTopicAccountScope={c.setNewTopicAccountScope}
            bulkTopicsText={c.bulkTopicsText}
            onChangeBulkTopicsText={c.setBulkTopicsText}
            inventCount={c.inventCount}
            onChangeInventCount={c.setInventCount}
            isAddingTopics={c.isAddingTopics}
            isInventingTopics={c.isInventingTopics}
            isQuotaBlocked={c.isQuotaBlocked}
            retryCountdownSeconds={c.retryCountdownSeconds}
            confirmDeleteTopicId={c.confirmDeleteTopicId}
            onRequestDeleteConfirm={c.setConfirmDeleteTopicId}
            onAddTopics={(e) => void c.handleAddTopics(e)}
            onInventTopics={(fmt, count) => void c.handleInventTopics(fmt, count)}
            onUpdateTopic={c.handleUpdateTopic}
            onReorderTopic={c.handleReorderTopic}
            onRestoreTopic={c.handleRestoreTopic}
            onDeleteTopic={c.handleDeleteTopic}
            recommendedPillar={c.recommendedPillar}
            onUseRecommendedPillar={c.setNewTopicPillar}
          />
        </div>
      )}

      {c.subTab === 'schedule' && (
        <div
          id={AUTO_QUEUE_PANEL_IDS.schedule}
          role="tabpanel"
          aria-labelledby={AUTO_QUEUE_TAB_IDS.schedule}
        >
          {renderUnsavedBar()}
          <ScheduleEditorTab
            accounts={c.accounts}
            accountById={c.accountById}
            scheduleByAccountId={c.scheduleByAccountId}
            selectedAccountId={c.selectedAccountId}
            onSelectAccount={c.requestSelectAccount}
            activeSchedule={c.activeSchedule}
            compatibleBrandKits={c.compatibleBrandKits}
            enabled={c.enabled}
            onQuickToggleEnabled={(next) => void c.handleQuickToggleEnabled(next)}
            brandKitId={c.brandKitId}
            onChangeBrandKitId={c.setBrandKitId}
            timezone={c.timezone}
            onChangeTimezone={c.setTimezone}
            slotTimesText={c.slotTimesText}
            onChangeSlotTimesText={c.setSlotTimesText}
            generateAtTime={c.generateAtTime}
            onChangeGenerateAtTime={c.setGenerateAtTime}
            rotation={c.rotation}
            onAddRotationStep={c.addRotationStep}
            onUpdateRotation={c.updateRotation}
            onMoveRotation={c.moveRotation}
            onRemoveRotation={c.removeRotation}
            schedDirty={c.schedDirty}
            isSavingSchedule={c.isSavingSchedule}
            isTriggering={c.isTriggering}
            onSaveSchedule={(e) => void c.handleSaveSchedule(e)}
            onTriggerTomorrow={() => void c.handleTriggerTomorrow()}
            onOpenAccountsModal={() => c.openAccountsModal()}
            recommendedPillar={c.recommendedPillar}
            onApplyRecommendedPillar={c.handleApplyRecommendedPillarToRotation}
            threadsAccounts={c.threadsAccounts}
            autoCrossPostToThreads={c.autoCrossPostToThreads}
            onChangeAutoCrossPostToThreads={c.setAutoCrossPostToThreads}
            threadsAccountId={c.threadsAccountId}
            onChangeThreadsAccountId={c.setThreadsAccountId}
          />
        </div>
      )}

      <InventTopicsPreviewModal
        isOpen={c.inventModalOpen}
        items={c.inventModalItems}
        deckFormat={c.inventModalContext?.deckFormat}
        pillar={c.inventModalContext?.pillar}
        tone={c.inventModalContext?.tone}
        isLoading={c.isInventingTopics}
        isSaving={c.isSavingInventedTopics}
        isQuotaBlocked={c.isQuotaBlocked}
        retryCountdownSeconds={c.retryCountdownSeconds}
        errorMessage={c.inventModalError}
        onClose={c.handleCloseInventModal}
        onRegenerate={() => void c.handleRegenerateInventedTopics()}
        onSaveSelected={c.handleSaveSelectedInventedTopics}
      />
    </div>
  );
}
