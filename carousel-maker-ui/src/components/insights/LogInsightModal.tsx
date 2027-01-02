import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Group, Modal, NativeSelect, Text, TextInput } from '@mantine/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Loader2, PlusCircle } from 'lucide-react';
import {
  fetchCarouselJobs,
  recordManualPostInsight,
  type InstagramAccount,
} from '../../services/instaApi';
import { formatAccountHandle } from '../../utils/instagramAccountHelpers';
import {
  DISCOVERY_PILLAR_SUGGESTIONS,
  DISCOVERY_TONE_OPTIONS,
  buildManualInsightPayload,
  type ManualInsightFormValues,
} from '../../utils/insightsHelpers';
import PillarCombobox from '../PillarCombobox';

interface LogInsightModalProps {
  opened: boolean;
  onClose: () => void;
  accounts: readonly InstagramAccount[];
  defaultAccountId: string | null;
  onSuccess: () => void;
}

const INITIAL_FORM = (defaultAccountId: string | null): ManualInsightFormValues => ({
  jobId: '',
  instagramAccountId: defaultAccountId ?? '',
  instagramMediaId: '',
  pillar: '',
  tone: '',
  views: '0',
  reach: '0',
  likes: '0',
  comments: '0',
  saved: '0',
  shares: '0',
});

