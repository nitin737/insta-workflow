---
type: initiative
title: "Carousel Maker UI — Full MVP Studio & Workflow"
okrs: ["OKR-1", "OKR-2", "OKR-3", "OKR-4", "OKR-5", "OKR-6"]
sources:
  - docs/specs/automation_spec.md
  - docs/specs/TODO.md
  - carousel-maker-ui/src/types/carousel.ts
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - _bmad-output/epic-carousel-studio-upgrades/epic-carousel-studio-upgrades.md
  - _bmad-output/epic-instagram-publishing/epic-instagram-publishing.md
companions:
  - carousel-maker-ui/DESIGN.md
risk: medium
---

# Carousel Maker UI — Full MVP Studio & Workflow

## Description

Expand `carousel-maker-ui` from a single-draft editor and basic queue into a complete end-to-end Instagram carousel workspace covering six major MVP capabilities: saved drafts library, reusable brand kits, variable-length deck composer, live backend job pipeline & SSE review (building on `epic-instagram-publishing`), content calendar & scheduling views (building on `/queue`), and topic discovery & analytics dashboard wired to `insta-api`.

## Outcome

Creators can save and manage multiple branded carousels of any supported layout length, run and review live AI generation/render jobs, schedule posts on a calendar, and pick new topics using real engagement data inside `carousel-maker-ui`.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Persisted carousel drafts usable without overwriting active work | `1` draft per route in `localStorage` | Save/reopen/delete multiple named drafts locally | Search, duplicate, and metadata (topic, pillar, tone, ratio) across `/` and `/auto` | Zero data loss across reloads and preset switches (verified by unit + browser tests) | Automated tests + live browser reload check | E01 (`epic-saved-drafts-library`) |
| OKR-2 | Backend generation/review workflow coverage in `carousel-maker-ui` | `/queue` lists/approves/publishes/retries; no async trigger, SSE stream, or QA view | Trigger `POST /api/v1/carousels` and display live SSE job status | Show `qaScore`, `qaNotes`, `pdfUrl`, and error details in `/queue` | One-click reopen of job `carouselJson` in Studio as an editable draft | Unit tests + live API/SSE check | E04 (`epic-job-pipeline-sse-review`) |
| OKR-3 | Content scheduling visibility beyond flat job list | Flat `/queue` list (capped at top 20 recent jobs) with `datetime-local` input on `COMPLETED` only | Status-grouped/filtered queue (`Awaiting`, `Approved`, derived `Scheduled`, `Published`, `Failed`) | Month/week calendar view displaying scheduled and published jobs | In-calendar rescheduling wired to `POST /api/v1/carousels/{jobId}/approve` | Unit tests + live browser check | E05 (`epic-content-calendar-views`) |
| OKR-4 | Supported carousel slide count and polymorphic layout editing | Fixed 5-slide schema (`Slide1`–`Slide5`) | Add/remove/duplicate/reorder variable-length slides | All 6 `SlideBlock` types (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) editable & previewed | Full ZIP/PDF/PNG export + backwards compatibility for legacy `slide1`–`slide5` JSON | Unit tests + export dimension checks | E03 (`epic-variable-deck-composer`) |
| OKR-5 | Reusable brand kit profiles applied across slides & exports | Single handle string + 5 header theme options | Create/edit/select/delete named brand kits with handle, accent, font, background | Apply brand kit across preview and exported PNG/ZIP/PDF on `/` and `/auto` | Default brand kit attached per saved draft with zero `DESIGN.md` token breakage | Unit tests + visual export check | E02 (`epic-reusable-brand-kits`) |
| OKR-6 | Discovery & analytics loop surfaced in `carousel-maker-ui` | `0` UI integration with `/api/v1/discovery` or `/api/v1/analytics`; no tone breakdown or discovery preview endpoint | View `GET /api/v1/analytics/summary` (`totalSamples`, `avgEngagementByPillar`, `avgEngagementByTone`, `recommendedPillar`) with CORS enabled | Preview candidates via `GET /api/v1/discovery/preview` without queueing and trigger `POST /api/v1/discovery/trigger` (`202 Accepted`) with navigation to `/queue` | Pre-fill Auto-Generate (`/auto`) with the recommended pillar or a previewed repo without overwriting unsaved edits | Backend controller/service tests + UI unit/smoke checks | E06 (`epic-discovery-analytics-dashboard`) |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | **Saved Drafts & Carousel Library** — Create, save, name, search, duplicate, reopen, and delete multiple carousel drafts (preserving topic, pillar, tone, aspect ratio, and updated timestamp) without overwriting work. | E01 (`epic-saved-drafts-library`) | OKR-1 |
| CAP-2 | **Backend Job Pipeline & SSE Review (Delta)** — Extend `/queue` (beyond `epic-instagram-publishing`) to trigger async `POST /api/v1/carousels` jobs, stream live SSE status (`/{jobId}/events`), inspect `qaScore`/`qaNotes`/`pdfUrl`, and reopen `carouselJson` in Studio. | E04 (`epic-job-pipeline-sse-review`) | OKR-2 |
| CAP-3 | **Content Calendar & Scheduling Views (Delta)** — Extend `/queue` (beyond per-row `scheduledAt` approval) with status filtering/grouping (deriving `Scheduled` client-side as `APPROVED` with `scheduledAt != null`), a calendar/timeline view, and rescheduling via `approveJob`. | E05 (`epic-content-calendar-views`) | OKR-3 |
| CAP-4 | **Variable-Length Deck & Layout Composer** — Edit, add, remove, duplicate, reorder, preview, and export variable-length carousels using `insta-api`'s 6 polymorphic `SlideBlock` types while keeping legacy 5-slide JSON backwards-compatible. | E03 (`epic-variable-deck-composer`) | OKR-4 |
| CAP-5 | **Reusable Brand Kits** — Manage named brand profiles (handle, avatar/logo, accent color palette, typography, background style/image, default CTA footer) and apply them consistently across preview and exports. | E02 (`epic-reusable-brand-kits`) | OKR-5 |
| CAP-6 | **Topic Discovery & Performance Analytics Dashboard** — Surface `GET /api/v1/discovery/preview` (preview-only candidate repos), `POST /api/v1/discovery/trigger` (queues async jobs immediately), `GET /api/v1/analytics/summary` (pillar + tone averages + recommended pillar), and `GET /api/v1/analytics/recommended-pillar` inside `carousel-maker-ui` (`/insights`, with backend CORS enabled). | E06 (`epic-discovery-analytics-dashboard`) | OKR-6 |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-3 — No duplicate publishing scope:** Epics in this initiative shall reuse `epic-instagram-publishing`'s `/queue` job list, approve, publish-now, retry, and `/api/v1/carousels/upload` flows rather than re-implementing them.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Done when

