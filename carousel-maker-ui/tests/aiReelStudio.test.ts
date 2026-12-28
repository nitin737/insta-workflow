import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approvalMatchesProject, normalizeStoryboard, storyboardFingerprint } from '../src/utils/aiReelStoryboard.ts';

describe('AI Reel Studio storyboard approval', () => {
  const storyboard = normalizeStoryboard({
    hook: 'Learn Go context',
    estimatedDurationSeconds: 15,
    scriptSummary: 'Introduce, explain, and summarize.',
    scenes: [
      { id: 'scene-1', narration: 'Introduce it.', visualPrompt: 'Title card', durationSeconds: 5 },
      { id: 'scene-2', narration: 'Explain it.', visualPrompt: 'Diagram', durationSeconds: 5 },
      { id: 'scene-3', narration: 'Summarize it.', visualPrompt: 'Summary', durationSeconds: 5 },
    ],
  });

  it('normalizes and fingerprints storyboard-affecting content', () => {
    assert.equal(storyboard.scenes.length, 3);
    assert.equal(storyboardFingerprint(storyboard), storyboardFingerprint(normalizeStoryboard(storyboard)));

    const edited = { ...storyboard, scenes: storyboard.scenes.map((scene, index) =>
      index === 1 ? { ...scene, narration: 'Changed detail.' } : scene) };
    assert.notEqual(storyboardFingerprint(storyboard), storyboardFingerprint(edited));
  });

  it('includes duration and scene count in approval identity', () => {
    const durationChanged = { ...storyboard, estimatedDurationSeconds: 20 };
    const sceneAdded = { ...storyboard, scenes: [...storyboard.scenes, {
      id: 'scene-4', narration: 'Extra.', visualPrompt: 'Extra card', durationSeconds: 5,
    }] };
    assert.notEqual(storyboardFingerprint(storyboard), storyboardFingerprint(durationChanged));
    assert.notEqual(storyboardFingerprint(storyboard), storyboardFingerprint(sceneAdded));
  });

  it('does not treat an approval as current for a recreated or mismatched project', () => {
    const fingerprint = storyboardFingerprint(storyboard);
    assert.equal(approvalMatchesProject('project-a', 'project-a', fingerprint, fingerprint), true);
    assert.equal(approvalMatchesProject('project-b', 'project-a', fingerprint, fingerprint), false);
    assert.equal(approvalMatchesProject(null, 'project-a', fingerprint, fingerprint), false);
  });
});
