import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { approvalMatchesProject, normalizeStoryboard, storyboardFingerprint } from '../src/utils/aiReelStoryboard.ts';
import {
  formatPolicyArea,
  getBlockingPolicyChecks,
  isPolicyReviewRequired,
  summarizePolicyState,
} from '../src/utils/aiReelPolicy.ts';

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

describe('AI Reel Studio policy helpers', () => {
  it('formats known policy areas and detects inconclusive review state', () => {
    assert.equal(formatPolicyArea('music_licensing'), 'Music license');
    assert.equal(formatPolicyArea('brand_kit'), 'Brand Kit');

    const inconclusive = {
      phase: 'PRE_EXPORT',
      policyVersion: 'local-ai-reel-policy-1',
      status: 'INCONCLUSIVE' as const,
      code: 'POLICY_REVIEW_REQUIRED',
      blocked: true,
      checks: [
        { area: 'moderation', status: 'INCONCLUSIVE' as const, code: 'POLICY_REVIEW_REQUIRED', remediation: 'Review flagged copy.' },
        { area: 'account', status: 'PASS' as const, code: 'POLICY_OK' },
      ],
    };

    assert.equal(isPolicyReviewRequired(inconclusive), true);
    assert.equal(getBlockingPolicyChecks(inconclusive).length, 1);
    assert.match(summarizePolicyState(inconclusive), /POLICY_REVIEW_REQUIRED/);
  });

  it('surfaces first actionable remediation when checks fail', () => {
    const failed = {
      phase: 'PRE_EXPORT',
      policyVersion: 'local-ai-reel-policy-1',
      status: 'FAIL' as const,
      code: 'POLICY_BLOCKED',
      blocked: true,
      checks: [
        { area: 'music_licensing', status: 'FAIL' as const, code: 'MUSIC_LICENSE_INVALID', remediation: 'Switch to silent or a licensed track.' },
      ],
    };
    assert.equal(isPolicyReviewRequired(failed), false);
    assert.equal(summarizePolicyState(failed), 'Switch to silent or a licensed track.');
  });
});
