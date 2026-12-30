---
title: "Option 1 Slice 3 — Dry-Run Publishing, Alerting & Recovery Verification"
epic: epic-publishing-alerting-recovery
verified_at: "2026-12-30"
mode: "synthetic self-cleaning dry-run (INSTAGRAM_DRY_RUN=true)"
api_version: "https://graph.facebook.com/v25.0"
---

# Option 1 Slice 3 — Dry-Run Verification Evidence

Rebuilt `insta-api` (`docker compose build insta-api`) with Option 1 Slices 1 & 2 (`NotificationService`, `GenerationService`, `PublisherScheduler`, `JobRecoveryService`, `AccountExpiryMonitor`) and ran a self-cleaning synthetic matrix against live `insta-api:8081` and PostgreSQL `instaworkflow`. Temporary webhook listener (`0.0.0.0:18999`) received alerts via a temporary compose override (`NOTIFICATION_WEBHOOK_URL=http://host.docker.internal:18999/webhook`, `NOTIFICATION_EXPIRY_CHECK_INTERVAL_MS=5000`); neither `.env` nor `docker-compose.yml` was modified, and all temporary DB rows were removed afterward.

## 4-Format × 2-Account Brand-Kit Routing Matrix (`INSTAGRAM_DRY_RUN=true`)

Both accounts were created via `POST /api/v1/instagram-accounts` (AES-256-GCM encrypted fake tokens) and linked to Brand Kits via `PUT /api/v1/brand-kits/{id}`. All 8 jobs had `instagram_account_id = NULL` and relied strictly on `brand_kit_id` resolution.

| Account / Kit | Format | Aspect | Job ID | Final Status | `dryRun` | `mediaId` | Matched `[DRY RUN]` Account | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `@slice3_alpha` (`ACTIVE`, +60d) | `CAROUSEL` | `4:5` | `177c17e0-9999-4816-994e-a5766f0970a0` | `APPROVED` | `true` | `null` | `@slice3_alpha` | PASS |
| `@slice3_alpha` (`ACTIVE`, +60d) | `SINGLE_IMAGE` | `4:5` | `58daadb0-cbc7-4a51-bbd8-0c8f18688551` | `APPROVED` | `true` | `null` | `@slice3_alpha` | PASS |
| `@slice3_alpha` (`ACTIVE`, +60d) | `STORY` | `9:16` | `c9527540-758a-4e67-a0a6-220bc66e395c` | `APPROVED` | `true` | `null` | `@slice3_alpha` | PASS |
| `@slice3_alpha` (`ACTIVE`, +60d) | `REEL` | `9:16` | `cb4377c9-4628-44a5-90b8-55186af67457` | `APPROVED` | `true` | `null` | `@slice3_alpha` | PASS |
| `@slice3_beta` (`EXPIRING_SOON`, +3d) | `CAROUSEL` | `4:5` | `e8fa6b1d-2039-4cb7-91b4-6f0b9ce8f20f` | `APPROVED` | `true` | `null` | `@slice3_beta` | PASS |
| `@slice3_beta` (`EXPIRING_SOON`, +3d) | `SINGLE_IMAGE` | `4:5` | `1fdf0a17-b3eb-47a7-8ea6-92d5c90903bb` | `APPROVED` | `true` | `null` | `@slice3_beta` | PASS |
| `@slice3_beta` (`EXPIRING_SOON`, +3d) | `STORY` | `9:16` | `ca250296-a4cf-4df4-82ec-cfa3d099d962` | `APPROVED` | `true` | `null` | `@slice3_beta` | PASS |
| `@slice3_beta` (`EXPIRING_SOON`, +3d) | `REEL` | `9:16` | `429bcdc4-0005-4b95-ac15-ad34060e2d93` | `APPROVED` | `true` | `null` | `@slice3_beta` | PASS |

- `REEL` jobs reused real compliant Cloudinary MP4/JPEG metadata (`15.0s`, `1405499` bytes, `h264/aac`).
- **Cross-account misroutes:** `0`
- **Missing `[DRY RUN]` logs:** `0`
- **Live `media_publish` calls:** `0` (all 8 logged `Skipping Meta media_publish.`)

## Alerting, Recovery & Secret-Redaction Checks

| Scenario | Evidence | Result |
| --- | --- | --- |
| Expired-account publish (`@slice3_expired`, `jobId=e5357081-a87f-4d9b-b921-6edd2a8e5b60`) | Transitioned to `PUBLISH_FAILED`; `errorMessage`: `Instagram account @slice3_expired access token has expired.`; emitted `PUBLISH_FAILED` webhook at `2026-12-30T12:02:59.856Z` | PASS |
| Startup recovery (`jobId=11111111-1111-4111-8111-111111111111`, `PUBLISHING`) | Transitioned to `PUBLISH_FAILED`, preserved `instagramContainerId=ctr-slice3-recovery-999`, recorded `keep resetContainer=false` guidance, emitted `PUBLISH_FAILED` webhook at `2026-12-30T12:00:54.940Z` | PASS |
| `AccountExpiryMonitor` `TOKEN_EXPIRING_SOON` (`@slice3_beta`, `f953bee1...`) | Fired **1×** (`2026-12-30T12:03:00.076Z`) across 12s (2+ ticks at 5s interval) — cooldown dedupe verified | PASS |
| `AccountExpiryMonitor` `TOKEN_EXPIRED` (`@slice3_expired`, `49d6834d...`) | Fired **1×** (`2026-12-30T12:03:00.087Z`) across 12s (2+ ticks at 5s interval) — cooldown dedupe verified | PASS |
| Secret redaction audit | Zero occurrences of fake tokens (`EAATEST_FAKE_TOKEN_*`) across API responses, DB `error_message`, `insta-api` logs, and captured webhook JSON | PASS |
| Note on `webhooks.jsonl` count | Earlier aborted script attempt created 2 separate account UUIDs (`57b65c0c...`, `91d904e4...`) before failing on PowerShell array unwrapping during SQL insert; each account UUID alerted exactly once (`12:02:09Z`) | Expected |

## Post-Run Cleanup

- All synthetic `jobs`, `job_image_urls`, `brand_kits`, and `instagram_accounts` deleted.
- Final DB counts restored to exact baseline: `jobs=4`, `brand_kits=1`, `instagram_accounts=0`.
- Temporary webhook listener stopped and `insta-api` restarted cleanly without the temporary compose override.

## Remaining Optional / Real-Account Step

- Dry-run and opt-in live publish (`INSTAGRAM_DRY_RUN=false`) against **2 real Meta-connected Instagram accounts** remains open whenever real accounts and `NOTIFICATION_WEBHOOK_URL` are configured.
