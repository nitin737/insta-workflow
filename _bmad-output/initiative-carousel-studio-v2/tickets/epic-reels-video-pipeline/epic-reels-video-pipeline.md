---
type: epic
title: "Reels Video Pipeline"
parent: initiative-carousel-studio-v2
covers: ["CAP-4"]
okrs: ["OKR-4"]
invariants: ["INV-4", "INV-5", "INV-6", "INV-7"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
companions:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - docs/specs/automation_spec.md
after: ["epic-multi-account-publishing", "epic-single-image-story-formats"]
refined: false
risk: high
---

# Reels Video Pipeline

## Description

Build a decoupled video rendering worker/sidecar producing Meta-compliant `9:16` H.264/AAC MP4 Reels both from fresh prompts and animated from existing carousel decks, uploaded via Cloudinary/object storage, previewed in Studio, and published through Meta `REELS` container flows on the linked Instagram account.

## Outcome

A solo operator generates fresh-prompt and deck-repurposed MP4 Reels inside Studio, verifies spec compliance, and publishes unattended Reels with zero manual re-encoding.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-4 | Reels video delivery | `0` (no video dependencies in `renderer`) | `>= 1` valid H.264/AAC MP4 (`9:16`, Meta-compliant duration) produced from both a fresh prompt and an existing deck, passing dry-run container validation | `>= 1` unattended live Reel published via Graph API with audio/brand-kit outro and zero manual re-encoding | Render p95 `< 90s` per 15–30s Reel with preview scrubbing inside Studio | Video spec probe (`ffprobe`) + live dry-run/publish test at `E04` close | TBD at refinement |

## Invariants

- **INV-4 — Account-routed publishing:** Publishing and insight fetches use solely the referenced `BrandKit` / `InstagramAccount` credentials.
- **INV-5 — Dry-run safety across formats:** WHILE `INSTAGRAM_DRY_RUN=true`, validate media URLs, format dimensions, codecs, and container payloads without calling `media_publish` for `REEL`.
- **INV-6 — Legacy carousel preservation:** Requests omitting `mediaFormat` default to `CAROUSEL`.
- **INV-7 — Future tenant readiness:** Extended `jobs` rows persist `tenant_id`.

## Done when

- Fresh-prompt and deck-repurposed Reels each produce a valid H.264/AAC `9:16` MP4 verified with `ffprobe` (`OKR-4`).
- Meta `REELS` container publishing passes dry-run validation (`INV-5`) and live publish check when credentials are configured, with `<= 10%` terminal `PUBLISH_FAILED` rate across 10 runs for Good.
- Video rendering runs in a decoupled sidecar/worker without bloating the `:3001` HTML SSR `renderer` or `insta-api` JVM container.

## Boundaries

- Non-goal: AI voiceover cloning or avatar presenters.
- Non-goal: Cross-platform vertical video publishing (YouTube Shorts, TikTok).
- Touch point: `renderer` (`:3001`) — remains lightweight HTML/SVG SSR; video rendering lives in a new worker/sidecar.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md`, section Capabilities
- prd — `_bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md`, section Epic map (`E04`)

## Notes

- Open question: **OQ-2** — Reels rendering engine: Remotion vs. headless frame capture + FFmpeg? (Owner: Winston / User; settle before slicing `E04`.)
- Open question: **OQ-4** — Audio strategy for Reels (silent motion, bundled royalty-free tracks, or TTS voiceover)? (Owner: User; settle at `E04` inception.)
- Open question: **OQ-5** — Hosting resource ceiling (CPU/memory/storage) and video upload size limits on Cloudinary/Render for MP4 Reels? (Owner: User / DevOps; settle before building `E04`.)
