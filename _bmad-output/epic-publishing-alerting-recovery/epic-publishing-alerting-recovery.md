---
type: epic
title: "Unattended Publishing, Alerting & Recovery"
parent: ""
covers: []
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
sources: []
companions:
  - docs/specs/automation_spec.md
  - docs/multi-account-setup.md
  - docs/reels-video-setup.md
after: []
refined: false
risk: high
---

# Unattended Publishing, Alerting & Recovery

## Description

Make unattended scheduling and publishing trustworthy in real life: upgrade `NotificationService` to send format-aware ready alerts across all 4 formats plus `FAILED`/`PUBLISH_FAILED` and `EXPIRING_SOON`/`EXPIRED` token-expiry alerts (fully redacted), harden `JobRecoveryService` so interrupted `PUBLISHING` jobs preserve `instagramContainerId` context instead of risking blind double-posts, and verify live Meta Graph API v25.0 publishing across formats and 2 linked Brand Kits.

## Outcome

A solo operator leaves scheduled queues running unattended, receives actionable redacted webhook alerts on ready posts, failures, and expiring tokens, retries safely without double-posting, and verifies real multi-format/multi-account Meta Graph API flows.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | Unattended publishing, alerting & recovery confidence | `NotificationService` sends carousel-only ready alerts (no failures/expiry); `JobRecoveryService` resets `PUBLISHING` blindly; live Meta v25.0 checks across `4` formats / `2` accounts unverified | Format-aware ready alerts plus `FAILED`/`PUBLISH_FAILED` and `EXPIRING_SOON`/`EXPIRED` webhook alerts; `JobRecoveryService` preserves `instagramContainerId` context on interrupted publishes | Live dry-run + opt-in live Meta v25.0 check verified across all `4` formats and `2` Brand-Kit-linked accounts with `0` cross-account misroutes and `0` blind double-posts | `<= 10%` terminal `PUBLISH_FAILED` across `10` consecutive real runs with actionable redacted webhook alerts | Automated notification/recovery tests + live Meta dry-run/publish log evidence at `E03` close | TBD at refine |

## Invariants

- **INV-1 — Safe dry-run default:** WHILE `INSTAGRAM_DRY_RUN=true`, `InstagramPublisherService` shall validate media URLs, format dimensions, codecs, durations, and container payloads without calling Meta's `media_publish` endpoint for any format (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`).
- **INV-2 — Zero secret leaks:** `insta-api` shall redact raw Instagram access tokens from every API response, log entry, SSE event, job error message, and webhook notification payload.
- **INV-3 — Legacy backwards compatibility:** Existing `CAROUSEL` publish/retry flows and silent/no-webhook startup behavior (`NOTIFICATION_WEBHOOK_URL` unset) shall remain unchanged.
- **INV-4 — No premature auth or cloud coupling:** Publishing, alerting, and recovery tests and dry-run checks shall run locally without requiring JWT login or cloud deployment.

## Done when

- `NotificationService` sends redacted format-aware payloads for `CAROUSEL`, `SINGLE_IMAGE`, `STORY`, and `REEL` ready states, `FAILED`/`PUBLISH_FAILED` errors, and `EXPIRING_SOON`/`EXPIRED` account alerts without breaking when `NOTIFICATION_WEBHOOK_URL` is blank (`OKR-3`, `INV-2`, `INV-3`).
- `JobRecoveryService` preserves `instagramContainerId` and records actionable recovery guidance on interrupted `PUBLISHING` jobs so retries never blind-double-post (`OKR-3`).
- Live Meta Graph API v25.0 dry-run checks pass across all `4` formats and `2` Brand-Kit-linked accounts (plus opt-in live test posts when user enables `INSTAGRAM_DRY_RUN=false`) with `0` cross-account misroutes (`OKR-3`, `INV-1`).

## Boundaries

- Non-goal: Automatic OAuth token refresh UI flows or Meta App Review submission.
- Non-goal: Auth/JWT/RBAC enforcement or cloud deployment (`INV-4`).
- Touch point: `NotificationService`, `JobRecoveryService`, `PublisherScheduler`, `InstagramPublisherService`, and `docs/specs/automation_spec.md` §3C/§5.

## References

- parent — deleted (`initiative-real-world-readiness` removed on `2026-12-30`; previously `CAP-3`)
- code — `insta-api/src/main/java/com/instaworkflow/api/service/NotificationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/JobRecoveryService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java`

## Notes

- Decision: 2026-12-27 — Thin epic created from approved split (parent `initiative-real-world-readiness`, deleted on `2026-12-30`); refine after `E02`.
- Decision: 2026-12-30 — `E02` (`epic-visual-audio-quality`) was initially archived to `_bmad-output/.archive/epic-visual-audio-quality/` and subsequently restored to `_bmad-output/epic-visual-audio-quality/` on `2026-12-30`; `E03` depends only on `E01`.
- Dropped: 2026-12-30 — Archived by user request to `_bmad-output/.archive/epic-publishing-alerting-recovery/`.
- Restored: 2026-12-30 — Restored to `_bmad-output/epic-publishing-alerting-recovery/` as a standalone unrefined epic (`covers: []`, `after: []`; `E01` code fixes already landed in PR `#49` and `85b13f0`, while `E01-REQ-06` browser smoke remains archived). Targets existing `insta-api` publishing/alerting/recovery across `CAROUSEL`, `SINGLE_IMAGE`, `STORY`, and v2 `REEL` jobs, not the archived `epic-ai-reel-studio`.
- Verified (synthetic dry-run): 2026-12-30 — Slices 1 & 2 implemented (`fastTest --offline` green) and rebuilt into `insta-api`. Option 1 Slice 3 synthetic self-cleaning dry-run matrix passed (`INSTAGRAM_DRY_RUN=true`): 4 formats × 2 Brand-Kit-linked accounts (`0` misroutes, `0` live `media_publish` calls, `0` secret leaks), expired-account `PUBLISH_FAILED` + webhook, container-preserving `JobRecoveryService` (`ctr-slice3-recovery-999`, `keep resetContainer=false`) + webhook, and `AccountExpiryMonitor` dedupe (`TOKEN_EXPIRING_SOON` / `TOKEN_EXPIRED`). Evidence: [slice3-dryrun-verification.md](./slice3-dryrun-verification.md). Real-account dry-run / opt-in live Meta v25.0 check remains open until 2 real Instagram accounts are connected.
- Verified (real account `@golang_verse`, F34 partial + F32 settled): 2026-12-31 — Live unattended `CAROUSEL` publish confirmed on `@golang_verse` (`a92a471c-75ab-41c6-9674-f2984e4c2be4`, `mediaId=18139877155786255`, Meta Graph API `v25.0`). All 4 formats (`SINGLE_IMAGE` `4:5`, `STORY` `9:16` with `OQ-3` caption omission, `REEL` `9:16` `h264/aac` via `video-renderer` `/probe`, `CAROUSEL` 5 slides) passed live Cloudinary upload + `INSTAGRAM_DRY_RUN=true` routing on `@golang_verse` (`0` live `media_publish` calls, `F32` `.jpg` suffixes verified). Parsed `PUBLISH_FAILED` webhook delivery and log/API/webhook secret-redaction checks passed. Still open: 2nd real Instagram account, linking Brand Kits, persisting `NOTIFICATION_WEBHOOK_URL` in `.env`, and opt-in live publish for `SINGLE_IMAGE`, `STORY`, and `REEL`.
