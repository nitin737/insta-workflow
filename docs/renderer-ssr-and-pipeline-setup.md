# Renderer SSR Sidecar & Pipeline Enhancements Setup

This document details the high-level changes made to modernize `renderer` and `insta-api`.

## 1. Live React SSR Sidecar (`renderer`)
- **HTTP Server (`renderer/src/server.ts`)**: Exposes `GET /health` and `POST /render` on port `3001` (`PORT` env var).
- **Live SSR Shiki Syntax Highlighting (`@shikijs/transformers`)**: `Slide3.tsx`, `Slide5.tsx`, `StepCodeSlide.tsx`, and `BentoGridSlide.tsx` pre-highlight code snippets asynchronously via a cached Shiki singleton (`renderer/src/utils/shikiHighlighter.ts`, themes `vesper`, `github-dark`, `github-light`) supporting `[!code focus]`, `[!code ++]`/`[!code --]`, and optional CSS line numbers before synchronous `ReactDOMServer.renderToStaticMarkup`. Prism (`react-syntax-highlighter`) has been removed from `renderer/`.
- **Editorial Theme System (`renderer/src/themes.ts` + `obsidian-bento.css`)**: Three Brand Kit–selectable presets (`obsidian-bento`, `matte-dark`, `editorial-paper`) drive semantic CSS custom properties (`--surface-*`, `--ink-*`, `--border-hairline`, `--radius-*`, `--diagram-*`) with zero neon glow orbs or backdrop blur.
- **Layered SVG Architecture Diagrams (`renderer/src/templates/diagram/DiagramSlide.tsx` + `layout.ts`)**: Renders strict `LR` (default) or `TB` topological layered lanes with cycle safety, optional subsystem role icons (`db`, `cache`, `queue`, `api`, `client`), theme-aware SVG variables, and `18px–19px` edge labels above nodes.
- **Asymmetric Reference Bento Slide (`renderer/src/templates/bento-grid/BentoGridSlide.tsx`)**: Dedicated `BENTO_GRID` archetype with 2–3 asymmetric cells mixing `stat`, `checklist`, and `snippet` (`<= 10` lines).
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
