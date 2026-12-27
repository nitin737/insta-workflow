---
title: "Carousel Studio v2 — Multi-Account Dynamic Content Platform"
template: prd
version: 1.5.0
status: final
created: "2026-12-26"
updated: "2026-12-27"
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - docs/specs/automation_spec.md
  - docs/tech-debt/dynamic-schema-generation.md
  - docs/auth-service-setup.md
  - carousel-maker-ui/DESIGN.md
  - insta-api/src/main/java/com/instaworkflow/api/dto/CarouselData.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - insta-api/src/main/resources/prompts/carousel-generation-prompt.st
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java
  - insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java
  - insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java
  - renderer/package.json
---

# Carousel Studio v2 — Multi-Account Dynamic Content Platform

## Table of Contents

- [Problem and users](#problem-and-users) — Product context, solo operator scope, and future creator product horizon.
- [OKRs](#okrs) — Outcome bands (`OKR-1`–`OKR-4`) and counter-metrics.
- [Scope and non-goals](#scope-and-non-goals) — In now, later, never, and existing-product impact table.
- [Invariants](#invariants) — Binary cross-epic EARS guardrails (`INV-1`–`INV-7`).
- [Shared nouns and seams](#shared-nouns-and-seams) — Core domain nouns, relationships, external seams, and diagrams.
- [Journeys](#journeys) — End-to-end flows (`UJ-1`–`UJ-3`) across dynamic decks, multi-account routing, and media formats.
- [Capabilities Matrix](#capabilities-matrix) — Durable `CAP-N` mapping to shippable `E01`–`E04` epics and `OKR-N` targets.
- [Epic map](#epic-map) — Confirmed 4-epic split, build order, and parked single-epic notes.
- [Deferred decisions and risks](#deferred-decisions-and-risks) — Open questions (`OQ-1`–`OQ-5`) and initiative-level risks.
- [Assumptions](#assumptions) — Defaulted thresholds and decisions approved under blanket review.

## Problem and users

Audience: solo product owner, architects, and coding agents implementing `E01`–`E04` on top of [initiative-carousel-studio-mvp.md](../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md) (`12/12` stories done) and [automation_spec.md](../../docs/specs/automation_spec.md).

- **The problem:** Carousel Studio MVP proved end-to-end generation, rendering, scheduling, and insights, but three limits block day-to-day multi-brand Instagram publishing:
  1. [carousel-generation-prompt.st](../../insta-api/src/main/resources/prompts/carousel-generation-prompt.st) locks AI output to a 5-slide GitHub-repo-card schema (`slide1`–`slide5`) even though [SlideBlock.java](../../insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java) and [RenderingService.java](../../insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java) already support variable-length polymorphic slides.
  2. [InstagramProperties.java](../../insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java) binds publishing and analytics to one global Instagram account and token, so running multiple niche brands requires swapping environment variables.
  3. The studio and publishing pipeline output static carousels only, leaving single-image feed posts, `9:16` Stories, and Reels outside the tool.
- **Who it serves now:** The solo operator running multiple niche Instagram accounts and brands from one Studio workspace, proving a workflow that can evolve into a creator product later.
- **Non-users for now:** External creators, multi-seat agencies, and client-approval stakeholders (deferred until multi-tenant auth lands in a future initiative).
- **Future product readiness:** `Job` and `BrandKitEntity` already include indexed `tenant_id` columns; keeping new v2 tables and APIs `tenant_id`-aware keeps future multi-user onboarding cheap without building SaaS auth here.

## OKRs

**Objective:** Turn Carousel Studio into a multi-account, multi-format Instagram creation and publishing tool where a solo creator goes from topic to published post across accounts without leaving the workspace.

Judge: Solo operator (product owner) evaluating live dry-run and real-account publishing flows.

| ID | Measure | Baseline | Passable (floor to ship) | Good (target) | Excellent (stretch) | How measured & when read | Owning epics |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **OKR-1** — Non-repo dynamic deck output | AI-generated `SlideBlock` decks (tutorials, comparisons, diagrams, listicles) that render, trim in `/auto`, and export without manual JSON edits | `0` (prompt locked to 5-slide GitHub repo format) | `>= 3` non-repo deck types generating valid variable-length `slides[]` (3–10 slides), editable via `SlideStripBar` on `/#/auto` | `>= 4` deck types passing automatic `QA >= 80` and zero overflow on `>= 80%` of test prompts | Mixes `DIAGRAM` + `CODE_DIFF` + narrative blocks automatically from a single brief with 1-click deck-length selector | Batch prompt suite + live `/#/auto` smoke check at `E01` close | `E01` |
| **OKR-2** — Multi-account publish isolation | Brand Kits publishing to distinct Instagram accounts with isolated schedules and insights | `1` global env account (`InstagramProperties`) | `>= 2` Brand Kits routed to distinct IG accounts (dry-run or live) with `0` cross-account misroutes | Per-account schedule filtering in `/queue` and per-account breakdown in `/insights` with automatic token-expiry alert | Add or rotate a new IG account connection from Studio with zero server restart | Automated isolation tests + live 2-account dry-run/publish check at `E02` close | `E02` |
| **OKR-3** — Static format expansion | Non-carousel static Instagram formats created, previewed, exported, and published through the pipeline | `0` (`CAROUSEL` only) | Single-image (`1:1` / `4:5`) and `9:16` Story formats both generated fresh and repurposed from an existing deck | Both formats publish end-to-end via Meta Graph API (dry-run verified; `>= 1` live post per format) | One-click "Repurpose deck → Story teaser + Feed single" batch queued from Studio | Unit/contract tests + live dry-run & Meta container check at `E03` close | `E03` |
| **OKR-4** — Reels video delivery | End-to-end Reel generation (fresh + animated from deck), preview, and publishing | `0` (no video dependencies in `renderer`) | `>= 1` valid H.264/AAC MP4 (`9:16`, Meta-compliant duration) produced from both a fresh prompt and an existing deck, passing dry-run container validation | `>= 1` unattended live Reel published via Graph API with audio/brand-kit outro and zero manual re-encoding | Render p95 `< 90s` per 15–30s Reel with preview scrubbing inside Studio | Video spec probe (`ffprobe`) + live dry-run/publish test at `E04` close | `E04` |

### Counter-metrics

| Counter-metric | Keeps honest | Floor / Guardrail |
| --- | --- | --- |
| Legacy 5-slide carousel regression failures | `OKR-1`, `OKR-3`, `OKR-4` | `0` broken existing presets, `1:1`/`4:5` exports, or legacy `slide1`–`slide5` JSON payloads (`INV-6`). |
| Cross-account publish or insight bleed | `OKR-2` | `0` jobs published or insights attributed to the wrong Instagram account (`INV-4`). |
| Render/publish retry failure rate | `OKR-4` | `<= 10%` terminal `PUBLISH_FAILED` rate across 10 consecutive Reel dry-run/live runs before marking `E04` Good. |

## Scope and non-goals

- **In now (confirmed):**
  - **Dynamic AI deck formats (`E01`):** Variable-length non-repo `SlideBlock` generation (tutorials, comparisons, diagram explainers, listicles) plus `SlideStripBar` mounted on `/#/auto`.
  - **Multi-account publishing & Brand Kit routing (`E02`):** Bind each Brand Kit to its own Instagram account ID, credentials, schedule, and analytics stream.
  - **Single-image & Story formats (`E03`):** Fresh generation and repurposing from existing carousel decks (`1:1`/`4:5` single-image feed, `9:16` Story).
  - **Reels video pipeline (`E04`):** Video rendering sidecar/worker producing Meta-compliant MP4 Reels both from scratch and animated from an existing carousel deck.
- **Later (out of scope for now — revisit trigger in parentheses):**
  - **External creators, multi-seat agencies & SaaS auth** — brings back `auth-service` JWT resource-server wiring, login UI, workspace RBAC, and tenant isolation when opening the app beyond solo operation.
  - **Cross-platform publishing** (LinkedIn, X/Twitter, YouTube Shorts, TikTok) — revisit once Instagram multi-format publishing hits Good across `OKR-1`–`OKR-4`.
  - **AI voiceover cloning / avatar presenters** — revisit after text/motion Reels (`E04`) prove engagement lift.
- **Never (hard boundaries for this initiative):**
  - Paid ad boosting or Meta Ads Manager integration.
  - Direct DM automation or comment auto-replies.
  - Real-time multiplayer editing inside Studio.

### Existing-product change map

| Area | Stays as is | Changes | Added | Must not change |
| --- | --- | --- | --- | --- |
| `carousel-maker-ui` | Routes `/`, `/auto`, `/queue`, `/insights`; IndexedDB + Postgres sync; `DESIGN.md` tokens | `/auto` adds format/deck-type picker + `SlideStripBar`; Brand Kits gain IG account link; `/queue` & `/insights` gain account & format filters | Single-image, Story (`9:16`), and Reel preview/repurpose actions | Existing draft/brand-kit recovery (MVP `INV-5`) and chrome-free exports (MVP `INV-2`) |
| `insta-api` | Existing `/api/v1/carousels`, `/discovery`, `/analytics`, `/drafts`, `/brand-kits` contracts (additive fields only) | `carousel-generation-prompt.st` expands to a format/deck-type prompt family; `Job` gains account/format metadata; `InstagramPublisherService` resolves credentials per job | `InstagramAccount` registry + encrypted/env-ref credential storage; single/Story/Reel Graph API container flows; repurpose job action | Legacy `slide1`–`slide5` JSON compatibility; `INSTAGRAM_DRY_RUN=true` default safety; `tenant_id` column indexing |
| `renderer` | React SSR HTML/SVG sidecar (`POST /render`) + Prism highlighting + Tailwind | Aspect-ratio presets expanded to include `9:16` (`1080×1920`) Story/Reel frames | Separate video rendering worker/sidecar for MP4 Reels (leaves HTML SSR lightweight) | Existing `1080×1080` and `1080×1350` slide rendering fidelity |
| `auth-service` | Existing standalone service (`:8083`) | No changes in this initiative | None | Do not couple `insta-api` startup to `auth-service` during v2 |

## Invariants

Inherited from [initiative-carousel-studio-mvp.md](../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md#invariants) by handle and ID:
- **Existing Studio & API compatibility (MVP `INV-1`)** — keep existing routes, legacy 5-slide JSON, `1:1`/`4:5` export behavior, and endpoint contracts backwards-compatible (new v2 fields are additive).
- **Export fidelity (MVP `INV-2`)** — exported PNG, ZIP, PDF, Story, and Reel frames exclude editor chrome, drag handles, and overflow badges.
- **Graceful backend degradation (MVP `INV-5`)** — backend or render errors never discard local drafts or Brand Kits.

New v2 binary invariants:

- **INV-1 — Secret storage:** `insta-api` shall store Instagram account access tokens encrypted at rest or resolved from named server environment variables.
- **INV-2 — Secret redaction:** `insta-api` shall omit raw Instagram access tokens from every API response, error payload, and log entry.
- **INV-3 — Browser credential boundary:** `carousel-maker-ui` shall never persist Instagram access tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, or client bundles.
- **INV-4 — Account-routed publishing:** IF a `Job` references a `BrandKit` or `InstagramAccount`, THEN `InstagramPublisherService` shall execute publishing and insight fetches solely with that account's credentials, recording `PUBLISH_FAILED` when credentials are unavailable instead of falling back to a global account.
- **INV-5 — Dry-run safety across formats:** WHILE `INSTAGRAM_DRY_RUN=true`, `InstagramPublisherService` shall validate media URLs, format dimensions, codecs, and container payloads without calling Meta's `media_publish` endpoint for any format (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`).
- **INV-6 — Legacy carousel preservation:** WHEN a request omits `mediaFormat` or `deckFormat`, `insta-api` shall default to `CAROUSEL` and legacy 5-slide compatible behavior.
- **INV-7 — Future tenant readiness:** `insta-api` shall persist `tenant_id` on every new v2 entity (`instagram_accounts` and extended `jobs` rows).

## Shared nouns and seams

| Noun | Definition | Major states / values | System of record |
| --- | --- | --- | --- |
| **BrandKit** | Reusable visual identity (handle, palette, fonts, bg, CTA footer) optionally bound to one `InstagramAccount` | `default`, `custom`, `linked` / `unlinked` | `insta-api` (`brand_kits`) + `carousel-maker-ui` (`IndexedDB` offline-first cache) |
| **InstagramAccount** | Connected Meta IG Business/Creator account profile (`igUserId`, handle, credential reference/encrypted token, token expiry) | `ACTIVE`, `EXPIRING_SOON`, `EXPIRED`, `DISCONNECTED` | `insta-api` (`instagram_accounts`, new) |
| **MediaFormat** | Publishable Instagram post format carried on every `Job` and draft | `CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL` | `insta-api` (`Job.mediaFormat`) + `carousel-maker-ui` |
| **DeckFormat** | AI generation blueprint driving variable-length `SlideBlock` output | `REPO_CARD_LEGACY`, `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE` | `insta-api` prompt registry + `carousel-maker-ui` |
| **SlideBlock** | Polymorphic slide union (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`) | `1..N` ordered blocks (`1..10` for IG carousel upload) | `insta-api` DTO + `carousel-maker-ui` / `renderer` |
| **Job** | Persisted generation, render, repurpose, approval, and publish unit carrying `tenantId`, `brandKitId`, `instagramAccountId`, `mediaFormat`, and optional `sourceJobId` | `PENDING` → `GENERATING` → `RENDERING` → `COMPLETED` → `APPROVED` → `PUBLISHING` → `PUBLISHED` / `FAILED` / `PUBLISH_FAILED` | `insta-api` (`jobs`) |
| **PostInsight** | Captured Meta Graph API engagement snapshot linked to a `Job` and `InstagramAccount` | Append-only time-stamped metric row | `insta-api` (`post_insights`) |

```mermaid
erDiagram
    INSTAGRAM_ACCOUNT ||--o{ BRAND_KIT : "routes publishing for"
    BRAND_KIT ||--o{ JOB : "styles & binds"
    INSTAGRAM_ACCOUNT ||--o{ JOB : "publishes to"
    JOB ||--o{ JOB : "repurposed via sourceJobId"
    JOB ||--o{ POST_INSIGHT : "tracks metrics"
    INSTAGRAM_ACCOUNT ||--o{ POST_INSIGHT : "scopes analytics"
```

### External seams

| Seam | Crosses boundary | Owner / constraint |
| --- | --- | --- |
| **Meta Graph API (v25.0+)** | Image/Carousel/Story/Reel container creation, polling, `media_publish`, Insights API | Meta (rate limits, token expiry, public HTTPS media URLs, Reel MP4 spec) |
| **Cloudinary (or public HTTPS object storage)** | Uploaded PNGs (`1:1`, `4:5`, `9:16`) and MP4 Reels | Storage provider (file-size caps, video upload/delivery URLs) |
| **Gemini / Spring AI `ChatModel`** | Structured `SlideBlock[]`, caption/hashtag, and Reel script prompts | LLM provider (output schema compliance, token latency) |
| **Static SSR `renderer` (`:3001`)** | HTML/SVG rendering for `1:1`, `4:5`, and `9:16` frames | Internal service (`renderer/`) |
| **Video rendering worker (new, `E04`)** | Frame sequence + motion/audio spec → H.264/AAC MP4 + cover thumbnail | Internal new service/sidecar (decoupled from `:3001` HTML SSR) |

```mermaid
flowchart LR
    UI["carousel-maker-ui (Studio / Auto / Queue / Insights)"] --> API["insta-api (Orchestrator & Scheduler)"]
    API --> LLM["Gemini / Spring AI"]
    API --> SSR["renderer (:3001 HTML/SVG SSR)"]
    API --> VID["video-renderer (new E04 MP4 sidecar)"]
    API --> CDN["Cloudinary / HTTPS Object Storage"]
    API --> IG["Meta Graph API (per-account token)"]
    API --> DB["PostgreSQL (jobs, brand_kits, instagram_accounts, post_insights)"]
```

## Journeys

- **UJ-1 — Generate & refine a non-repo dynamic deck (`E01`):** Solo creator opens `/#/auto`, picks a `DeckFormat` (e.g., `TUTORIAL` or `DIAGRAM_EXPLAINER`) and target slide count (e.g., 7 slides) instead of a GitHub repo, generates polymorphic `SlideBlock[]` slides, trims/reorders with `SlideStripBar`, and exports or queues the deck.
- **UJ-2 — Route & publish across multiple niche accounts (`E02`):** Operator connects two Instagram accounts, binds Brand Kit A to Account A and Brand Kit B to Account B, schedules a post for each from Studio/Queue, verifies isolated schedules in `/queue` and isolated metrics in `/insights`, and receives an explicit expiry/error alert if one token expires without affecting the other account.
- **UJ-3 — Create or repurpose a post as Single-Image, Story, or Reel (`E03`, `E04`):** From either a fresh topic prompt in `/#/auto` or an existing completed carousel in Studio/`/queue`, the operator chooses `SINGLE_IMAGE`, `STORY` (`9:16`), or `REEL` (`9:16` MP4), previews the rendered output, approves in `/queue`, and publishes to the Brand Kit's linked Instagram account.

```mermaid
flowchart TD
    S["Start: Topic brief or existing Carousel Job"] --> F{"Choose Format"}
    F -->|CAROUSEL| E1["E01: Generate SlideBlock deck + trim via SlideStripBar"]
    F -->|SINGLE_IMAGE / STORY| E3["E03: Render 1:1, 4:5, or 9:16 static frame"]
    F -->|REEL| E4["E04: Script/animate & render 9:16 H.264/AAC MP4"]
    E1 -->|"optional repurpose"| E3
    E1 -->|"optional repurpose"| E4
    E1 --> E2["E02: Route via BrandKit -> InstagramAccount"]
    E3 --> E2
    E4 --> E2
    E2 --> P["Approve in /queue -> Publish via Meta Graph API -> Scoped /insights"]
```

## Capabilities Matrix

| ID | Capability | Owning Epics | OKRs Moved |
| --- | --- | --- | --- |
| **CAP-1** | Dynamic non-repo AI deck generation (`SlideBlock[]`, variable length, `/#/auto` `SlideStripBar`) | `E01` | `OKR-1` |
| **CAP-2** | Multi-account Instagram connection, Brand Kit routing, isolated schedules & analytics | `E02` | `OKR-2` |
| **CAP-3** | Static format expansion (`SINGLE_IMAGE`, `9:16` `STORY`, fresh + repurposed from deck) | `E03` | `OKR-3` |
| **CAP-4** | Reels video pipeline (fresh + animated from deck, MP4 render, preview, Meta publish) | `E04` | `OKR-4` |

## Epic map

Build order: `E01` → `E02` → `E03` → `E04` (`E01` and `E02` can parallelize only if `Job` schema migrations and `AutoGeneratorPage.tsx` edits are coordinated).

### E01: Dynamic AI Deck Formats
- **Owns:** `CAP-1` | **Moves:** `OKR-1` | **Needs:** None (builds directly on closed MVP `SlideBlock` schema and `RenderingService`).
- Delivers variable-length non-repo AI generation (`TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`) directly into `slides: SlideBlock[]`, plus `SlideStripBar` mounted on `/#/auto`.
- Done check: At least 3 non-repo deck types generate 3–10 valid `SlideBlock` slides, trim/reorder in `/#/auto`, and export/queue without breaking legacy 5-slide GitHub repo decks.
- `Saved for this epic:`
  - Mount `SlideStripBar` on `/#/auto` (`AutoGeneratorPage.tsx`) so generated variable-length decks can be trimmed/reordered before queueing (carried from E03 MVP deferred note).
  - Align `GenerationService` with `app.render.export-pdf` (noted in [automation_spec.md](../../docs/specs/automation_spec.md)) if touched during pipeline edits.

### E02: Multi-Account Publishing & Brand Kit Routing
- **Owns:** `CAP-2` | **Moves:** `OKR-2` | **Needs:** None (`BrandKitEntity` and `Job` already have `tenant_id`).
- Delivers `InstagramAccount` registry with safe credential storage (`INV-1`–`INV-3`), Brand Kit-to-account binding, account-scoped publishing/retry/insights (`INV-4`), and account filters in `/queue` and `/insights`.
- Done check: Two Brand Kits linked to two separate IG accounts publish, schedule, fail independently, and display isolated analytics with zero cross-account misroutes.
- `Saved for this epic:`
  - Keep `useInstaApiStatus` health probe clean if backend CORS/actuator health is revisited (carried from E02 MVP deferred note).
  - Resolve per-account env-ref vs. AES-GCM encrypted DB column (`OQ-1`).

### E03: Single-Image & Story Export/Publish
- **Owns:** `CAP-3` | **Moves:** `OKR-3` | **Needs:** `E02` (account-routed publishing + `Job.mediaFormat` field).
- Delivers `SINGLE_IMAGE` (`1:1`/`4:5`) and `STORY` (`9:16`, `1080×1920`) generation, repurposing from an existing carousel `Job`, preview/export in Studio, and Meta Graph API publishing flows (`INV-5`).
- Done check: Both single-image and Story posts render from a fresh prompt and from a repurposed carousel deck, passing dry-run container validation (plus live publish verification when credentials are set).
- `Saved for this epic:`
  - Confirm Meta Graph API Story caption/sticker limitations before finalizing Story UI fields (`OQ-3`).

### E04: Reels Video Pipeline
- **Owns:** `CAP-4` | **Moves:** `OKR-4` | **Needs:** `E02` (account-routed publishing + `Job.mediaFormat`), `E03` (`9:16` frame assets and `sourceJobId` repurposing pattern).
- Delivers a decoupled video rendering worker/sidecar (`OQ-2`), Reel script/storyboard generation, carousel-to-Reel animation, Cloudinary video upload, Studio preview, and Meta `REELS` container publishing.
- Done check: Both a fresh-prompt Reel and a deck-repurposed Reel produce a valid H.264/AAC `9:16` MP4 that passes Meta Graph API validation (dry-run and live publish check).
- `Saved for this epic:`
  - Evaluate Remotion vs. Playwright-frames + FFmpeg pipeline (`OQ-2`) and hosting CPU/RAM footprint (`OQ-5`).

**Recommended first epic:** **`E01` (Dynamic AI Deck Formats)** — highest immediate creator leverage on existing code (`SlideBlock.java`, `RenderingService.java`, `SlideStripBar`), zero new infrastructure, and zero Meta token setup risk.

## Deferred decisions and risks

| ID | Decision / open question | Owner | Revisit condition / needed by |
| --- | --- | --- | --- |
| **OQ-1** | *(Resolved 2026-12-26 — Option A)* Store per-account IG tokens as **AES-GCM encrypted DB columns** with master key in env var (zero-restart add/rotate from Studio). | Winston (Architect) / User | Settled before slicing `E02` |
| **OQ-2** | *(Resolved 2026-12-27)* Decoupled **Playwright/Chromium + FFmpeg `video-renderer` (`:3002`)** reusing `renderer` `9:16` HTML frames (`AD-8` in [arch-epic-reels-video-pipeline.md](tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md)). | Winston (Architect) / User | Settled in `E04` arch |
| **OQ-3** | *(Resolved 2026-12-27)* Meta `media_type=STORIES` requires public HTTPS **sRGB JPEG** (`<= 8 MB`), **no `caption`**, **no interactive stickers**, and `>= 250px` top/bottom safe zones ([epic-single-image-story-formats.md](tickets/epic-single-image-story-formats/epic-single-image-story-formats.md#notes)). | Engineer / User | Settled in `E03` |
| **OQ-4** | *(Resolved 2026-12-27)* **Bundled royalty-free local audio beds** with fade-in/out + silent stereo AAC fallback (`anullsrc`) (`AD-9` in [arch-epic-reels-video-pipeline.md](tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md)); track selection tracked as `E04-OQ-1`. | User | Settled in `E04` arch |
| **OQ-5** | *(Resolved 2026-12-27)* Local Docker Compose (`3002:3002`, `mem_limit: 2g`, concurrency `= 1`) during `E04`; **Cloudinary Free `100 MB` cap** with `<= 50 MB` and `3–60s` MP4 output cap (`AD-10` in [arch-epic-reels-video-pipeline.md](tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md)). | User / DevOps | Settled in `E04` arch |

### Initiative-level risks

| Risk | Mitigation |
| --- | --- |
| **Token sprawl / accidental leak in `E02`** | Enforce `INV-1`–`INV-3` from day one; run redaction/log assertions in `E02` tests; keep `INSTAGRAM_DRY_RUN=true` default (`INV-5`). |
| **Video rendering OOM / slow builds in `E04`** | Isolate video rendering in a dedicated sidecar/worker instead of expanding the `:3001` HTML SSR `renderer` or `insta-api` JVM container. |
| **Meta Graph API container rejections on `STORY`/`REEL`** | Validate aspect ratio, duration, codec, and public HTTPS URLs pre-flight in dry-run mode before calling `media_publish` (`INV-5`). |
| **Scope drift into SaaS auth prematurely** | Keep `tenant_id` columns populated (`INV-7`) so future creator SaaS stays cheap, while holding login/RBAC/multi-tenant wiring out of `E01`–`E04`. |

## Assumptions

Items defaulted during drafting and accepted under blanket approval on 2026-12-26 (revisit during each epic's inception if numbers or constraints shift):
- **`OKR-1`–`OKR-4` numeric bands & `<= 10%` Reel retry counter-metric** — PM-proposed Passable/Good/Excellent thresholds (`>= 3` non-repo deck types / 3–10 slides, `>= 2` routed IG accounts, `>= 1` live post per new format, `< 90s` Reel render stretch).
- **Non-goals ("Never" list)** — paid ad boosting, DM/comment automation, and real-time multiplayer editing excluded as standard scope boundaries.
- **Standard invariants (`INV-1`–`INV-7`)** — secret storage/redaction, browser credential boundary, fail-closed account routing, dry-run across formats, legacy default, and `tenant_id` continuity.
- **Cross-metric citation note** — in the MVP doc (`initiative-carousel-studio-mvp.md`), `INV-1` is backwards compatibility, `INV-2` is export fidelity, and `INV-5` is graceful degradation; v2 uses fresh `INV-1`–`INV-7` numbering with explicit `MVP INV-X` references for inherited rules.
