# Daily Auto-Queue Setup (`insta-api` + `carousel-maker-ui`)

This document describes the additive multi-account **Daily Auto-Queue** automation that generates carousels the night before (default `20:00` `Asia/Kolkata`) for the next day's `09:00` and `18:00` `Asia/Kolkata` publish slots (`03:30Z` and `12:30Z`). Jobs stop at `COMPLETED` so publishing remains strictly human-approved.

## High-Level Changes Made

- **Flyway migration (`insta-api/src/main/resources/db/migration/V7__auto_queue_schedules.sql`)**:
  - `auto_queue_schedules`: one row per `(tenant_id, instagram_account_id)` storing `enabled`, `brand_kit_id`, `timezone` (default `Asia/Kolkata`), `slot_times_json` (`["09:00","18:00"]`), `generate_at_time` (`20:00`), ordered `rotation_json`, and `rotation_cursor`.
  - `auto_queue_topics`: account-scoped or shared (`instagram_account_id IS NULL`) backlog for mixed formats (`REPO_CARD_LEGACY`, `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`).
  - `auto_queue_slots`: idempotent slot ledger (`UNIQUE (tenant_id, instagram_account_id, scheduled_at)`) linking generated `jobs` rows without altering the `jobs` table.
- **Backend services & REST API (`insta-api`)**:
  - `AutoQueueScheduler`: 60s DB-driven ticker (requires both `SCHEDULING_ENABLED=true` and `AUTO_QUEUE_ENABLED=true`) that catches up missed evening ticks after restarts.
  - `AutoQueueService`: sequential single-worker execution (respects `RenderingService.browserLock` and `AUTO_QUEUE_INTER_JOB_DELAY_MS=5000`), mixed fixed-rotation topic resolution, per-account non-`FAILED` GitHub repo dedupe via `searchTrendingReposOrThrow`, loud `ERROR`/`NO_TOPIC`/`DISCOVERY_FAILED` alerts via `NotificationService.notifyAutoQueueAlert` (`event: "AUTO_QUEUE_ALERT"`).
  - `AutoQueueTopicInventionService`: button-click-only Gemini topic invention (`POST /api/v1/auto-queue/topics/invent` and `POST /api/v1/auto-queue/slots/{slotId}/invent-and-generate`). Never invoked automatically overnight.
  - `AutoQueueController` (`/api/v1/auto-queue/*`): schedule CRUD/toggle/trigger, slot listing/skip/regenerate/invent-and-generate, topic backlog CRUD/bulk-add/invent. Wired into `GenerationControllerAdvice` so Gemini `429` errors return HTTP `429 Too Many Requests` with `Retry-After` and `AI_QUOTA_EXCEEDED`.
  - `InstagramAccountService.deleteAccount`: returns `409 Conflict` if referenced by `auto_queue_schedules` or `auto_queue_topics`.
- **Frontend UI (`carousel-maker-ui`)**:
  - Added a mode switch (`Manual Generator` | `Daily Auto-Queue`) inside `AutoGeneratorPage.tsx` (`#/auto` defaults to the untouched `Manual Generator`; `#/auto?tab=auto-queue` opens the new panel).
  - New `AutoQueuePanel.tsx`, `src/services/autoQueueApi.ts`, `src/utils/autoQueueHelpers.ts`, and `src/styles/auto-queue.css`.
  - Approving a slot reuses `POST /api/v1/carousels/{jobId}/approve` (empty body preserves `scheduledAt`). Overdue `COMPLETED` slots show a `"Past slot — approving publishes immediately"` badge and publish immediately on the next `PublisherScheduler` poll.

## Environment Variables

Configure in root `.env` (documented in `.env.example` and passed in `docker-compose.yml`):

```env
SCHEDULING_ENABLED=true
AUTO_QUEUE_ENABLED=true
AUTO_QUEUE_INTER_JOB_DELAY_MS=5000
USE_CLOUDINARY=true
INSTAGRAM_DRY_RUN=true
INSTAGRAM_TOKEN_ENCRYPTION_KEY=<base64-32-byte-key>
GITHUB_TOKEN=<optional-github-pat-for-search-rate-limits>
NOTIFICATION_WEBHOOK_URL=<slack-or-discord-https-webhook>
VISION_QA_ENABLED=false
```

## Rollout Checklist

1. Keep `INSTAGRAM_DRY_RUN=true` for 1–2 full evening-to-morning cycles (`20:00 IST` → `09:00 IST` & `18:00 IST`).
2. Add your Instagram account(s) via **Manage Accounts** and (optionally) link Brand Kits.
3. Open `#/auto?tab=auto-queue`, save each account's schedule, enable it, and populate non-repo topics (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) in the **Mixed Topic Backlog** (or click **Invent Topics (Gemini)**).
4. Click **Generate Tomorrow Now** to verify sequential generation, Cloudinary URLs, webhook alerts, and **Approve** flow in dry-run mode.
5. Flip `INSTAGRAM_DRY_RUN=false` only after dry-run verification succeeds.

## Troubleshooting

- **`NO_TOPIC` slot alert**: Add `PENDING` topics for that `deckFormat` in the backlog or click **Invent Topic & Generate** on the slot card.
- **`DISCOVERY_FAILED` slot alert**: Verify `GITHUB_TOKEN` and GitHub API rate limits/connectivity, or pin an `owner/repo` entry under `REPO_CARD_LEGACY` in the backlog and click **Regenerate**.
- **`AI_QUOTA_EXCEEDED` (HTTP `429`)**: Check the displayed model, limit, and `Retry-After` duration. Keep `VISION_QA_ENABLED=false` on Free Tier quotas to cut Gemini usage in half.
- **Security note**: Keep `/api/v1/auto-queue/*` localhost/private-only until `auth-service` JWT resource-server wiring lands in `insta-api`.
