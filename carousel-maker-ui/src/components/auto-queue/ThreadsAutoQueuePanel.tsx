import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  NativeSelect,
  NumberInput,
  SegmentedControl,
  Skeleton,
  Stack,
  TextInput,
  Textarea,
} from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SkipForward,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { approveCarouselJob } from '../../services/instaApi';
import {
  THREADS_ACCOUNTS_QUERY_KEY,
  THREADS_AQ_SCHEDULES_QUERY_KEY,
  THREADS_AQ_SLOTS_QUERY_KEY,
  THREADS_AQ_TOPICS_QUERY_KEY,
  THREADS_POST_STYLES,
  createThreadsTopics,
  deleteThreadsTopic,
  fetchThreadsAccounts,
  fetchThreadsSchedules,
  fetchThreadsSlots,
  fetchThreadsTopics,
  formatThreadsStatusTone,
  inventAndGenerateThreadsSlot,
  inventThreadsTopics,
  regenerateThreadsSlot,
  skipThreadsSlot,
  toggleThreadsSchedule,
  triggerThreadsSchedule,
  upsertThreadsSchedule,
  type InventedThreadsTopicItem,
  type ThreadsAutoQueueSlot,
  type ThreadsPostStyle,
} from '../../services/threadsApi';
import { formatAccountHandle } from '../../utils/instagramAccountHelpers';
import { useInstagramAccounts } from '../../context/InstagramAccountsContext';
import { formatLocalDateTime } from '../../utils/dateTime';
import ThreadsTextSlotComposer from './ThreadsTextSlotComposer';

const SLOT_STATE_COLOR: Record<string, string> = {
  READY: 'teal',
  GENERATING: 'cyan',
  QUEUED: 'cyan',
  ERROR: 'red',
  SKIPPED: 'gray',
};

