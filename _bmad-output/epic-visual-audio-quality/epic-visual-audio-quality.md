---
type: epic
title: "Real-World Visual & Audio Quality"
parent: ""
covers: []
okrs: ["OKR-2"]
invariants: ["INV-3", "INV-4"]
sources: []
companions:
  - docs/specs/automation_spec.md
  - docs/reels-video-setup.md
  - carousel-maker-ui/DESIGN.md
after: []
refined: false
risk: medium
---

# Real-World Visual & Audio Quality

## Description

Raise real-world output fidelity so generated carousels, single images, `9:16` Stories, and Reels look publishable on the first run: upgrade `VisionQaService` to inspect `1:1`/`4:5`/`9:16` safe zones and JPEG bytes, and run a live non-repo deck + fresh-prompt Reel quality pass (using the existing silent 48 kHz stereo AAC fallback) to tune spacing and prompt copy.

## Outcome

A solo operator generates non-repo decks and fresh-prompt Reels (with silent 48 kHz stereo AAC audio fallback) and gets format-accurate automated visual QA scores (`1:1`, `4:5`, `9:16`) instead of `1080×1080`-only checks.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Publishable visual output quality | `VisionQaService` hardcoded to `1080×1080` PNG (`VISION_QA_ENABLED=false`); live non-repo/fresh-Reel quality unverified | `VisionQaService` supports `1:1`, `4:5`, `9:16` safe-zone & JPEG inputs | All `4` non-repo deck formats pass live Gemini schema + Vision QA/DOM overflow check (`>= 80%` with `QA >= 80`); `>= 1` fresh-prompt live Reel rendered end-to-end (silent stereo AAC fallback) | Tuned prompt spacing/copy yields crisp, chrome-free output with zero manual edits on daily briefs | Live batch prompt report, `ffprobe` silent AAC stream check, and visual inspection of rendered frames/Reels at `E02` close | TBD at refine |

## Invariants

- **INV-3 — Legacy backwards compatibility:** `insta-api`, `renderer`, and `carousel-maker-ui` shall preserve existing 5-slide `CAROUSEL` generation, PNG/ZIP/PDF exports, and silent stereo AAC Reel fallback when audio tracks are omitted.
- **INV-4 — No premature auth or cloud coupling:** Quality checks and silent stereo AAC Reel fallback rendering shall run locally without requiring auth/JWT or cloud workers.

## Done when

- `VisionQaService` handles `1:1`, `4:5`, and `9:16` Story safe-zone prompts plus both PNG and JPEG media types with unit tests (`OKR-2`, `INV-3`).
- Live Gemini batch check covers all `4` non-repo deck formats (`>= 80%` passing `QA >= 80` / zero overflow) and `>= 1` fresh-prompt live Reel renders cleanly with verified silent 48 kHz stereo AAC fallback (`ffprobe`) and visually inspected frames (`OKR-2`, `INV-3`).

## Boundaries

- Non-goal: Bundled royalty-free audio tracks (`E04-OQ-1` — archived `2026-12-30` to `_bmad-output/.archive/e04-oq-1-bundled-audio-tracks/e04-oq-1-bundled-audio-tracks.md`); `video-renderer` keeps silent 48 kHz stereo AAC fallback (`anullsrc`).
- Non-goal: AI voiceover cloning, trending IG licensed audio scraping, or timeline/beat-sync editors.
- Non-goal: Webhook alerting, `JobRecoveryService`, or live Meta publishing (`E03`).
- Touch point: `docs/specs/automation_spec.md` — updated when Vision QA contracts expand.

## References

- parent — deleted (`initiative-real-world-readiness` removed on `2026-12-30`; previously `CAP-2`)
- code — `insta-api/src/main/java/com/instaworkflow/api/service/VisionQaService.java`
- code — `insta-api/src/main/resources/prompts/`
- code — `video-renderer/assets/audio/`
- doc — `docs/reels-video-setup.md`

## Notes

- Decision: 2026-12-27 — Thin epic created from approved split (parent `initiative-real-world-readiness`, deleted on `2026-12-30`); refine after `E01`.
- Decision: 2026-12-30 — **Archived `E04-OQ-1` (bundled royalty-free audio tracks):** Deferred and archived by user request to [`_bmad-output/.archive/e04-oq-1-bundled-audio-tracks/e04-oq-1-bundled-audio-tracks.md`](../.archive/e04-oq-1-bundled-audio-tracks/e04-oq-1-bundled-audio-tracks.md). Silent 48 kHz stereo AAC fallback (`anullsrc`) in `video-renderer` remains unchanged (`INV-3`). No open questions remain in this epic.
- Dropped: 2026-12-30 — Archived by user request to `_bmad-output/.archive/epic-visual-audio-quality/`.
- Restored: 2026-12-30 — Restored to `_bmad-output/epic-visual-audio-quality/` as a standalone unrefined epic (`covers: []`, `after: []`; `E01` code fixes already landed in PR `#49` and `85b13f0`, while `E01-REQ-06` browser smoke remains archived). Targets existing `insta-api`, `renderer`, and `video-renderer` pipelines (including v2 `epic-reels-video-pipeline`), not the archived `epic-ai-reel-studio`.
- Verified: 2026-12-30 — Slice 1 (`VisionQaService` + `RenderingService` JPEG/aspect/safe-zone) and Slice 2 (live Gemini batch + Vision QA + `ffprobe` Reel check) complete. Live QA uncovered and fixed Playwright concurrency locking (`RenderingService.browserLock`), 40×40px tiled background + dark scrim (`SlideWrapper.tsx`), and dark-on-dark text/code contrast (`renderTemplate.tsx`). Re-run passed `4/4` non-repo `DeckFormat`s (`QA 98–100`), `single-1x1` (`96`), `single-4x5` (`35 → 96`), `story-9x16` (visually verified `>= 250px` safe zones), and fresh `REEL` (`1080×1920 h264 yuv420p` + silent `48 kHz stereo AAC`). Evidence & 3 minor polish follow-ups: [slice2-qa-verification.md](./slice2-qa-verification.md).
