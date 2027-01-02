import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Group, Textarea } from '@mantine/core';
import { AlertTriangle, CheckCircle2, Loader2, Save } from 'lucide-react';
import { updateJobThreadsText } from '../../services/threadsApi';
import { lintThreadsText } from '../../utils/publishLinter';

export interface ThreadsTextSlotComposerProps {
  jobId: string;
  initialText: string;
  readOnly?: boolean;
  onSaved?: (savedText: string) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export default function ThreadsTextSlotComposer({
  jobId,
  initialText,
  readOnly = false,
  onSaved,
  onDirtyChange,
}: ThreadsTextSlotComposerProps) {
  const [draft, setDraft] = useState(initialText);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(initialText);
    setNotice(null);
    setError(null);
  }, [jobId, initialText]);

  const lint = lintThreadsText(draft, { requireNonBlank: true });
  const isDirty = draft.trim() !== initialText.trim();

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const handleSave = async () => {
    if (!lint.isValid || saving || readOnly) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateJobThreadsText(jobId, draft.trim());
      const savedText = updated.threadsText ?? draft.trim();
      setDraft(savedText);
      setNotice('Draft saved.');
      onSaved?.(savedText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Threads draft.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="aq-threads-composer" data-testid={`threads-text-composer-${jobId}`}>
      <Group justify="space-between" align="center" mb={6}>
        <span className="aq-label">Threads Post Composer</span>
        <Badge
          size="xs"
          variant="light"
          color={lint.isValid ? 'teal' : 'red'}
          data-testid={`threads-composer-counter-${jobId}`}
        >
          {lint.charCount} / {lint.maxChars} · {lint.uniqueUrlCount}/{lint.maxUrls} URLs
        </Badge>
      </Group>

      <Textarea
        size="sm"
        rows={6}
        value={draft}
        disabled={readOnly || saving}
        onChange={(e) => {
          setDraft(e.currentTarget.value);
          setNotice(null);
          setError(null);
        }}
        placeholder="Write your standalone Threads post (1–500 characters)…"
        data-testid={`threads-composer-input-${jobId}`}
      />

      {!lint.isValid && (
        <Alert
          color="red"
          variant="light"
          mt={8}
          icon={<AlertTriangle size={14} aria-hidden="true" />}
          role="alert"
        >
          {lint.issues.map((i) => i.message).join(' ')}
        </Alert>
      )}

      {error && (
        <Alert
          color="red"
          variant="light"
          mt={8}
          icon={<AlertTriangle size={14} aria-hidden="true" />}
          role="alert"
        >
          {error}
        </Alert>
      )}

      {notice && (
        <Alert
          color="teal"
          variant="light"
          mt={8}
          icon={<CheckCircle2 size={14} aria-hidden="true" />}
          role="status"
        >
          {notice}
        </Alert>
      )}

      {!readOnly && (
        <Group justify="flex-end" mt={8}>
          <Button
            size="xs"
            variant="default"
            disabled={!isDirty || !lint.isValid || saving}
            onClick={() => void handleSave()}
            data-testid={`btn-save-threads-draft-${jobId}`}
            leftSection={
              saving ? (
                <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <Save size={12} aria-hidden="true" />
              )
            }
          >
            {saving ? 'Saving…' : 'Save Draft'}
          </Button>
        </Group>
      )}
    </div>
  );
}
