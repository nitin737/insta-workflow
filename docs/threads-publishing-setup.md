# Threads Publishing Setup (`insta-api`)

This guide covers the environment variables, database migration, API endpoints, and safety defaults added in **Story 1 (`epic-threads-publishing`)** for publishing to Meta Threads (`https://graph.threads.net/v1.0`).

---

## 1. High-Level Changes

- **Flyway Migration (`V9__threads_publishing.sql`):**
  - Adds `threads_accounts` table (unique per `(tenant_id, threads_user_id)`).
  - Adds nullable `brand_kits.threads_account_id` (`ON DELETE RESTRICT`).
  - Adds additive `jobs` columns: `threads_account_id`, `publish_to_threads` (`FALSE` default — manual opt-in), `threads_status`, `threads_container_id`, `threads_media_id`, `threads_text`, `threads_error_message`.
- **Dedicated Encryption Key:**
  - `ThreadsTokenCryptoService` uses the same AES-256-GCM envelope (`v1:{version}:{iv}:{ciphertext}` + `{tenantId}:{accountId}` AAD) as `InstagramTokenCryptoService`, bound to `THREADS_TOKEN_ENCRYPTION_KEY` / `THREADS_TOKEN_ENCRYPTION_KEY_VERSION`.
- **Account Registry API (`ThreadsAccountController`):**
  - `GET /api/v1/threads-accounts`
  - `GET /api/v1/threads-accounts/{id}`
  - `POST /api/v1/threads-accounts` (`201`, `409` duplicate, `503` missing/invalid key)
  - `PATCH /api/v1/threads-accounts/{id}` (rotate token, update metadata, disconnect)
  - `DELETE /api/v1/threads-accounts/{id}` (`409` if referenced by a `BrandKit` or `Job`)
- **Publishing API (`ThreadsPublishController`):**
  - `POST /api/v1/carousels/{jobId}/publish-threads` (optional `{ threadsAccountId?, text? }`)
  - `POST /api/v1/carousels/{jobId}/retry-threads?resetContainer=false`
- **Supported Formats:**
  - `CAROUSEL` (`>= 2` URLs → `CAROUSEL`; `1` URL → `IMAGE`)
  - `SINGLE_IMAGE` → `IMAGE`
  - `REEL` → `VIDEO` (uses `threads.video-poll-max-attempts=30` / `5000ms`)
  - `THREADS_TEXT` → `TEXT` (no media URLs required)
  - `STORY` → rejected with `400 Bad Request`
- **Independent Lifecycle & Ops:**
  - `jobs.threads_status` (`NULL → PENDING → PUBLISHING → PUBLISHED | PUBLISH_FAILED`) never alters Instagram's `jobs.status`.
  - `PublisherScheduler` polls due `threads_status = 'PENDING'` jobs every 60s when `SCHEDULING_ENABLED=true`.
  - `JobRecoveryService` recovers stuck `threads_status = 'PUBLISHING'` jobs on startup.
  - `AccountExpiryMonitor` alerts on `EXPIRING_SOON` / `EXPIRED` Threads tokens via `NotificationService`.

---

## 2. Environment Variables

Add to your local `.env` (copied from `.env.example`; never commit real secrets):

```env
THREADS_API_URL=https://graph.threads.net/v1.0
THREADS_DRY_RUN=true
THREADS_POLL_MAX_ATTEMPTS=10
THREADS_POLL_INTERVAL_MS=1500
THREADS_VIDEO_POLL_MAX_ATTEMPTS=30
THREADS_VIDEO_POLL_INTERVAL_MS=5000

# Optional legacy fallback (used only when job & BrandKit have no threadsAccountId)
THREADS_ACCOUNT_ID=
THREADS_ACCESS_TOKEN=

# Dedicated AES-256-GCM key for DB-backed Threads accounts (Base64 32 bytes)
# Generate with: openssl rand -base64 32
THREADS_TOKEN_ENCRYPTION_KEY=
THREADS_TOKEN_ENCRYPTION_KEY_VERSION=1
```

---

## 3. Meta Developer Console Prerequisites (Before Live Publishing)

1. Enable the **Threads API** product on your Meta App.
2. Request/verify scopes: `threads_basic` and `threads_content_publish` (plus `threads_manage_insights` for Story 4).
3. Generate a Threads User Access Token (Threads OAuth is separate from Instagram Graph / Facebook Login tokens).
4. Keep `THREADS_DRY_RUN=true` until you have validated a job end-to-end; set `USE_CLOUDINARY=true` for media formats (`CAROUSEL`, `SINGLE_IMAGE`, `REEL`).
5. Keep `/api/v1/threads-accounts/*` localhost/private-only until `auth-service` JWT resource-server wiring lands.

---

## 4. Quick Smoke Test (Dry-Run)

```bash
# 1. Register a Threads account (requires THREADS_TOKEN_ENCRYPTION_KEY set)
curl -X POST http://localhost:8081/api/v1/threads-accounts \
  -H "Content-Type: application/json" \
  -d '{"threadsUserId":"123456789","handle":"@yourhandle","accessToken":"TH_TOKEN"}'

# 2. Trigger dry-run publish for an existing job
curl -X POST http://localhost:8081/api/v1/carousels/<jobId>/publish-threads \
  -H "Content-Type: application/json" \
  -d '{"text":"Short Threads hook (<= 500 chars)"}'
```
