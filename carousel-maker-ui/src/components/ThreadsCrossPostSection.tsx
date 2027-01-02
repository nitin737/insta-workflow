import { useEffect, useId, useState } from 'react';
import { Alert, Badge, Button, Checkbox, Group, NativeSelect, Textarea } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Loader2, RotateCcw, Send } from 'lucide-react';
import {
  THREADS_ACCOUNTS_QUERY_KEY,
  fetchThreadsAccounts,
  formatThreadsStatusTone,
  publishJobToThreads,
  retryJobThreads,
} from '../services/threadsApi';
import { lintThreadsText } from '../utils/publishLinter';
import { formatAccountHandle } from '../utils/instagramAccountHelpers';
import type { CarouselJob } from '../utils/queueHelpers';

export interface ThreadsCrossPostSectionProps {
  job: CarouselJob;
}

export default function ThreadsCrossPostSection({ job }: ThreadsCrossPostSectionProps) {
  const queryClient = useQueryClient();
  const toggleId = useId();
  const textId = useId();
  const accountIdSelect = useId();

  const isStory = (job.mediaFormat || '').toUpperCase() === 'STORY';
  const isStandaloneText = (job.mediaFormat || '').toUpperCase() === 'THREADS_TEXT';

  const [enabled, setEnabled] = useState<boolean>(Boolean(job.publishToThreads || isStandaloneText));
  const [textDraft, setTextDraft] = useState<string>(job.threadsText ?? '');
  const [selectedAccountId, setSelectedAccountId] = useState<string>(job.threadsAccountId ?? '');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setEnabled(Boolean(job.publishToThreads || isStandaloneText));
    setTextDraft(job.threadsText ?? '');
    setSelectedAccountId(job.threadsAccountId ?? '');
    setFeedback(null);
  }, [job.jobId, job.publishToThreads, job.threadsText, job.threadsAccountId, isStandaloneText]);

  const accountsQuery = useQuery({
    queryKey: THREADS_ACCOUNTS_QUERY_KEY,
    queryFn: () => fetchThreadsAccounts(),
    staleTime: 60_000,
    retry: false,
  });
  const accounts = accountsQuery.data ?? [];

  const lint = lintThreadsText(textDraft, { requireNonBlank: isStandaloneText });
  const threadsStatus = job.threadsStatus ?? null;
  const isPublishing = threadsStatus === 'PUBLISHING';
  const isPublished = threadsStatus === 'PUBLISHED';
  const isFailed = threadsStatus === 'PUBLISH_FAILED';

  const invalidateJobs = () =>
    queryClient.invalidateQueries({ queryKey: ['carousel-jobs'] });

  const publishMutation = useMutation({
    mutationFn: () =>
      publishJobToThreads(job.jobId, {
        threadsAccountId: selectedAccountId || null,
        text: textDraft.trim() || null,
      }),
    onSuccess: async (res) => {
      setFeedback({
        kind: res.threadsStatus === 'PUBLISH_FAILED' ? 'err' : 'ok',
        text:
          res.threadsStatus === 'PUBLISH_FAILED'
            ? `Threads publish failed: ${res.threadsErrorMessage || 'See logs.'}`
            : res.threadsDryRun
              ? 'Threads dry-run validated payload (threads_publish skipped).'
              : `Threads status: ${res.threadsStatus ?? 'PENDING'}${res.threadsMediaId ? ` (${res.threadsMediaId})` : ''}.`,
      });
      await invalidateJobs();
    },
    onError: (err) => {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to queue Threads publish.',
      });
    },
  });

  const retryMutation = useMutation({
    mutationFn: () => retryJobThreads(job.jobId, false),
    onSuccess: async () => {
      setFeedback({ kind: 'ok', text: 'Threads publish reset to PENDING for retry.' });
      await invalidateJobs();
    },
    onError: (err) => {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to retry Threads publish.',
      });
    },
  });

  const busy = publishMutation.isPending || retryMutation.isPending;

  return (
    <section
      className="drawer-section"
      aria-label="Threads cross-posting"
      data-testid="drawer-threads-section"
    >
      <div className="drawer-section-head">
        <span className="drawer-section-label">Threads</span>
        {threadsStatus ? (
          <Badge
            size="xs"
            variant="light"
            color={formatThreadsStatusTone(threadsStatus)}
            data-testid="drawer-threads-status-badge"
          >
            Threads: {threadsStatus.replace('_', ' ')}
          </Badge>
        ) : (
          <Badge size="xs" variant="light" color="gray" data-testid="drawer-threads-status-badge">
            Not queued
          </Badge>
        )}
      </div>

      {isStory ? (
        <Alert
          color="yellow"
          variant="light"
          icon={<AlertTriangle size={14} aria-hidden="true" />}
          data-testid="drawer-threads-story-disabled"
        >
          <Checkbox
            id={toggleId}
            size="xs"
            label="Also publish to Threads"
            checked={false}
            disabled
            onChange={() => undefined}
          />
          <div style={{ marginTop: 4, fontSize: 12 }}>
            STORY (9:16 ephemeral) format is not supported on Meta Threads.
          </div>
        </Alert>
      ) : (
        <>
          {!isStandaloneText && (
            <Checkbox
              id={toggleId}
              size="xs"
              label="Also publish to Threads"
              checked={enabled}
              disabled={busy || isPublished || isPublishing}
              onChange={(e) => setEnabled(e.currentTarget.checked)}
              data-testid="toggle-drawer-threads"
            />
          )}

          {(enabled || isStandaloneText || Boolean(threadsStatus)) && (
            <>
              <NativeSelect
                id={accountIdSelect}
                label="Threads Account"
                size="xs"
                value={selectedAccountId}
                disabled={busy || isPublished || isPublishing}
                onChange={(e) => setSelectedAccountId(e.currentTarget.value)}
                data={[
                  { value: '', label: 'Use Brand Kit / global default' },
                  ...(selectedAccountId && !accounts.some((a) => a.id === selectedAccountId)
                    ? [
                        {
                          value: selectedAccountId,
                          label: `Linked Threads (${selectedAccountId.slice(0, 8)}) · offline/unavailable`,
                        },
                      ]
                    : []),
                  ...accounts.map((acc) => ({
                    value: acc.id,
                    label: `${formatAccountHandle(acc.handle, acc.id)}${acc.status !== 'ACTIVE' ? ` (${acc.status.replace('_', ' ')})` : ''}`,
                  })),
                ]}
              />

              <Textarea
                id={textId}
                label={
                  <Group justify="space-between" gap={8} style={{ width: '100%' }}>
                    <span>Threads Text {isStandaloneText ? '(required)' : '(optional override)'}</span>
                    <span
                      style={{
                        color: lint.isValid ? 'var(--mantine-color-dimmed)' : 'var(--mantine-color-red-5)',
                        fontFamily: 'var(--font-mono, monospace)',
                        fontSize: 11,
                      }}
                      data-testid="drawer-threads-char-count"
                    >
                      {lint.charCount} / {lint.maxChars} · {lint.uniqueUrlCount}/{lint.maxUrls} URLs
                    </span>
                  </Group>
                }
                size="xs"
                rows={4}
                value={textDraft}
                disabled={busy || isPublished || isPublishing}
                onChange={(e) => {
                  setTextDraft(e.currentTarget.value);
                  setFeedback(null);
                }}
                placeholder={
                  isStandaloneText
                    ? 'Write your standalone Threads post (max 500 chars)…'
                    : 'Leave blank to derive a clean <= 500-char summary from Instagram caption…'
                }
                data-testid="drawer-threads-text-input"
              />

              {!lint.isValid && (
                <Alert
                  color="red"
                  variant="light"
                  icon={<AlertTriangle size={14} aria-hidden="true" />}
                  role="alert"
                  data-testid="drawer-threads-lint-error"
                >
                  {lint.issues.map((i) => i.message).join(' ')}
                </Alert>
              )}

              {job.threadsErrorMessage && (
                <div className="queue-job-error-box" data-testid="drawer-threads-error">
                  <AlertTriangle size={14} aria-hidden="true" />
                  <span>{job.threadsErrorMessage}</span>
                </div>
              )}

              {feedback && (
                <Alert
                  color={feedback.kind === 'err' ? 'red' : 'teal'}
                  variant="light"
                  icon={
                    feedback.kind === 'err' ? (
                      <AlertTriangle size={14} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 size={14} aria-hidden="true" />
                    )
                  }
                >
                  {feedback.text}
                </Alert>
              )}

              <Group gap="xs" wrap="wrap">
                {isFailed && (
                  <Button
                    size="xs"
                    variant="default"
                    disabled={busy}
                    onClick={() => retryMutation.mutate()}
                    data-testid="btn-drawer-threads-retry"
                    leftSection={
                      retryMutation.isPending ? (
                        <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
                      ) : (
                        <RotateCcw size={12} aria-hidden="true" />
                      )
                    }
                  >
                    Retry Threads
                  </Button>
                )}

                {!isPublished && !isPublishing && (
                  <Button
                    size="xs"
                    variant="filled"
                    disabled={busy || !lint.isValid}
                    onClick={() => publishMutation.mutate()}
                    data-testid="btn-drawer-threads-publish"
                    leftSection={
                      publishMutation.isPending ? (
                        <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
                      ) : (
                        <Send size={12} aria-hidden="true" />
                      )
                    }
                  >
                    Queue / Publish to Threads
                  </Button>
                )}
              </Group>
            </>
          )}
        </>
      )}
    </section>
  );
}
