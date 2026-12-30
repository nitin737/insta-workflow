export type AiReelPolicyStatus = 'PASS' | 'FAIL' | 'INCONCLUSIVE' | 'NOT_EVALUATED';

export type AiReelPolicyCheck = {
  area: string;
  status: Exclude<AiReelPolicyStatus, 'NOT_EVALUATED'>;
  code: string;
  remediation?: string | null;
};

export type AiReelPolicyResult = {
  phase: string | null;
  policyVersion: string;
  status: AiReelPolicyStatus;
  code: string;
  blocked: boolean;
  error?: string | null;
  checks: AiReelPolicyCheck[];
};

const AREA_LABELS: Record<string, string> = {
  moderation: 'Moderation',
  music_licensing: 'Music license',
  consent_rights: 'Consent & rights',
  account: 'Instagram account',
  brand_kit: 'Brand Kit',
};

export const formatPolicyArea = (area: string): string =>
  AREA_LABELS[area] ?? area.replace(/_/g, ' ');

export const isPolicyReviewRequired = (policy: AiReelPolicyResult | null): boolean =>
  Boolean(policy && (policy.code === 'POLICY_REVIEW_REQUIRED' || policy.status === 'INCONCLUSIVE'));

export const getBlockingPolicyChecks = (policy: AiReelPolicyResult | null): AiReelPolicyCheck[] =>
  policy ? policy.checks.filter((check) => check.status !== 'PASS') : [];

export const summarizePolicyState = (policy: AiReelPolicyResult | null): string => {
  if (!policy || policy.status === 'NOT_EVALUATED') {
    return 'Policy checks run before asset work, export, and queue handoff.';
  }
  if (isPolicyReviewRequired(policy)) {
    return 'POLICY_REVIEW_REQUIRED — resolve inconclusive checks before continuing.';
  }
  if (policy.blocked || policy.status === 'FAIL') {
    const first = getBlockingPolicyChecks(policy).find((check) => check.remediation);
    return first?.remediation ?? 'Policy checks blocked this action. Review the items below.';
  }
  return 'All local MVP policy checks passed.';
};