export default function LogInsightModal({
  opened,
  onClose,
  accounts,
  defaultAccountId,
  onSuccess,
}: LogInsightModalProps) {
  const [form, setForm] = useState<ManualInsightFormValues>(() =>
    INITIAL_FORM(defaultAccountId),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (opened) {
      setErrorMessage(null);
      setForm((prev) => {
        const hasAccount =
          prev.instagramAccountId &&
          accounts.some((acc) => acc.id === prev.instagramAccountId);
        const nextAccountId = prev.jobId
          ? hasAccount
            ? prev.instagramAccountId
            : ''
          : defaultAccountId ?? '';
        return {
          ...prev,
          instagramAccountId: nextAccountId,
        };
      });
    }
  }, [opened, defaultAccountId, accounts]);

  const jobsQuery = useQuery({
    queryKey: ['carousel-jobs', 'log-insight-picker'],
    queryFn: ({ signal }) => fetchCarouselJobs({ signal }),
    enabled: opened,
    staleTime: 60_000,
    retry: false,
  });

  const publishedJobs = (jobsQuery.data ?? []).filter((job) => job.status === 'PUBLISHED');

  const mutation = useMutation({
    mutationFn: () => {
      const parsed = buildManualInsightPayload(form);
      if (!parsed.ok) {
        return Promise.reject(new Error(parsed.error));
      }
      return recordManualPostInsight(parsed.payload);
    },
    onSuccess: () => {
      setErrorMessage(null);
      setForm(INITIAL_FORM(defaultAccountId));
      onSuccess();
      onClose();
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to log insight snapshot.');
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = buildManualInsightPayload(form);
    if (!parsed.ok) {
      setErrorMessage(parsed.error);
      return;
    }
    setErrorMessage(null);
    mutation.mutate();
  };

  const updateField = <K extends keyof ManualInsightFormValues>(
    key: K,
    value: ManualInsightFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <Modal
      opened={opened}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      title="Log Insight Snapshot"
      size="lg"
      centered
      data-testid="log-insight-modal"
    >
      <form className="insights-log-form" onSubmit={handleSubmit} noValidate>
        <Text size="xs" c="dimmed">
          Manually record or backfill metrics via <code>POST /api/v1/analytics/insights</code>.
          Views are mapped to the stored <code>impressions</code> field.
        </Text>

        {errorMessage && (
          <Alert
            color="red"
            variant="light"
            icon={<AlertTriangle size={15} aria-hidden="true" />}
            title="Could not save insight"
            role="alert"
            data-testid="log-insight-error"
          >
            {errorMessage}
          </Alert>
        )}

        <div className="insights-log-grid">
          <div className="insights-field">
            <label htmlFor="log-insight-job">Published Job (optional)</label>
            <NativeSelect
              id="log-insight-job"
              size="xs"
              value={form.jobId}
              onChange={(e) => {
                const selectedId = e.currentTarget.value;
                const job = publishedJobs.find((j) => j.jobId === selectedId);
                setForm((prev) => ({
                  ...prev,
                  jobId: selectedId,
                  instagramAccountId: job ? (job.instagramAccountId ?? '') : (defaultAccountId ?? ''),
                  instagramMediaId: job?.instagramMediaId ?? '',
                }));
              }}
              data-testid="log-insight-job-select"
            >
              <option value="">No linked job (manual entry)</option>
              {publishedJobs.map((job) => (
                <option key={job.jobId} value={job.jobId}>
                  {job.topic || job.jobId}
                </option>
              ))}
            </NativeSelect>
            <Text size="xs" c="dimmed">
              Shows published jobs from the 20 most recent items.
            </Text>
          </div>

          <div className="insights-field">
            <label htmlFor="log-insight-account">Account (optional)</label>
            <NativeSelect
              id="log-insight-account"
              size="xs"
              value={form.instagramAccountId}
              onChange={(e) => updateField('instagramAccountId', e.currentTarget.value)}
            >
              <option value="">Unspecified / Legacy</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {formatAccountHandle(acc.handle, acc.id)}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="insights-field">
            <label htmlFor="log-insight-pillar">
              Pillar {form.jobId ? '(optional with job)' : '(required)'}
            </label>
            <PillarCombobox
              id="log-insight-pillar"
              className="insights-input"
              value={form.pillar}
              options={DISCOVERY_PILLAR_SUGGESTIONS}
              onChange={(value) => updateField('pillar', value)}
              placeholder="Go Bites"
            />
          </div>

          <div className="insights-field">
            <label htmlFor="log-insight-tone">Tone (optional)</label>
            <NativeSelect
              id="log-insight-tone"
              size="xs"
              value={form.tone}
              onChange={(e) => updateField('tone', e.currentTarget.value)}
            >
              <option value="">Unspecified</option>
              {DISCOVERY_TONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        <div className="insights-field">
          <label htmlFor="log-insight-media-id">Instagram Media ID (optional)</label>
          <TextInput
            id="log-insight-media-id"
            size="xs"
            placeholder="e.g. 18139877155786255"
            value={form.instagramMediaId}
            onChange={(e) => updateField('instagramMediaId', e.currentTarget.value)}
          />
        </div>

        <div className="insights-log-metrics-grid">
          <TextInput
            label="Views"
            size="xs"
            inputMode="numeric"
            value={form.views}
            onChange={(e) => updateField('views', e.currentTarget.value)}
            data-testid="log-insight-views"
          />
          <TextInput
            label="Reach"
            size="xs"
            inputMode="numeric"
            value={form.reach}
            onChange={(e) => updateField('reach', e.currentTarget.value)}
            data-testid="log-insight-reach"
          />
          <TextInput
            label="Likes"
            size="xs"
            inputMode="numeric"
            value={form.likes}
            onChange={(e) => updateField('likes', e.currentTarget.value)}
            data-testid="log-insight-likes"
          />
          <TextInput
            label="Comments"
            size="xs"
            inputMode="numeric"
            value={form.comments}
            onChange={(e) => updateField('comments', e.currentTarget.value)}
            data-testid="log-insight-comments"
          />
          <TextInput
            label="Saves"
            size="xs"
            inputMode="numeric"
            value={form.saved}
            onChange={(e) => updateField('saved', e.currentTarget.value)}
            data-testid="log-insight-saved"
          />
          <TextInput
            label="Shares"
            size="xs"
            inputMode="numeric"
            value={form.shares}
            onChange={(e) => updateField('shares', e.currentTarget.value)}
            data-testid="log-insight-shares"
          />
        </div>

        <Group justify="flex-end" gap="sm" mt="xs">
          <Button
            variant="default"
            size="sm"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={mutation.isPending}
            aria-busy={mutation.isPending}
            data-testid="log-insight-submit"
            leftSection={
              mutation.isPending ? (
                <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <PlusCircle size={15} aria-hidden="true" />
              )
            }
          >
            {mutation.isPending ? 'Saving…' : 'Save Insight'}
          </Button>
        </Group>
      </form>
    </Modal>
  );
}
