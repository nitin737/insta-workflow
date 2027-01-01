# Advanced Features & Integrations Setup

This document summarizes the advanced capabilities added across `renderer` and `insta-api`.

## 1. Autonomous Sourcing & Deep GitHub Grounding
- **`GitHubMetadataService`**: Fetches repo stats, top-4 contributor avatars (`/contributors?per_page=4`), and a README excerpt (`/readme`) to ground generated code snippets in real APIs.
- **`GitHubDiscoveryService` & `DiscoveryController`**: Exposes `POST /api/v1/discovery/trigger` (and optional scheduled discovery via `app.discovery.enabled=true`) to search trending repositories and auto-queue deduplicated carousel jobs.

## 2. AI Quality Guardrails
- **`CodeValidationService`**: Strips accidental markdown fences, checks bracket/brace/quote balance, and runs `gofmt` (when installed) on Go snippets before rendering.
- **`VisionQaService`**: Optional Gemini Vision inspection (`app.qa.vision-enabled=true`) supporting PNG and JPEG inputs across `1:1`, `4:5`, and `9:16` safe-zone prompts (`qaScore`, `qaNotes` on `Job`) with `SecretRedactor`-scrubbed replies/errors.

## 3. Next-Gen `renderer` Outputs & Studio UI
- **QR Code on Slide 5 & Contributor Avatars on Slide 1**: Generates scannable repository QR codes via `qrcode` and renders real contributor avatars.
- **LinkedIn PDF & Vertical Reel Formats**: `POST /render` supports `format: "pdf"` (`@page { size: 1080px 1080px }`) and `format: "reel"` (`1080×1920` animated stage). `RenderingService` exports `pdfUrl` via Playwright `page.pdf()`.
- **Review & Live-Edit Studio UI**: Served at `http://localhost:3001/studio` (`renderer/src/studio.html`) to inspect jobs, preview live renders, and approve/schedule posts.

## 4. Phase 4 Analytics, Webhooks & Crash Recovery
- **`AnalyticsService` & `AnalyticsController`**: Collects Instagram Insights (`views` mapped to the existing `impressions` column for Graph API v22+ compatibility, `reach`, `saved`, `shares`) into `post_insights` when `SCHEDULING_ENABLED=true` and `ANALYTICS_ENABLED=true` (or on demand via `POST /api/v1/analytics/collect`), computes weighted `engagementScore`, and exposes an epsilon-greedy pillar recommender (`GET /api/v1/analytics/recommended-pillar`).
- **`NotificationService` & `AccountExpiryMonitor`**: Posts Slack/Discord-compatible, recursively `SecretRedactor`-redacted webhooks (`app.notifications.webhook-url`; blank is a no-op) for `JOB_READY` (all 4 formats), `JOB_FAILED`, `PUBLISH_FAILED` (with `instagramMediaId` / `instagramContainerId` guidance), and `TOKEN_EXPIRING_SOON` / `TOKEN_EXPIRED` alerts (with configurable `NOTIFICATION_EXPIRY_CHECK_INTERVAL_MS` and `NOTIFICATION_EXPIRY_COOLDOWN_HOURS`, gated by `SCHEDULING_ENABLED=true`).
- **`JobRecoveryService`**: On application startup, recovers interrupted `PENDING`/`GENERATING`/`RENDERING` jobs to `FAILED`, recovers interrupted `PUBLISHING` jobs with a persisted `instagramMediaId` to `PUBLISHED`, and transitions remaining `PUBLISHING` jobs atomically to `PUBLISH_FAILED` preserving `instagramContainerId` and `resetContainer=false` retry guidance, dispatching failure webhooks asynchronously.
