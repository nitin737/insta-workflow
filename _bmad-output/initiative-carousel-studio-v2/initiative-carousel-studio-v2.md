---
type: initiative
title: "Carousel Studio v2 — Multi-Account Dynamic Content Platform"
okrs: ["OKR-1", "OKR-2", "OKR-3", "OKR-4"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
companions:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - docs/specs/automation_spec.md
  - carousel-maker-ui/DESIGN.md
status: done
risk: medium
---

# Carousel Studio v2 — Multi-Account Dynamic Content Platform

## Description

Expand Carousel Studio beyond the completed MVP (`12/12` stories done) into a multi-account, multi-format Instagram creation and publishing platform covering four capabilities: dynamic non-repo AI deck formats (`E01`), multi-account publishing and Brand Kit routing (`E02`), single-image and `9:16` Story formats (`E03`), and Reels MP4 video generation and publishing (`E04`). Full product context, diagrams, journeys, risks, and deferred open questions live in [prd-carousel-studio-v2.md](prd-carousel-studio-v2.md).

## Outcome

A solo operator goes from topic brief to published Instagram post—across dynamic `SlideBlock` decks, single images, `9:16` Stories, and Reels—routed to multiple niche Instagram accounts without leaving Carousel Studio.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Non-repo dynamic deck output (`SlideBlock[]` decks rendered, trimmed in `/auto`, exported without manual JSON edits) | `0` (prompt locked to 5-slide GitHub repo format) | `>= 3` non-repo deck types generating valid variable-length `slides[]` (3–10 slides), editable via `SlideStripBar` on `/#/auto` | `>= 4` deck types passing automatic `QA >= 80` and zero overflow on `>= 80%` of test prompts | Mixes `DIAGRAM` + `CODE_DIFF` + narrative blocks automatically from a single brief with 1-click deck-length selector | Batch prompt suite + live `/#/auto` smoke check at `E01` close | `E01` (`epic-dynamic-ai-deck-formats`) |
| OKR-2 | Multi-account publish isolation (Brand Kits publishing to distinct IG accounts with isolated schedules and insights) | `1` global env account (`InstagramProperties`) | `>= 2` Brand Kits routed to distinct IG accounts (dry-run or live) with `0` cross-account misroutes | Per-account schedule filtering in `/queue` and per-account breakdown in `/insights` with automatic token-expiry alert | Add or rotate a new IG account connection from Studio with zero server restart | Automated isolation tests + live 2-account dry-run/publish check at `E02` close | `E02` (`epic-multi-account-publishing`) |
| OKR-3 | Static format expansion (non-carousel static IG formats created, previewed, exported, published) | `0` (`CAROUSEL` only) | Single-image (`1:1` / `4:5`) and `9:16` Story formats both generated fresh and repurposed from an existing deck | Both formats publish end-to-end via Meta Graph API (dry-run verified; `>= 1` live post per format) | One-click "Repurpose deck → Story teaser + Feed single" batch queued from Studio | Unit/contract tests + live dry-run & Meta container check at `E03` close | `E03` (`epic-single-image-story-formats`) |
| OKR-4 | Reels video delivery (fresh + animated from deck, preview, Meta-compliant publish) | `0` (no video dependencies in `renderer`) | `>= 1` valid H.264/AAC MP4 (`9:16`, Meta-compliant duration) produced from both a fresh prompt and an existing deck, passing dry-run container validation | `>= 1` unattended live Reel published via Graph API with audio/brand-kit outro and zero manual re-encoding | Render p95 `< 90s` per 15–30s Reel with preview scrubbing inside Studio | Video spec probe (`ffprobe`) + live dry-run/publish test at `E04` close | `E04` (`epic-reels-video-pipeline`) |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Dynamic non-repo AI deck generation (`SlideBlock[]`, variable length 3–10 slides, `/#/auto` `SlideStripBar`) | `E01` (`epic-dynamic-ai-deck-formats`) | `OKR-1` |
| CAP-2 | Multi-account Instagram connection, Brand Kit routing, isolated schedules & analytics | `E02` (`epic-multi-account-publishing`) | `OKR-2` |
| CAP-3 | Static format expansion (`SINGLE_IMAGE` `1:1`/`4:5`, `STORY` `9:16`, fresh + repurposed from deck) | `E03` (`epic-single-image-story-formats`) | `OKR-3` |
| CAP-4 | Reels video pipeline (fresh + animated from deck, MP4 render sidecar, preview, Meta publish) | `E04` (`epic-reels-video-pipeline`) | `OKR-4` |

## Invariants

Inherited from [initiative-carousel-studio-mvp.md](../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md#invariants): existing Studio & API compatibility (`MVP INV-1`), chrome-free export fidelity (`MVP INV-2`), and graceful backend degradation (`MVP INV-5`).

- **INV-1 — Secret storage:** `insta-api` shall store Instagram account access tokens encrypted at rest or resolved from named server environment variables.
- **INV-2 — Secret redaction:** `insta-api` shall omit raw Instagram access tokens from every API response, error payload, and log entry.
- **INV-3 — Browser credential boundary:** `carousel-maker-ui` shall never persist Instagram access tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, or client bundles.
- **INV-4 — Account-routed publishing:** IF a `Job` references a `BrandKit` or `InstagramAccount`, THEN `InstagramPublisherService` shall execute publishing and insight fetches solely with that account's credentials, recording `PUBLISH_FAILED` when credentials are unavailable instead of falling back to a global account.
- **INV-5 — Dry-run safety across formats:** WHILE `INSTAGRAM_DRY_RUN=true`, `InstagramPublisherService` shall validate media URLs, format dimensions, codecs, and container payloads without calling Meta's `media_publish` endpoint for any format (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`).
- **INV-6 — Legacy carousel preservation:** WHEN a request omits `mediaFormat` or `deckFormat`, `insta-api` shall default to `CAROUSEL` and legacy 5-slide compatible behavior.
- **INV-7 — Future tenant readiness:** `insta-api` shall persist `tenant_id` on every new v2 entity (`instagram_accounts` and extended `jobs` rows).

## Done when

- `E01` delivers `>= 3` non-repo `DeckFormat` types generating valid `3`–`10` `SlideBlock` slides editable via `SlideStripBar` on `/#/auto`, with `0` legacy 5-slide regressions (`OKR-1`, `INV-6`).
- `E02` routes `>= 2` Brand Kits to distinct Instagram accounts with isolated schedules, insights, expiry alerts, and zero secret leaks (`OKR-2`, `INV-1`, `INV-2`, `INV-3`, `INV-4`, `INV-7`).
- `E03` generates, repurposes, previews, exports, and dry-run/live publishes `SINGLE_IMAGE` (`1:1`/`4:5`) and `STORY` (`9:16`) posts (`OKR-3`, `INV-5`).
- `E04` renders and validates H.264/AAC `9:16` MP4 Reels from both fresh prompts and existing decks with `<= 10%` terminal `PUBLISH_FAILED` rate across 10 runs before marking Good (`OKR-4`, `INV-5`).
- Counter-metrics hold: `0` legacy 5-slide regressions (`INV-6`) and `0` cross-account publish or insight misroutes (`INV-4`).

## Boundaries

- Non-goal: External creators, multi-seat agencies, workspace RBAC, and `auth-service` JWT resource-server wiring (deferred to a future SaaS initiative; keep `tenant_id` ready per `INV-7`).
- Non-goal: Cross-platform publishing (LinkedIn, X/Twitter, YouTube Shorts, TikTok).
- Non-goal: AI voiceover cloning or avatar presenters.
- Non-goal: Paid ad boosting / Meta Ads Manager, DM or comment auto-replies, and real-time multiplayer editing.
- Touch point: `auth-service` (`:8083`) — untouched during v2; do not couple `insta-api` startup to `auth-service`.
- Touch point: `renderer` (`:3001` HTML/SVG SSR) — already renders all 6 `SlideBlock` types; `E01` consumes it, `E03` extends aspect presets to `9:16`, `E04` keeps video rendering in a separate sidecar.
- Touch point: `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` — extended by `E01` (format picker + `SlideStripBar`) and coordinated if later epics touch `/auto`.
- Touch point: `insta-api` `GenerationService` / `RenderingService` / `CodeValidationService` — extended in `E01`; `Job` schema / `InstagramPublisherService` extended in `E02`–`E04`.
- Touch point: Cloudinary / Meta Graph API v25.0+ — external media upload and publishing seams consumed by `E02`–`E04`.

## References

- prd — `_bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md`
- spec — `docs/specs/automation_spec.md`
- design — `carousel-maker-ui/DESIGN.md`
- parent-baseline — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`
- debt — `docs/tech-debt/dynamic-schema-generation.md`

## Notes

- Decision: 2026-12-26 — Adopted PRD v1.5.0 Epic Map (`E01`–`E04`) verbatim in build order `E01` → `E02` → `E03` → `E04`. Original PRD preserved unchanged at `prd-carousel-studio-v2.md`; reconciled container created at `initiative-carousel-studio-v2.md` for `tickets.py` compatibility.
- Decision: 2026-12-26 — `E01` and `E02` have no hard `after` edge in `tickets.toml` (matching PRD "Needs: None"), but build sequentially by default to avoid parallel edits to `AutoGeneratorPage.tsx` and `Job` migrations.
- Decision: 2026-12-26 — **OQ-1 resolved:** AES-GCM encrypted DB column with `INSTAGRAM_TOKEN_ENCRYPTION_KEY`; tracked in [epic-multi-account-publishing](tickets/epic-multi-account-publishing/epic-multi-account-publishing.md#notes).
- Decision: 2026-12-27 — **OQ-3 resolved:** Meta `media_type=STORIES` requires sRGB JPEG `<= 8 MB`, no `caption`/stickers, and `>= 250px` top/bottom safe zones; tracked in [epic-single-image-story-formats](tickets/epic-single-image-story-formats/epic-single-image-story-formats.md#notes).
- Decision: 2026-12-27 — **OQ-2, OQ-4, OQ-5 resolved:** Decoupled Playwright + FFmpeg `video-renderer` (`:3002`, local Docker `2g`, concurrency `1`), bundled royalty-free tracks + silent stereo AAC fallback (`anullsrc`), Cloudinary Free `100 MB` headroom (`<= 50 MB`, `3–60s` MP4); tracked in [arch-epic-reels-video-pipeline](tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md#context-and-inherited-spine) and [prd-epic-reels-video-pipeline](tickets/epic-reels-video-pipeline/prd-epic-reels-video-pipeline/prd-epic-reels-video-pipeline.md).
- Closure: 2026-12-27 — Closed `done` by user confirmation (`accepted-with-open-items`). All 4 epics (`E01`–`E04`) and all `11/11` stories are `done`, each with a completed retrospective; `CAP-1`–`CAP-4`, `OKR-1`–`OKR-4`, and `INV-1`–`INV-7` have 100% initiative-level mapping (`missing_context: []`, zero dropped scope). Remaining live/OKR checks and `E04-OQ-1` (bundled royalty-free audio tracks; silent AAC fallback works) are recorded on each epic's closure note; `tickets.py trace` also notes minor doc-only omitted summary IDs in `1.1`/`2.2`/`2.3`/`4.2`/`4.3` result files and inherited `MVP INV-*` tags on `4.1`/`4.3`.
- Note: 2026-12-30 — **`E04-OQ-1` archived:** Bundled royalty-free audio tracks deferred and archived by user request to [`_bmad-output/.archive/e04-oq-1-bundled-audio-tracks/e04-oq-1-bundled-audio-tracks.md`](../.archive/e04-oq-1-bundled-audio-tracks/e04-oq-1-bundled-audio-tracks.md); silent AAC fallback (`anullsrc`) stays active.
