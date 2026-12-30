---
title: "Apply MVP policy blocks and release verification"
ticket: 7
source: "_bmad-output/epic-ai-reel-studio/tickets/story-apply-mvp-policy-blocks-and-release-verification.md"
status: built
baseline_revision: "3242e44"
---

# Story 7 result

## Summary

Added deterministic local MVP policy prechecks (`PRE_ASSET`, `PRE_EXPORT`, `QUEUE_HANDOFF`), persisted policy check audit records (`V7__ai_reel_policy_results.sql`), music license metadata validation, secret-redacted actionable remediation, `POLICY_REVIEW_REQUIRED` blocking for inconclusive required checks, Studio policy status/precheck UI, and release regression verification across `insta-api`, `carousel-maker-ui`, and `video-renderer`.

Note on specs: `docs/specs/automation_spec.md` does not yet include an AI Reel Studio section; Story 7 aligns with `_bmad-output/epic-ai-reel-studio/spec-ai-reel-studio.md` and `_bmad-output/epic-ai-reel-studio/arch-ai-reel-studio.md`.

## Verification & AC Proof

| ID / Case | Implementation | Executed Test / Command | Observed Result |
|---|---|---|---|
| AR-REQ-20 Policy precheck | `AiReelPolicyService.evaluateAndPersist` checks `moderation`, `music_licensing`, `consent_rights`, `account`, and `brand_kit`; wired into `startJob`, `retryStage`, `composeJob`, `queueJob`, and `GET/POST /api/v1/ai-reels/jobs/{jobId}/policy(/check)` | `AiReelPolicyControllerTests.passingPolicyAllowsPreAssetComposeAndQueueHandoff` | Passed; 15 persisted rows across `PRE_EXPORT` check, `compose`, and `queue` (5 areas × 3 evaluations). |
| AR-REQ-21 Policy block & remediation | `blockStageAndJob` marks affected stage `BLOCKED` and job `POLICY_BLOCKED` with `SecretRedactor`-scrubbed remediation; returns HTTP `422` (`POLICY_BLOCKED` / `POLICY_REVIEW_REQUIRED`) | `AiReelPolicyControllerTests` (`moderationFailureBlocksStartAndComposeWithoutRendering`, `inconclusiveChecksReturnPolicyReviewRequiredAndBlockExport`, `redactsSecretsInPolicyRemediationAndBlocksConsentGaps`, `remediatingBlockedProjectAllowsManualStageRetryAndHonorsTurkishLocale`) | Passed; failing and inconclusive checks block work with actionable remediation and redact secrets (`supersecret123` → `[REDACTED]`). |
| INV-1 Approval/policy gate | `composeJob` evaluates `PRE_EXPORT` before invoking `ReelRenderingService.renderReel`; `retryStage` re-evaluates policy before retrying `FAILED`/`BLOCKED` stages | `AiReelPolicyControllerTests` (`verifyNoInteractions(reelRenderingService)`) | Passed; blocked/inconclusive checks never invoke rendering and cannot be bypassed via retry. |
| INV-4 Account/Brand Kit isolation | `checkAccount` and `checkBrandKit` block disconnected accounts, expired tokens, missing tenant accounts, and mismatched Brand Kits on `QUEUE_HANDOFF` without changing the underlying Reel `Job` status | `AiReelPolicyControllerTests.queueHandoffBlocksDisconnectedExpiredAndIncompatibleBrandKitAccounts` | Passed; underlying Reel `Job` remained `COMPLETED` (not `APPROVED`) for all 3 denied handoffs. |
| Music license metadata | `AiReelMediaAdapterService.resolveMusicMetadata` and `music` validate allowed local licenses and attribution; added fixture tracks `local-missing-license-1`, `local-invalid-license-1`, `local-inconclusive-license-1` | `AiReelPolicyControllerTests.missingInvalidAndInconclusiveMusicLicensesAreBlocked` | Passed; missing/invalid tracks return `422 MUSIC_LICENSE_INVALID`, inconclusive track returns `422 POLICY_REVIEW_REQUIRED`. |
| Studio UI policy status | `carousel-maker-ui/src/utils/aiReelPolicy.ts`, `AiReelApiError` in `aiReelApi.ts`, and Policy checks panel + `Run policy precheck` button in `AiReelStudioPage.tsx` | `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` | Passed: typecheck clean, `oxlint` 0 errors (1 pre-existing Fast Refresh warning), 208/208 tests passed, production build succeeded. |
| Release regressions | Full non-browser `insta-api` suite, publishing E2E suite, `carousel-maker-ui` suite, and `video-renderer` suite | `insta-api`: `./gradlew fastTest`, `./gradlew test --offline --tests '*PublishingAndUploadBoundaryE2eTests'`; `video-renderer`: `npm test`; `carousel-maker-ui`: full check pipeline | `insta-api`: `fastTest` **192/192** passed (0 fail/err/skip), `PublishingAndUploadBoundaryE2eTests` **5/5** passed; `video-renderer`: **19/19** passed; `carousel-maker-ui`: **208/208** passed. |

## Open / Deferred Items

- Authoritative external moderation, consent artifact verification, music provenance engines, and local deterministic TTS remain deferred per Story 7 notes; MVP uses deterministic local policy fixture checks and fails closed (`POLICY_REVIEW_REQUIRED`) on inconclusive/unresolved statuses.
- Live browser/Docker Compose end-to-end smoke of `/#/ai-reel-studio` against a running PostgreSQL + `video-renderer` stack was not executed in this session.