export default function ThreadsAutoQueuePanel() {
  const queryClient = useQueryClient();
  const { openAccountsModal } = useInstagramAccounts();

  const [tab, setTab] = useState<'inbox' | 'backlog' | 'schedule'>('inbox');
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Schedule form state
  const [schedAccountId, setSchedAccountId] = useState<string>('');
  const [schedEnabled, setSchedEnabled] = useState(true);
  const [schedTimezone, setSchedTimezone] = useState('Asia/Kolkata');
  const [schedSlotTimes, setSchedSlotTimes] = useState('09:00, 14:00, 19:00');
  const [schedGenerateAt, setSchedGenerateAt] = useState('20:00');
  const [schedRotation, setSchedRotation] = useState<string>(THREADS_POST_STYLES.join(', '));

  // Backlog form state
  const [bulkTopics, setBulkTopics] = useState('');
  const [topicStyle, setTopicStyle] = useState<ThreadsPostStyle>('TIP');
  const [topicPillar, setTopicPillar] = useState('Go Bites');
  const [topicTone, setTopicTone] = useState('punchy');
  const [inventCount, setInventCount] = useState<number>(3);
  const [inventModalItems, setInventModalItems] = useState<InventedThreadsTopicItem[]>([]);
  const [inventModalOpen, setInventModalOpen] = useState(false);
  const [composerDirty, setComposerDirty] = useState(false);

  const accountsQuery = useQuery({
    queryKey: THREADS_ACCOUNTS_QUERY_KEY,
    queryFn: () => fetchThreadsAccounts(),
  });
  const schedulesQuery = useQuery({
    queryKey: THREADS_AQ_SCHEDULES_QUERY_KEY,
    queryFn: () => fetchThreadsSchedules(),
  });
  const slotsQuery = useQuery({
    queryKey: THREADS_AQ_SLOTS_QUERY_KEY,
    queryFn: () => fetchThreadsSlots(),
    refetchInterval: 15_000,
  });
  const topicsQuery = useQuery({
    queryKey: THREADS_AQ_TOPICS_QUERY_KEY,
    queryFn: () => fetchThreadsTopics(),
  });

  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const schedules = useMemo(() => schedulesQuery.data ?? [], [schedulesQuery.data]);
  const slots = useMemo(() => slotsQuery.data ?? [], [slotsQuery.data]);
  const topics = useMemo(() => topicsQuery.data ?? [], [topicsQuery.data]);

  const activeAccountId = schedAccountId || accounts[0]?.id || '';
  const currentSchedule = useMemo(
    () => schedules.find((s) => s.threadsAccountId === activeAccountId) ?? null,
    [schedules, activeAccountId],
  );

  // Sync fetched schedule into form fields whenever activeAccountId or server schedule changes
  useEffect(() => {
    if (!currentSchedule) return;
    setSchedEnabled(currentSchedule.enabled);
    setSchedTimezone(currentSchedule.timezone);
    setSchedSlotTimes(currentSchedule.slotTimes.join(', '));
    setSchedGenerateAt(currentSchedule.generateAtTime);
    setSchedRotation(currentSchedule.styleRotation.join(', '));
  }, [currentSchedule]);

  const selectedSlot: ThreadsAutoQueueSlot | null = useMemo(() => {
    if (!slots.length) return null;
    if (selectedSlotId) {
      const match = slots.find((s) => s.id === selectedSlotId);
      if (match) return match;
    }
    return slots[0];
  }, [slots, selectedSlotId]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: THREADS_AQ_SCHEDULES_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: THREADS_AQ_SLOTS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: THREADS_AQ_TOPICS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ['carousel-jobs'] });
  };

  const triggerMutation = useMutation({
    mutationFn: (accountId: string) => triggerThreadsSchedule(accountId),
    onSuccess: (created) => {
      setError(null);
      setNotice(`Triggered ${created.length} Threads slot(s).`);
      invalidateAll();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to trigger schedule.'),
  });

  const saveScheduleMutation = useMutation({
    mutationFn: () => {
      if (!activeAccountId) throw new Error('Select a Threads account first.');
      const slotTimes = schedSlotTimes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const styleRotation = schedRotation
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean) as ThreadsPostStyle[];
      return upsertThreadsSchedule(activeAccountId, {
        enabled: schedEnabled,
        timezone: schedTimezone.trim() || 'Asia/Kolkata',
        slotTimes,
        generateAtTime: schedGenerateAt.trim() || '20:00',
        styleRotation,
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice('Threads Auto-Queue schedule saved.');
      invalidateAll();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to save schedule.'),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ accountId, enabled }: { accountId: string; enabled: boolean }) =>
      toggleThreadsSchedule(accountId, enabled),
    onSuccess: () => invalidateAll(),
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to toggle schedule.'),
  });

  const slotActionMutation = useMutation({
    mutationFn: async (action: { kind: 'approve' | 'skip' | 'regen' | 'invent'; slot: ThreadsAutoQueueSlot }) => {
      if (action.kind === 'approve' && action.slot.jobId) {
        return approveCarouselJob(action.slot.jobId, null);
      }
      if (action.kind === 'skip') return skipThreadsSlot(action.slot.id);
      if (action.kind === 'regen') return regenerateThreadsSlot(action.slot.id);
      return inventAndGenerateThreadsSlot(action.slot.id);
    },
    onSuccess: (_, vars) => {
      setError(null);
      setNotice(
        vars.kind === 'approve'
          ? 'Approved — queued for Threads publishing.'
          : vars.kind === 'skip'
            ? 'Threads slot skipped.'
            : vars.kind === 'regen'
              ? 'Re-queued Threads slot generation.'
              : 'Invented topic and queued Threads post generation.',
      );
      invalidateAll();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Slot action failed.'),
  });

  const addTopicsMutation = useMutation({
    mutationFn: () => {
      const lines = bulkTopics
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) throw new Error('Enter at least one topic line.');
      return createThreadsTopics({
        threadsAccountId: activeAccountId || null,
        topics: lines.map((topic) => ({
          topic,
          pillar: topicPillar.trim() || undefined,
          tone: topicTone.trim() || undefined,
          postStyle: topicStyle,
          source: 'MANUAL',
        })),
      });
    },
    onSuccess: (created) => {
      setBulkTopics('');
      setError(null);
      setNotice(`Added ${created.length} Threads topic(s) to backlog.`);
      invalidateAll();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to add topics.'),
  });

  const inventTopicsMutation = useMutation({
    mutationFn: () =>
      inventThreadsTopics({
        postStyle: topicStyle,
        pillar: topicPillar.trim() || 'Go Bites',
        tone: topicTone.trim() || 'punchy',
        count: inventCount,
        persist: false,
        threadsAccountId: activeAccountId || null,
      }),
    onSuccess: (items) => {
      setError(null);
      setInventModalItems(items);
      setInventModalOpen(true);
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to invent topics.'),
  });

  const saveInventedTopicsMutation = useMutation({
    mutationFn: () =>
      createThreadsTopics({
        threadsAccountId: activeAccountId || null,
        topics: inventModalItems.map((item) => ({
          topic: item.topic,
          pillar: item.pillar || topicPillar.trim() || undefined,
          tone: item.tone || topicTone.trim() || undefined,
          postStyle: topicStyle,
          source: 'GEMINI_INVENTED',
        })),
      }),
    onSuccess: (saved) => {
      setError(null);
      setInventModalOpen(false);
      setInventModalItems([]);
      setNotice(`Saved ${saved.length} previewed topic(s) to backlog.`);
      invalidateAll();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to save invented topics.'),
  });

  const deleteTopicMutation = useMutation({
    mutationFn: (topicId: string) => deleteThreadsTopic(topicId),
    onSuccess: () => invalidateAll(),
    onError: (err) => setError(err instanceof Error ? err.message : 'Failed to delete topic.'),
  });

  const loadScheduleIntoForm = (accountId: string) => {
    setSchedAccountId(accountId);
    const existing = schedules.find((s) => s.threadsAccountId === accountId);
    if (existing) {
      setSchedEnabled(existing.enabled);
      setSchedTimezone(existing.timezone);
      setSchedSlotTimes(existing.slotTimes.join(', '));
      setSchedGenerateAt(existing.generateAtTime);
      setSchedRotation(existing.styleRotation.join(', '));
    }
  };

  const handleSaveSchedule = (e: FormEvent) => {
    e.preventDefault();
    saveScheduleMutation.mutate();
  };

  const handleAddTopics = (e: FormEvent) => {
    e.preventDefault();
    addTopicsMutation.mutate();
  };

  return (
    <div className="aq-workspace" data-testid="threads-auto-queue-panel">
      {error && (
        <Alert
          color="red"
          variant="light"
          withCloseButton
          onClose={() => setError(null)}
          icon={<AlertTriangle size={14} aria-hidden="true" />}
          role="alert"
        >
          {error}
        </Alert>
      )}
      {notice && !error && (
        <Alert
          color="teal"
          variant="light"
          withCloseButton
          onClose={() => setNotice(null)}
          icon={<CheckCircle2 size={14} aria-hidden="true" />}
          role="status"
        >
          {notice}
        </Alert>
      )}

      <Group justify="space-between" align="center" wrap="wrap" mb="sm">
        <SegmentedControl
          size="xs"
          value={tab}
          onChange={(v) => setTab(v as 'inbox' | 'backlog' | 'schedule')}
          data={[
            { label: `Review Desk (${slots.length})`, value: 'inbox' },
            { label: `Topic Backlog (${topics.filter((t) => t.status === 'PENDING').length})`, value: 'backlog' },
            { label: `Schedule (${schedules.length})`, value: 'schedule' },
          ]}
          aria-label="Threads Auto-Queue view"
          data-testid="threads-aq-tabs"
        />

        <Group gap="xs">
          <Button
            size="xs"
            variant="default"
            onClick={() => void slotsQuery.refetch()}
            leftSection={<RefreshCw size={12} aria-hidden="true" />}
          >
            Refresh
          </Button>
          <Button
            size="xs"
            variant="filled"
            disabled={!activeAccountId || schedules.length === 0 || triggerMutation.isPending}
            loading={triggerMutation.isPending}
            onClick={() => activeAccountId && triggerMutation.mutate(activeAccountId)}
            leftSection={<Sparkles size={12} aria-hidden="true" />}
          >
            Generate Tomorrow
          </Button>
        </Group>
      </Group>

      {accountsQuery.isLoading ? (
        <Skeleton height={120} radius="sm" />
      ) : accounts.length === 0 ? (
        <div className="aq-empty-box">
          <Badge size="xs" variant="light" color="yellow">STEP 1 OF 2</Badge>
          <h3>Connect a Threads account first</h3>
          <p className="aq-muted aq-empty-desc">
            Open Accounts and switch to the Threads tab to store your encrypted token.
          </p>
          <Button size="sm" onClick={() => openAccountsModal()}>
            Manage Accounts
          </Button>
        </div>
      ) : tab === 'inbox' ? (
        slots.length === 0 ? (
          <div className="aq-empty-box">
            <Badge size="xs" variant="light" color="cyan">READY</Badge>
            <h3>No Threads text slots yet</h3>
            <p className="aq-muted aq-empty-desc">
              Configure a Threads schedule or click Generate Tomorrow to draft standalone posts.
            </p>
            <Button size="xs" variant="default" onClick={() => setTab('schedule')}>
              Configure Schedule
            </Button>
          </div>
        ) : (
          <div className="aq-desk-grid">
            <Stack gap="xs">
              {slots.map((slot) => {
                const isSelected = selectedSlot?.id === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSelectedSlotId(slot.id)}
                    className={`aq-slot-card${isSelected ? ' is-selected' : ''}`}
                    style={{ textAlign: 'left', width: '100%' }}
                    data-testid={`threads-slot-card-${slot.id}`}
                  >
                    <Group justify="space-between" mb={4}>
                      <span className="aq-mono">{slot.slotLabel}</span>
                      <Badge size="xs" variant="light" color={SLOT_STATE_COLOR[slot.slotState] ?? 'gray'}>
                        {slot.slotState}
                      </Badge>
                    </Group>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {slot.job?.topic || `${slot.postStyle || 'TEXT'} slot`}
                    </div>
                    <div className="aq-muted" style={{ fontSize: 11, marginTop: 2 }}>
                      {slot.accountHandle || slot.threadsAccountId.slice(0, 8)} · {slot.postStyle}
                    </div>
                  </button>
                );
              })}
            </Stack>

            {selectedSlot && (
              <div className="aq-review-pane" data-testid="threads-slot-review-pane">
                <div className="aq-review-head">
                  <div>
                    <div className="aq-review-head-row">
                      <span className="aq-mono aq-review-time">
                        {formatLocalDateTime(selectedSlot.scheduledAt, { includeTimeZone: true })}
                      </span>
                      <Badge
                        size="xs"
                        variant="light"
                        color={SLOT_STATE_COLOR[selectedSlot.slotState] ?? 'gray'}
                      >
                        {selectedSlot.slotState}
                      </Badge>
                      {selectedSlot.job?.threadsStatus && (
                        <Badge
                          size="xs"
                          variant="light"
                          color={formatThreadsStatusTone(selectedSlot.job.threadsStatus)}
                        >
                          Threads: {selectedSlot.job.threadsStatus}
                        </Badge>
                      )}
                    </div>
                    <div className="aq-muted aq-review-meta">
                      {selectedSlot.accountHandle || selectedSlot.threadsAccountId.slice(0, 8)}
                      {selectedSlot.postStyle && ` · ${selectedSlot.postStyle}`}
                      {selectedSlot.sourceKind && ` · ${selectedSlot.sourceKind}`}
                    </div>
                  </div>
                </div>

                {selectedSlot.slotState === 'ERROR' && (
                  <Alert color="red" variant="light" mb="sm" title={selectedSlot.errorCode || 'ERROR'}>
                    {selectedSlot.errorMessage || 'Generation failed for this slot.'}
                  </Alert>
                )}

                {selectedSlot.job ? (
                  <ThreadsTextSlotComposer
                    jobId={selectedSlot.job.jobId}
                    initialText={selectedSlot.job.threadsText ?? ''}
                    readOnly={
                      selectedSlot.job.threadsStatus === 'PUBLISHING' ||
                      selectedSlot.job.threadsStatus === 'PUBLISHED'
                    }
                    onSaved={() => invalidateAll()}
                    onDirtyChange={setComposerDirty}
                  />
                ) : (
                  <p className="aq-muted">No draft generated for this slot yet.</p>
                )}

                {(() => {
                  const lockedJob =
                    selectedSlot.job?.status === 'APPROVED' ||
                    selectedSlot.job?.status === 'PUBLISHING' ||
                    selectedSlot.job?.status === 'PUBLISHED' ||
                    selectedSlot.job?.threadsStatus === 'PENDING' ||
                    selectedSlot.job?.threadsStatus === 'PUBLISHING' ||
                    selectedSlot.job?.threadsStatus === 'PUBLISHED';
                  return (
                    <Group justify="space-between" mt="md" wrap="wrap">
                      <Group gap="xs">
                        {selectedSlot.job && (
                          <Link
                            to={`/queue?jobId=${encodeURIComponent(selectedSlot.job.jobId)}`}
                            className="aq-btn aq-btn--ghost aq-btn--sm"
                          >
                            <ExternalLink size={12} aria-hidden="true" />
                            Open in Queue
                          </Link>
                        )}
                        <Button
                          size="xs"
                          variant="default"
                          disabled={slotActionMutation.isPending || lockedJob}
                          onClick={() => slotActionMutation.mutate({ kind: 'invent', slot: selectedSlot })}
                          leftSection={<Wand2 size={12} aria-hidden="true" />}
                        >
                          Invent &amp; Generate
                        </Button>
                        <Button
                          size="xs"
                          variant="default"
                          disabled={slotActionMutation.isPending || lockedJob}
                          onClick={() => slotActionMutation.mutate({ kind: 'regen', slot: selectedSlot })}
                          leftSection={<RotateCcw size={12} aria-hidden="true" />}
                        >
                          Regenerate
                        </Button>
                        <Button
                          size="xs"
                          variant="subtle"
                          color="red"
                          disabled={
                            slotActionMutation.isPending ||
                            selectedSlot.slotState === 'SKIPPED' ||
                            lockedJob
                          }
                          onClick={() => slotActionMutation.mutate({ kind: 'skip', slot: selectedSlot })}
                          leftSection={<SkipForward size={12} aria-hidden="true" />}
                        >
                          Skip
                        </Button>
                      </Group>

                      {selectedSlot.job?.status === 'COMPLETED' && (
                        <Button
                          size="sm"
                          disabled={slotActionMutation.isPending || composerDirty}
                          title={
                            composerDirty
                              ? 'Save your draft edits before approving for Threads.'
                              : undefined
                          }
                          onClick={() => slotActionMutation.mutate({ kind: 'approve', slot: selectedSlot })}
                          leftSection={
                            slotActionMutation.isPending ? (
                              <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 size={13} aria-hidden="true" />
                            )
                          }
                        >
                          {composerDirty ? 'Save Draft to Approve' : 'Approve for Threads'}
                        </Button>
                      )}
                    </Group>
                  );
                })()}
              </div>
            )}
          </div>
        )
      ) : tab === 'backlog' ? (
        <Stack gap="md">
          <form className="ig-subform" onSubmit={handleAddTopics}>
            <span className="ig-subform-title">Add Threads Topic Backlog</span>
            <Group grow wrap="wrap">
              <NativeSelect
                label="Post Style"
                size="xs"
                value={topicStyle}
                onChange={(e) => setTopicStyle(e.currentTarget.value as ThreadsPostStyle)}
                data={THREADS_POST_STYLES.map((s) => ({ value: s, label: s }))}
              />
              <TextInput
                label="Pillar"
                size="xs"
                value={topicPillar}
                onChange={(e) => setTopicPillar(e.currentTarget.value)}
              />
              <TextInput
                label="Tone"
                size="xs"
                value={topicTone}
                onChange={(e) => setTopicTone(e.currentTarget.value)}
              />
              <NumberInput
                label="AI Count"
                size="xs"
                min={1}
                max={10}
                value={inventCount}
                onChange={(val) => setInventCount(typeof val === 'number' ? val : 3)}
              />
            </Group>
            <Textarea
              label="Topics (one per line)"
              size="xs"
              rows={3}
              value={bulkTopics}
              onChange={(e) => setBulkTopics(e.currentTarget.value)}
              placeholder="Stop ignoring ctx.Err() in Go handlers&#10;spf13/cobra"
            />
            <Group justify="space-between" wrap="wrap">
              <Button
                size="xs"
                variant="default"
                loading={inventTopicsMutation.isPending}
                onClick={() => inventTopicsMutation.mutate()}
                leftSection={<Wand2 size={12} aria-hidden="true" />}
              >
                Invent Topics (Gemini)
              </Button>
              <Button
                type="submit"
                size="xs"
                loading={addTopicsMutation.isPending}
                leftSection={<Plus size={12} aria-hidden="true" />}
              >
                Add to Backlog
              </Button>
            </Group>
          </form>

          <Stack gap="xs">
            {topics.map((topic) => (
              <Group
                key={topic.id}
                justify="space-between"
                className="ig-account-card"
                wrap="nowrap"
              >
                <div>
                  <Group gap={6} mb={2}>
                    <Badge size="xs" variant="light" color="cyan">{topic.postStyle}</Badge>
                    <Badge
                      size="xs"
                      variant="light"
                      color={topic.status === 'PENDING' ? 'teal' : 'gray'}
                    >
                      {topic.status}
                    </Badge>
                  </Group>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{topic.topic}</div>
                </div>
                <Button
                  size="xs"
                  variant="subtle"
                  color="red"
                  onClick={() => deleteTopicMutation.mutate(topic.id)}
                  leftSection={<Trash2 size={12} aria-hidden="true" />}
                >
                  Delete
                </Button>
              </Group>
            ))}
          </Stack>
        </Stack>
      ) : (
        <form className="ig-subform" onSubmit={handleSaveSchedule}>
          <span className="ig-subform-title">Threads Daily Schedule</span>
          <Group grow wrap="wrap">
            <NativeSelect
              label="Threads Account"
              size="xs"
              value={activeAccountId}
              onChange={(e) => loadScheduleIntoForm(e.currentTarget.value)}
              data={accounts.map((acc) => ({
                value: acc.id,
                label: formatAccountHandle(acc.handle, acc.id),
              }))}
            />
            <TextInput
              label="Timezone (IANA)"
              size="xs"
              value={schedTimezone}
              onChange={(e) => setSchedTimezone(e.currentTarget.value)}
            />
            <TextInput
              label="Generate At (HH:mm)"
              size="xs"
              value={schedGenerateAt}
              onChange={(e) => setSchedGenerateAt(e.currentTarget.value)}
            />
          </Group>
          <TextInput
            label="Daily Slot Times (comma-separated HH:mm, max 6)"
            size="xs"
            value={schedSlotTimes}
            onChange={(e) => setSchedSlotTimes(e.currentTarget.value)}
          />
          <TextInput
            label="Style Rotation (comma-separated)"
            size="xs"
            value={schedRotation}
            onChange={(e) => setSchedRotation(e.currentTarget.value)}
            description={THREADS_POST_STYLES.join(', ')}
          />
          <Group justify="space-between" wrap="wrap">
            <Checkbox
              size="xs"
              label="Enable night-before generation"
              checked={schedEnabled}
              onChange={(e) => setSchedEnabled(e.currentTarget.checked)}
            />
            <Group gap="xs">
              {currentSchedule && (
                <Button
                  size="xs"
                  variant="default"
                  loading={toggleMutation.isPending}
                  onClick={() =>
                    toggleMutation.mutate({
                      accountId: activeAccountId,
                      enabled: !currentSchedule.enabled,
                    })
                  }
                >
                  {currentSchedule.enabled ? 'Pause Schedule' : 'Resume Schedule'}
                </Button>
              )}
              <Button
                type="submit"
                size="xs"
                loading={saveScheduleMutation.isPending}
                leftSection={<Save size={12} aria-hidden="true" />}
              >
                Save Schedule
              </Button>
            </Group>
          </Group>
        </form>
      )}

      <Modal
        opened={inventModalOpen}
        onClose={() => setInventModalOpen(false)}
        title="Invented Threads Topics"
        centered
        size="md"
        zIndex={1200}
      >
        <Stack gap="xs">
          {inventModalItems.map((item, idx) => (
            <div key={`${item.topic}-${idx}`} className="ig-account-card">
              <Badge size="xs" variant="light" color="cyan" mb={4}>{topicStyle}</Badge>
              <div style={{ fontSize: 13 }}>{item.topic}</div>
            </div>
          ))}
          <Group justify="flex-end" mt="sm">
            <Button size="xs" variant="default" onClick={() => setInventModalOpen(false)}>
              Close
            </Button>
            <Button
              size="xs"
              loading={saveInventedTopicsMutation.isPending}
              disabled={inventModalItems.length === 0}
              onClick={() => saveInventedTopicsMutation.mutate()}
            >
              Save All to Backlog
            </Button>
          </Group>
        </Stack>
      </Modal>
    </div>
  );
}
