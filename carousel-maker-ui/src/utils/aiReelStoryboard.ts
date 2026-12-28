export type AiReelScene = {
  id: string;
  narration: string;
  visualPrompt: string;
  durationSeconds?: number;
};

export type AiReelStoryboard = {
  fixtureId?: string;
  fixtureVersion?: string;
  creationMode?: string;
  variant?: string;
  hook: string;
  estimatedDurationSeconds: number;
  scriptSummary?: string;
  scenes: AiReelScene[];
};

export const storyboardFingerprint = (storyboard: AiReelStoryboard): string =>
  JSON.stringify({
    hook: storyboard.hook,
    estimatedDurationSeconds: storyboard.estimatedDurationSeconds,
    scenes: storyboard.scenes.map((scene) => ({
      narration: scene.narration,
      visualPrompt: scene.visualPrompt,
      durationSeconds: scene.durationSeconds ?? null,
    })),
  });

export const approvalMatchesProject = (
  projectId: string | null,
  approvedProjectId: string | null,
  fingerprint: string | null,
  approvedFingerprint: string | null,
): boolean => Boolean(projectId && approvedProjectId === projectId
  && fingerprint && approvedFingerprint === fingerprint);

export const normalizeStoryboard = (value: unknown): AiReelStoryboard => {
  if (!value || typeof value !== 'object') throw new Error('Storyboard response was invalid.');
  const raw = value as Record<string, unknown>;
  const scenes = Array.isArray(raw.scenes)
    ? raw.scenes.map((scene, index) => {
        const item = (scene ?? {}) as Record<string, unknown>;
        return {
          id: String(item.id ?? `scene-${index + 1}`),
          narration: String(item.narration ?? ''),
          visualPrompt: String(item.visualPrompt ?? ''),
          durationSeconds: typeof item.durationSeconds === 'number' ? item.durationSeconds : undefined,
        };
      })
    : [];
  if (!String(raw.hook ?? '').trim() || scenes.length === 0) {
    throw new Error('Storyboard response was incomplete.');
  }
  return {
    ...raw,
    hook: String(raw.hook),
    estimatedDurationSeconds: Number(raw.estimatedDurationSeconds ?? 15),
    scriptSummary: typeof raw.scriptSummary === 'string' ? raw.scriptSummary : undefined,
    scenes,
  } as AiReelStoryboard;
};
