# Advanced Features & Integrations Setup

This document summarizes the advanced capabilities added across `renderer` and `insta-api`.

## 1. Autonomous Sourcing & Deep GitHub Grounding
- **`GitHubMetadataService`**: Fetches repo stats, top-4 contributor avatars (`/contributors?per_page=4`), and a README excerpt (`/readme`) to ground generated code snippets in real APIs.
- **`GitHubDiscoveryService` & `DiscoveryController`**: Exposes `POST /api/v1/discovery/trigger` (and optional scheduled discovery via `app.discovery.enabled=true`) to search trending repositories and auto-queue deduplicated carousel jobs.

## 2. AI Quality Guardrails
- **`CodeValidationService`**: Strips accidental markdown fences, checks bracket/brace/quote balance, and runs `gofmt` (when installed) on Go snippets before rendering.
- **`VisionQaService`**: Optional Gemini Vision inspection (`app.qa.vision-enabled=true`) that scores rendered slides (`qaScore`, `qaNotes` on `Job`).

## 3. Next-Gen `renderer` Outputs & Studio UI
- **QR Code on Slide 5 & Contributor Avatars on Slide 1**: Generates scannable repository QR codes via `qrcode` and renders real contributor avatars.
- **LinkedIn PDF & Vertical Reel Formats**: `POST /render` supports `format: "pdf"` (`@page { size: 1080px 1080px }`) and `format: "reel"` (`1080×1920` animated stage). `RenderingService` exports `pdfUrl` via Playwright `page.pdf()`.
- **Review & Live-Edit Studio UI**: Served at `http://localhost:3001/studio` (`renderer/src/studio.html`) to inspect jobs, preview live renders, and approve/schedule posts.

## 4. Phase 4 Analytics, Webhooks & Crash Recovery
- **`AnalyticsService` & `AnalyticsController`**: Collects Instagram Insights (`impressions`, `reach`, `saved`, `shares`) into `post_insights`, computes weighted `engagementScore`, and exposes an epsilon-greedy pillar recommender (`GET /api/v1/analytics/recommended-pillar`).
- **`NotificationService`**: Posts Slack/Discord-compatible webhooks (`app.notifications.webhook-url`) when a job reaches `COMPLETED`.
- **`JobRecoveryService`**: Marks interrupted in-flight jobs as `FAILED` on application startup so no job stays orphaned.
