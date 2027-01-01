import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Sparkles } from 'lucide-react';
import {
  useAutoQueueController,
  type UseAutoQueueControllerOptions,
} from '../hooks/useAutoQueueController';
import { formatCountdownSeconds } from '../utils/autoQueueHelpers';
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
      <div className="aq-banner aq-banner--warn" role="alert">
        <div className="aq-banner-body">
          <strong>You have unsaved schedule changes.</strong>
          <span>Discard edits and switch?</span>
        </div>
        <div className="aq-banner-actions">
          <button
            type="button"
            className="aq-btn aq-btn--sm aq-btn--danger"
            onClick={c.discardAndProceed}
          >
            Discard &amp; Switch
          </button>
          <button
            type="button"
            className="aq-btn aq-btn--sm aq-btn--ghost"
            onClick={c.cancelPendingNav}
          >
            Keep Editing
          </button>
        </div>
      </div>
    );
  };

  const renderEmptyInbox = () => {
    if (c.accounts.length === 0) {
      return (
        <div className="aq-empty-box">
          <span className="aq-badge aq-badge--warning">STEP 1 OF 2</span>
          <h3>Connect an Instagram account first</h3>
          <p className="aq-muted aq-empty-desc">
            Daily Auto-Queue runs per account so each handle gets its own daily slot rotation and
            Brand Kit.
          </p>
          <button
            type="button"
            className="aq-btn aq-btn--primary"
            onClick={() => c.openAccountsModal()}
          >
            Manage Accounts
          </button>
        </div>
      );
    }
    if (c.schedules.length === 0) {
      return (
        <div className="aq-empty-box">
          <span className="aq-badge aq-badge--info">STEP 2 OF 2</span>
          <h3>No daily schedule configured yet</h3>
          <p className="aq-muted aq-empty-desc">
            Save your night-before generation time and mixed rotation to start queuing
            tomorrow&apos;s carousels.
          </p>
          <button
            type="button"
            className="aq-btn aq-btn--primary"
            onClick={() => c.requestSubTab('schedule')}
          >
            Configure Schedule
          </button>
        </div>
      );
    }
    if (c.slotFilterAccount !== 'ALL') {
      return (
        <div className="aq-empty-box">
          <span className="aq-badge aq-badge--neutral">0 MATCHES</span>
          <h3>No slots match the active account filter</h3>
          <button
            type="button"
            className="aq-btn aq-btn--sm"
            onClick={() => c.setSlotFilterAccount('ALL')}
          >
            Clear filter
          </button>
        </div>
      );
    }
    return (
      <div className="aq-empty-box">
        <span className="aq-badge aq-badge--success">ALL CAUGHT UP</span>
        <h3>No pending slots in the {c.windowLabel} window</h3>
        <p className="aq-muted aq-empty-desc">
          Next night-before generation runs automatically at{' '}
          <strong>{c.broadcastCornerLabel}</strong> ({c.scheduleZoneLabel}).
        </p>
        <button
          type="button"
          className="aq-btn aq-btn--sm"
          disabled={!c.canTriggerSelectedAccount || c.isTriggering}
          onClick={() => void c.handleTriggerTomorrow()}
        >
          {c.isTriggering ? (
            <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
          ) : (
            <Sparkles size={13} aria-hidden="true" />
          )}
          Generate Tomorrow Now
        </button>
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
        <div role="alert" className="aq-banner aq-banner--err" data-testid="aq-error-banner">
          <div className="aq-banner-body">
            <strong>
              <AlertTriangle size={14} aria-hidden="true" />
              {c.feedbackError}
            </strong>
            {(c.feedbackErrorCode || c.feedbackQuotaMeta.length > 0 || c.quotaBannerActive) && (
              <div className="aq-banner-meta">
                {c.feedbackErrorCode && (
                  <span className="aq-badge aq-badge--danger">{c.feedbackErrorCode}</span>
                )}
                {c.feedbackQuotaMeta.map((meta) => (
                  <span key={meta} className="aq-badge aq-badge--neutral">
                    {meta}
                  </span>
                ))}
                {c.quotaBannerActive && (
                  <span
                    className={`aq-badge ${c.isQuotaBlocked ? 'aq-badge--warning' : 'aq-badge--success'}`}
                  >
                    {c.isQuotaBlocked
                      ? `RETRY IN: ${formatCountdownSeconds(c.retryCountdownSeconds)}`
                      : 'READY TO RETRY'}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="aq-banner-actions">
            {c.feedbackError.includes('Publish Queue') && c.selectedSlot?.jobId && (
              <Link
                to={`/queue?jobId=${encodeURIComponent(c.selectedSlot.jobId)}`}
                className="aq-btn aq-btn--sm"
                data-testid="aq-error-open-queue"
              >
                <ExternalLink size={12} aria-hidden="true" />
                Open in Queue
              </Link>
            )}
            <button type="button" className="aq-btn aq-btn--sm aq-btn--ghost" onClick={c.dismissError}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      {c.feedbackNotice && !c.feedbackError && (
        <div role="status" aria-live="polite" className="aq-banner aq-banner--ok">
          <div className="aq-banner-body">
            <span>
              <CheckCircle2 size={14} aria-hidden="true" />
              {c.feedbackNotice}
            </span>
          </div>
          <button
            type="button"
            className="aq-btn aq-btn--sm aq-btn--ghost"
            onClick={c.dismissNotice}
          >
            Dismiss
          </button>
        </div>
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
                <span className="aq-sr-only">Loading Auto-Queue slots…</span>
                <div
                  className="aq-bcast-grid"
                  style={{
                    gridTemplateColumns: `136px repeat(${Math.max(2, c.visibleAccounts.length || 2)}, minmax(260px, 1fr))`,
                  }}
                  aria-hidden="true"
                >
                  <div className="aq-bcast-corner">
                    <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--meta" />
                  </div>
                  {Array.from({ length: Math.max(2, c.visibleAccounts.length || 2) }).map(
                    (_, colIdx) => (
                      <div key={`skel-head-${colIdx}`} className="aq-bcast-col-head">
                        <div className="aq-skeleton-stack">
                          <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--title" />
                          <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--meta" />
                        </div>
                      </div>
                    ),
                  )}
                  {Array.from({ length: 2 }).flatMap((_, rowIdx) => [
                    <div key={`skel-time-${rowIdx}`} className="aq-bcast-time-cell">
                      <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--title" />
                      <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--meta" />
                    </div>,
                    ...Array.from({ length: Math.max(2, c.visibleAccounts.length || 2) }).map(
                      (__, colIdx) => (
                        <div
                          key={`skel-cell-${rowIdx}-${colIdx}`}
                          className="aq-skeleton-card aq-skeleton-card--grid"
                        >
                          <div className="aq-skeleton-pair">
                            <div className="aq-skeleton aq-skeleton-badge" />
                            <div className="aq-skeleton aq-skeleton-badge" />
                          </div>
                          <div className="aq-skeleton-thumbs">
                            {[0, 1, 2, 3].map((thumbIdx) => (
                              <div key={thumbIdx} className="aq-skeleton aq-skeleton-thumb" />
                            ))}
                          </div>
                          <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--title" />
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
                <span className="aq-sr-only">Loading Auto-Queue slots…</span>
                <div aria-hidden="true">
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={`skel-desk-${idx}`} className="aq-skeleton-card aq-skeleton-card--desk">
                      <div className="aq-skeleton-pair">
                        <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--short" />
                        <div className="aq-skeleton aq-skeleton-badge" />
                      </div>
                      <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--title" />
                      <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--meta" />
                    </div>
                  ))}
                </div>
                <div
                  className="aq-skeleton-card aq-skeleton-card--pane aq-review-pane--desktop"
                  aria-hidden="true"
                >
                  <div className="aq-skeleton-pair">
                    <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--short" />
                    <div className="aq-skeleton aq-skeleton-badge" />
                  </div>
                  <div className="aq-review-body">
                    <div className="aq-skeleton aq-skeleton-frame" />
                    <div className="aq-skeleton-stack">
                      <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--title" />
                      <div className="aq-skeleton aq-skeleton-line" />
                      <div className="aq-skeleton aq-skeleton-line" />
                      <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--meta" />
                    </div>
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
