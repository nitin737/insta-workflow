---
type: epic
title: "Real-World Visual & Audio Quality"
parent: ""
covers: ["CAP-2"]
okrs: ["OKR-2"]
invariants: ["INV-3", "INV-4"]
sources: []
companions:
  - docs/specs/automation_spec.md
  - docs/reels-video-setup.md
  - carousel-maker-ui/DESIGN.md
after: ["epic-local-stack-bug-fixes-baseline"]
refined: false
status: dropped
risk: medium
---

# Real-World Visual & Audio Quality

## Description

Raise real-world output fidelity so generated carousels, single images, `9:16` Stories, and Reels look and sound publishable on the first run: upgrade `VisionQaService` to inspect `1:1`/`4:5`/`9:16` safe zones and JPEG bytes, bundle `3–5` license-clean royalty-free audio tracks with attribution in `video-renderer/assets/audio/` (`E04-OQ-1`), and run a live non-repo deck + fresh-prompt Reel quality pass to tune spacing and prompt copy.

## Outcome

A solo operator generates non-repo decks and fresh-prompt Reels with music and gets format-accurate automated visual QA scores (`1:1`, `4:5`, `9:16`) instead of silent videos and `1080×1080`-only checks.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Publishable visual & audio output quality | `VisionQaService` hardcoded to `1080×1080` PNG (`VISION_QA_ENABLED=false`); `video-renderer/assets/audio/` empty (silent Reels only); live non-repo/fresh-Reel quality unverified | `VisionQaService` supports `1:1`, `4:5`, `9:16` safe-zone & JPEG inputs; `3–5` license-clean royalty-free tracks bundled with attribution (`E04-OQ-1`) | All `4` non-repo deck formats pass live Gemini schema + Vision QA/DOM overflow check (`>= 80%` with `QA >= 80`); `>= 1` fresh-prompt live Reel rendered end-to-end with music | Tuned prompt spacing/copy yields crisp, chrome-free, music-backed output with zero manual edits on daily briefs | Live batch prompt report, `ffprobe` audio-track check, and visual inspection of rendered frames/Reels at `E02` close | TBD at refine |

## Invariants

- **INV-3 — Legacy backwards compatibility:** `insta-api`, `renderer`, and `carousel-maker-ui` shall preserve existing 5-slide `CAROUSEL` generation, PNG/ZIP/PDF exports, and silent stereo AAC Reel fallback when audio tracks are omitted.
- **INV-4 — No premature auth or cloud coupling:** Quality checks and bundled local audio rendering shall run locally without requiring auth/JWT or cloud workers.

## Done when

- `VisionQaService` handles `1:1`, `4:5`, and `9:16` Story safe-zone prompts plus both PNG and JPEG media types with unit tests (`OKR-2`, `INV-3`).
- `3–5` license-clean royalty-free audio tracks exist in `video-renderer/assets/audio/` with attribution documented in `video-renderer/assets/audio/README.md`, and a rendered Reel includes verified AAC audio mixing while silent fallback stays green (`OKR-2`, `INV-3`).
- Live Gemini batch check covers all `4` non-repo deck formats (`>= 80%` passing `QA >= 80` / zero overflow) and `>= 1` fresh-prompt live Reel renders cleanly with visually inspected frames (`OKR-2`).

## Boundaries

- Non-goal: AI voiceover cloning, trending IG licensed audio scraping, or timeline/beat-sync editors.
- Non-goal: Webhook alerting, `JobRecoveryService`, or live Meta publishing (`E03`).
- Touch point: `video-renderer/assets/audio/` — populated with verified royalty-free tracks and attribution.
- Touch point: `docs/reels-video-setup.md` and `docs/specs/automation_spec.md` — updated when audio catalog and Vision QA contracts expand.

## References

- parent — deleted (`initiative-real-world-readiness` removed on `2026-12-30`; previously `CAP-2`)
- code — `insta-api/src/main/java/com/instaworkflow/api/service/VisionQaService.java`
- code — `insta-api/src/main/resources/prompts/`
- code — `video-renderer/assets/audio/`
- doc — `docs/reels-video-setup.md`

## Notes

- Decision: 2026-12-27 — Thin epic created from approved split (parent `initiative-real-world-readiness`, deleted on `2026-12-30`); refine after `E01`.
- Open question: Confirm license-clean source/style preferences for the `3–5` bundled royalty-free audio tracks (Owner: User; needed before refining `E02` audio story).
- Dropped: 2026-12-30 — Archived by user request to `_bmad-output/.archive/epic-visual-audio-quality/`.
