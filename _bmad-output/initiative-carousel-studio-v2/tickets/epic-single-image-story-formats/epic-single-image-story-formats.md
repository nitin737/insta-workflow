---
type: epic
title: "Single-Image & Story Export/Publish"
parent: initiative-carousel-studio-v2
covers: ["CAP-3"]
okrs: ["OKR-3"]
invariants: ["INV-4", "INV-5", "INV-6", "INV-7"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
companions:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - docs/specs/automation_spec.md
after: ["epic-multi-account-publishing"]
refined: false
risk: medium
---

# Single-Image & Story Export/Publish

## Description

Add `SINGLE_IMAGE` (`1:1`/`4:5`) and `STORY` (`9:16`, `1080×1920`) generation, repurposing from an existing carousel `Job` (`sourceJobId`), Studio preview/export, and Meta Graph API publishing flows routed through `E02`'s per-account publisher.

## Outcome

A solo operator generates fresh or repurposed single-image feed posts and `9:16` Stories inside Studio, previews and exports them without chrome, and publishes them through the linked Instagram account.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | Static format expansion | `0` (`CAROUSEL` only) | Single-image (`1:1` / `4:5`) and `9:16` Story formats both generated fresh and repurposed from an existing deck | Both formats publish end-to-end via Meta Graph API (dry-run verified; `>= 1` live post per format) | One-click "Repurpose deck → Story teaser + Feed single" batch queued from Studio | Unit/contract tests + live dry-run & Meta container check at `E03` close | TBD at refinement |

## Invariants

- **INV-4 — Account-routed publishing:** Publishing and insight fetches use solely the referenced `BrandKit` / `InstagramAccount` credentials.
- **INV-5 — Dry-run safety across formats:** WHILE `INSTAGRAM_DRY_RUN=true`, validate media URLs, format dimensions, and container payloads without calling `media_publish` for `SINGLE_IMAGE` or `STORY`.
- **INV-6 — Legacy carousel preservation:** Requests omitting `mediaFormat` default to `CAROUSEL`.
- **INV-7 — Future tenant readiness:** Extended `jobs` rows persist `tenant_id`.

## Done when

- Both `SINGLE_IMAGE` (`1:1`/`4:5`) and `STORY` (`9:16`) render from a fresh prompt and from a repurposed carousel deck (`OKR-3`).
- Both formats pass dry-run Meta container validation (plus live publish check when credentials are set) (`INV-5`).
- Exports remain chrome-free (`MVP INV-2`) and legacy `CAROUSEL` requests stay unchanged (`INV-6`).

## Boundaries

- Non-goal: Video Reels rendering and publishing (`E04`).
- Non-goal: Interactive Instagram sticker API automation beyond supported Graph API fields.
- Touch point: `renderer` (`:3001`) — extends aspect presets to `9:16` (`1080×1920`) while preserving `1080×1080` and `1080×1350`.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md`, section Capabilities
- prd — `_bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md`, section Epic map (`E03`)

## Notes

- Open question: **OQ-3** — Confirm Meta Graph API support & safe-zone constraints for `9:16` Story publishing (caption/link sticker restrictions, video vs. static image Stories). (Owner: Engineer / User; settle at `E03` inception.)
