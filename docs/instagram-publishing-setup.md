# Instagram Publishing Setup & Hardening Guide

This document details the environment variables, hardening changes, dry-run validation workflow, and live unattended publishing steps for `insta-api`.

> **Security:** Never commit `.env` or real Meta/Cloudinary secrets. All credentials live strictly in local `.env` or deployment environment variables.

## Overview

`insta-api` publishes 5-slide carousels via the Meta Instagram Graph API using container-based publishing:

1. Validate that every slide URL is a public `https://` URL (required by Meta — local paths from `LocalStorageService` fail pre-flight).
2. Skip Meta calls when `INSTAGRAM_DRY_RUN=true` (safe default).
3. Create each slide item container and poll its `status_code` until `FINISHED`/`PUBLISHED`.
4. Create the parent `CAROUSEL` container and persist `instagramContainerId` immediately before polling and publishing so retries resume without duplicating containers.
5. Poll the parent container strictly (failing on `ERROR`, `EXPIRED`, missing status timeout, or HTTP error).
6. Call `/{accountId}/media_publish` and persist `instagramMediaId`.

## Environment Variables

Configure these variables in your root `.env` (see `.env.example` and `docker-compose.yml`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `SCHEDULING_ENABLED` | `false` | Enables `PublisherScheduler` (`@Scheduled` every 60s) and other gated schedulers. |
| `USE_CLOUDINARY` | `false` | Activates `CloudinaryStorageService` so rendered/uploaded slides yield public `https://` URLs. |
| `CLOUDINARY_CLOUD_NAME` | *(required if enabled)* | Cloudinary cloud name. See `docs/cloudinary-setup.md`. |
| `CLOUDINARY_API_KEY` | *(required if enabled)* | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | *(required if enabled)* | Cloudinary API secret. |
| `INSTAGRAM_API_URL` | `https://graph.facebook.com/v25.0` | Meta Graph API base URL. Update here when Meta deprecates a version. |
| `INSTAGRAM_DRY_RUN` | `true` | Validates HTTPS URLs and caption payload without calling `media_publish` or marking jobs `PUBLISHED`. |
| `INSTAGRAM_ACCOUNT_ID` | *(empty)* | Instagram Business/Creator Account ID (not the username or Facebook Page ID). |
| `INSTAGRAM_ACCESS_TOKEN` | *(empty)* | Long-lived Meta User/Page Access Token with `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights` (or `instagram_business_manage_insights` for Instagram Login), `pages_show_list`, and `pages_read_engagement`. |
| `NOTIFICATION_WEBHOOK_URL` | *(empty)* | Optional Slack/Discord-compatible `https://` webhook URL for `JOB_READY`, `JOB_FAILED`, `PUBLISH_FAILED`, and token-expiry alerts (blank disables). |
| `NOTIFICATION_ALLOW_INSECURE_HTTP` | `false` | Opt-in to allow `http://` webhook URLs for local/Docker dev testing (keep `false` in production). |
| `NOTIFICATION_EXPIRY_CHECK_INTERVAL_MS` | `21600000` | Interval in ms (6h default) for `AccountExpiryMonitor` when `SCHEDULING_ENABLED=true`. |
| `NOTIFICATION_EXPIRY_COOLDOWN_HOURS` | `24` | Cooldown window in hours between repeated alerts for the same `(account, status, tokenExpiresAt)` (minimum `1`; lower values clamp to `1` with a warning). |

### Graph API Version Guidance

- Default is bumped from `v19.0` to **`https://graph.facebook.com/v25.0`** (released Feb 2026; Meta sunsets versions roughly every two years).
- Confirm your Meta App's active Graph API version in the Meta Developer Portal before going live; override `INSTAGRAM_API_URL` without rebuilding the service.
- If Meta returns HTTP `401`/`403` or an `OAuthException` (code `190` / expired session), `InstagramPublisherService` logs an actionable `WARN` telling you to refresh `INSTAGRAM_ACCESS_TOKEN`.

## Code Changes Summary

- **`InstagramProperties.java`**: Added `dryRun` (default `true`), `pollMaxAttempts` (default `10`), `pollIntervalMs` (default `1500`), and `DEFAULT_API_URL = "https://graph.facebook.com/v25.0"`.
- **`InstagramPublisherService.java`**:
  - Added strict `URI`-based HTTPS pre-flight validation (`validateHttpsImageUrls`).
  - Added `instagram.dry-run` short-circuit so `media_publish` is never invoked in dry-run mode.
  - Added child item container readiness polling alongside parent polling; removed silent exception swallowing and missing-status fallback.
  - Persists `instagramContainerId` immediately after carousel container creation via `JobRepository.save` so retries resume from the stored container ID instead of duplicating containers.
  - Added `warnIfTokenError` for OAuth/token-expiry diagnostics while preserving `HttpClientErrorException.TooManyRequests` propagation for Resilience4j `@Retry`.
- **`PublisherScheduler.java`**: Keeps dry-run jobs in `APPROVED` (never `PUBLISHED`) and emits a dry-run SSE event message.
- **`application.properties`, `docker-compose.yml`, `.env.example`**: Exposed `SCHEDULING_ENABLED`, `USE_CLOUDINARY`, `INSTAGRAM_API_URL`, `INSTAGRAM_DRY_RUN`, and Cloudinary/Instagram pass-through env vars. (`renderer` is enabled in Compose with a healthcheck; `auth-service` JWT wiring remains deferred.)

## Dry-Run Validation Workflow (Recommended First Step)

1. Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` plus Cloudinary credentials.
2. Set:
   ```properties
   SCHEDULING_ENABLED=true
   USE_CLOUDINARY=true
   INSTAGRAM_DRY_RUN=true
   ```
3. Generate and approve a carousel job, leaving `scheduledAt` blank or ~1 minute ahead.
4. Confirm logs print `[DRY RUN] Validated Instagram carousel payload ... Skipping Meta media_publish.` and the job stays `APPROVED` (never `PUBLISHED`) with valid `https://res.cloudinary.com/...` URLs.

## Switching to Live Unattended Publishing

1. Confirm your Instagram account is a **Business or Creator** account linked to a Facebook Page, and your long-lived `INSTAGRAM_ACCESS_TOKEN` is active.
2. Confirm the dry-run pass above succeeded with zero HTTPS or caption warnings.
3. Update local `.env`:
   ```properties
   SCHEDULING_ENABLED=true
   USE_CLOUDINARY=true
   INSTAGRAM_DRY_RUN=false
   INSTAGRAM_ACCOUNT_ID=<your_account_id>
   INSTAGRAM_ACCESS_TOKEN=<your_long_lived_token>
   ```
4. Restart `insta-api` and schedule an `APPROVED` job ~2 minutes in the future.
5. Verify the job transitions `APPROVED -> PUBLISHING -> PUBLISHED` unattended and persists a non-null `instagramMediaId`.