- Creators can save, search, duplicate, reopen, and delete multiple named drafts with zero loss across reloads (`OKR-1`, `INV-1`, `INV-5`).
- Named brand kits apply consistently across slide previews and PNG/ZIP/PDF exports (`OKR-5`, `INV-2`).
- Variable-length decks using `SlideBlock` layouts (and legacy 5-slide JSON) compose, reorder, preview, and export cleanly (`OKR-4`, `INV-1`, `INV-2`).
- `/queue` triggers async generation jobs, streams live SSE progress, surfaces `qaScore`/`qaNotes`/`pdfUrl`, reopens `carouselJson` in Studio, and provides filtered calendar/timeline scheduling views (`OKR-2`, `OKR-3`, `INV-3`).
- Discovery and analytics views call `insta-api` cleanly with CORS enabled and feed recommended pillars/repos into Auto-Generate (`OKR-6`, `INV-5`).
- All affected service checks (`node --test`, `tsc --noEmit`, `oxlint`, `vite build`, and `./gradlew.bat test` where `insta-api` changes) exit `0`.

## Boundaries

- Non-goal: `auth-service` JWT/RBAC resource-server wiring and multi-tenant workspace login UI (separate epic/initiative).
- Non-goal: Real-time multiplayer/collaborative editing.
- Non-goal: Re-implementing already-built `epic-carousel-studio-upgrades` features (ZIP/PDF export, `4:5` portrait mode, tabbed 5-slide form editor) or `epic-instagram-publishing` features (hardened publisher, `publish-now`, `retry`, base `/queue` UI, direct Studio PNG upload).
- Non-goal: Reels, Stories, or multi-account Instagram switching.
- Touch point: `insta-api` `GenerationController` / `GenerationService` (`POST /api/v1/carousels`, `GET /api/v1/carousels/{jobId}/events`) — consumed by E04; owner: `epic-job-pipeline-sse-review`.
- Touch point: `insta-api` `DiscoveryController` and `AnalyticsController` — require CORS enablement for browser access and consumed by E06; owner: `epic-discovery-analytics-dashboard`.
- Touch point: `insta-api` `SlideBlock` sealed interface — schema reference for E03; owner: `epic-variable-deck-composer`.
- Touch point: `carousel-maker-ui/src/AppRouter.tsx` — shared navigation extended sequentially across E04–E06; owner: `epic-job-pipeline-sse-review` (earliest owner).
- Touch point: `carousel-maker-ui/src/services/instaApi.ts` — shared API client extended sequentially across E04–E06; owner: `epic-job-pipeline-sse-review` (earliest owner).

## References

