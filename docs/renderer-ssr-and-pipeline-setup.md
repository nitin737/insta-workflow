# Renderer SSR Sidecar & Pipeline Enhancements Setup

This document details the high-level changes made to modernize `renderer` and `insta-api`.

## 1. Live React SSR Sidecar (`renderer`)
- **HTTP Server (`renderer/src/server.ts`)**: Exposes `GET /health` and `POST /render` on port `3001` (`PORT` env var).
- **Live Syntax Highlighting**: `Slide3.tsx` and `Slide5.tsx` now render real code snippets with `react-syntax-highlighter` at request time instead of baking Thymeleaf placeholders.
- **Theme Tokens (`renderer/src/themes.ts`)**: Maps `pillar` and `tone` (e.g., `Go Bites`, `Rust Systems`, `AI`, `DevOps`, `Java`) to CSS custom properties (`--color-primary`, `--color-tertiary`, `--color-neon-ai`, etc.).
- **SVG Architecture Diagrams (`renderer/src/templates/diagram/DiagramSlide.tsx`)**: Renders node-and-edge architecture diagrams as crisp inline SVGs.
- **Self-Contained Output**: Background images (`slide1-bg.jpg`, `other-slide-bg.jpg`) are inlined as base64 data URIs and all slides are rendered in a single HTML sheet (`#slide-1`..`#slide-N`).

## 2. `insta-api` Pipeline Upgrades
- **GitHub Live Grounding (`GitHubMetadataService`)**: Automatically fetches real-time stars, forks, watchers, license, latest release, and language breakdown from `api.github.com` when `topic` references `owner/repo`. Controlled by `app.github.grounding-enabled` and optional `GITHUB_TOKEN`.
- **Warm Browser Pool & Overflow QA (`RenderingService`)**: Reuses a persistent headless Chromium instance (`@PreDestroy` cleanup), calls the `renderer` SSR sidecar (with Thymeleaf fallback), and runs a Playwright DOM overflow check (`scrollHeight > clientHeight`) that auto-scales `--code-font-size` and `--body-font-scale` before screenshotting.
- **Async Jobs, Approval Gate & SSE (`GenerationController`, `GenerationService`, `JobEventService`)**:
  - `POST /api/v1/carousels` returns `202 Accepted` with `jobId` (use `?sync=true` for synchronous execution).
  - `GET /api/v1/carousels/{jobId}` returns job status, `imageUrls`, `caption`, `hashtags`, and `errorMessage`.
  - `GET /api/v1/carousels/{jobId}/events` streams real-time status transitions via Server-Sent Events (SSE).
  - `POST /api/v1/carousels/{jobId}/approve` moves a `COMPLETED` job to `APPROVED` (with optional `scheduledAt`) for `PublisherScheduler`.
- **Instagram Container Polling (`InstagramPublisherService`)**: Formats `caption` + `hashtags` and polls `/{containerId}?fields=status_code` until `FINISHED` before publishing.

## 3. Running Locally / Docker
```bash
# Start renderer SSR sidecar
cd renderer && npm install && npm run serve

# Or run full stack via Docker Compose
docker compose up --build
```