- spec — `docs/specs/automation_spec.md`, sections 2 and 3
- spec — `docs/specs/TODO.md`, Phase 3 and Phase 4
- epic — `_bmad-output/epic-carousel-studio-upgrades/epic-carousel-studio-upgrades.md` (completed baseline)
- epic — `_bmad-output/epic-instagram-publishing/epic-instagram-publishing.md` (done — baseline for CAP-2 and CAP-3)
- design — `carousel-maker-ui/DESIGN.md`
- code — `carousel-maker-ui/src/AppRouter.tsx`
- code — `carousel-maker-ui/src/pages/QueuePage.tsx`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/entity/JobStatus.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java`

## Notes

- Decision: 2026-12-25 — User asked to add all 6 major MVP features to the plan; Features 2 (`CAP-2`) and 3 (`CAP-3`) are scoped to the unbuilt delta beyond `epic-instagram-publishing` (Stories 1–4, now `done`).
- Decision: 2026-12-25 — Drafts (`E01` / `CAP-1`) and Brand Kits (`E02` / `CAP-5`) persist browser-local only (`localStorage` or `IndexedDB`) for this MVP; no PostgreSQL sync endpoints in `insta-api`.
- Decision: 2026-12-25 — Run Sally (`bmad-agent-ux-designer`) for UI mockups before refining/slicing `E02` (*Brand Kits*), `E03` (*Variable Deck Composer*), and `E05` (*Content Calendar Views*).
- Decision: 2026-12-25 — Sally's combined interactive HTML prototype (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html`) approved as-is for `E02`, `E03`, and `E05`; studio-shell tokens folded into `carousel-maker-ui/DESIGN.md` (`0.2.0-alpha`).
- Decision: 2026-12-25 — `E05` will support **month/date-range pagination** (adding a range query on `GET /api/v1/carousels?from=...&to=...` to lift the top-20 cap) when refined and built.
- Decision: 2026-12-25 — Approved all 6 thin epics (`E01`–`E06`) in build order with the drafted Passable/Good/Excellent OKR bands.
- Decision: 2026-12-25 — Closed `epic-instagram-publishing` as `done` (`4/4` stories done, traceability clean; Stories 3 & 4 owner-verified live; HTTP `429` `@Retry` backoff, HTTP `400` no-retry, and oversized-multipart servlet boundaries verified via `PublishingAndUploadBoundaryE2eTests`, `53/53` `insta-api` tests passing).
- Assumption: `DiscoveryController` and `AnalyticsController` will add `@CrossOrigin(origins = "*")` (matching `GenerationController`) so `carousel-maker-ui` can call them directly from ports `3000`/`5173`.
- Decision: 2026-12-26 — Settled E06 open question with **Option B**: expand `AnalyticsSummary` with `avgEngagementByTone` and add preview-only `GET /api/v1/discovery/preview` alongside wildcard CORS and `/insights` UI integration.
- Decision: 2026-12-26 — Closed out `E05`, `E06`, and `initiative-carousel-studio-mvp` as `done` after merging `feat/epic-5-content-calendar-views` (`67e30d2`) and `feat/epic-6-discovery-analytics-dashboard` (`81226a1`) into `main` and pushing to `origin/main` (`166/166` `carousel-maker-ui` tests, `tsc`, `oxlint`, `vite build`, and `insta-api` `.\gradlew.bat test` green). All 6 epics (`E01`–`E06`) are merged; live Playwright dry-run E2E checks for `/queue` (E05) and `/insights` (E06) were subsequently verified in `43320fb` (only offline error-banner simulation remains unverified).
- Decision: 2026-12-26 — Flipped the 8 `E01`–`E04` story result files from `status: built` to `status: done` (`12/12` initiative stories `done` in `tickets.py status`), leaving documented deferred notes intact (`SlideStripBar` not mounted on `/#/auto`, `useInstaApiStatus` polling `GET /api/v1/carousels`).
- Note (post-closeout delta 2026-12-26): Commit `05c6044` superseded the 2026-12-25 browser-local-only decision by adding single-tenant PostgreSQL sync endpoints (`DraftController` `/api/v1/drafts`, `BrandKitController` `/api/v1/brand-kits`, `DEFAULT_TENANT_ID = 1L`) with offline-first IndexedDB merge sync (`workspaceSync.ts`), as documented in `docs/specs/automation_spec.md`.
- Note (code check 2026-12-25): `DiscoveryController.java` and `AnalyticsController.java` lack `@CrossOrigin(origins = "*")`, unlike `GenerationController.java`. `AnalyticsService.AnalyticsSummary` exposes `(totalSamples, avgEngagementByPillar, recommendedPillar)` only (no tone breakdown yet; `PostInsight.java` already persists `tone`). `JobStatus.java` has no `SCHEDULED` enum (derived client-side as `APPROVED` with `scheduledAt != null`). `GenerationService.listRecentJobs()` returns top 20 jobs only. `docs/specs/TODO.md` Phase 3 is checked `[x]` (live proof logged), and `epic-instagram-publishing` Stories 1–4 are now `done`.
