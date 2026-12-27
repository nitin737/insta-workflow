---
id: 3
type: story
title: "Add Studio REEL controls, HTML5 video scrubbing, Repurpose to Reel UI, and close E04 spec"
parent: "epic-reels-video-pipeline"
covers: ["E04-REQ-13", "E04-REQ-14", "E04-REQ-17"]
okrs: ["OKR-4"]
invariants: ["MVP INV-1", "MVP INV-2", "MVP INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/utils/slideHelpers.ts
  - carousel-maker-ui/src/utils/queueHelpers.ts
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/components/QueueCalendarViews.tsx
  - carousel-maker-ui/src/components/QueueJobDrawer.tsx
  - carousel-maker-ui/src/components/RepurposeModal.tsx
  - docs/specs/automation_spec.md
after: [2, "epic-single-image-story-formats"]
refined: false
hitl: false
risk: low
---

# Add Studio REEL controls, HTML5 video scrubbing, Repurpose to Reel UI, and close E04 spec

## Description

Connect `carousel-maker-ui` to Story `4.2`'s `REEL` APIs using existing `DESIGN.md` tokens and native HTML5 `<video>` (zero new video JS deps), and close out `E04` documentation and `OKR-4` verification:

- **`/#/auto` `REEL` creation:** Add `REEL` to `Media Format` (locking `9:16`), duration input (`3–60s`, default `20`), and audio track picker fed by `GET /api/v1/reels/audio-tracks` (graceful silent fallback on `503` preserving local drafts).
- **`/queue` & `RepurposeModal`:** Display `REEL` badges, duration, file size, `sourceJobId` lineage, native `<video controls preload="metadata">` preview scrubbing, and **Repurpose → Reel (9:16)** (`202 Accepted` async).
- **Spec & `OKR-4` close:** Update `docs/specs/automation_spec.md` §3A–3C and §5, verify `docs/reels-video-setup.md` matches live code, and confirm `REEL` terminal status counts are queryable by `mediaFormat = 'REEL'`.

## Requirements

- **E04-REQ-13 — Studio `REEL` creation controls (`MVP INV-5`):** `carousel-maker-ui` shall allow selecting `REEL` on `/#/auto` (locking aspect ratio to `9:16`), setting `targetDurationSeconds` (`3`–`60`, default `20`), selecting an `audioTrackId` from `GET /api/v1/reels/audio-tracks` (or `"none"` / silent), and queueing async `POST /api/v1/carousels` jobs (`202 Accepted`).
- **E04-REQ-13 — Audio catalog `503` graceful degradation (`MVP INV-5`):** IF `GET /api/v1/reels/audio-tracks` returns `503` or fails, THEN `carousel-maker-ui` shall show an inline non-destructive notice, retain local drafts and Brand Kits, and allow queueing silent `REEL` jobs (`audioTrackId: "none"`).
- **E04-REQ-13 — Repurpose → Reel action:** On `COMPLETED`, `APPROVED`, or `PUBLISHED` `CAROUSEL` jobs, `RepurposeModal` (opened from `QueueJobDrawer`) shall include a **Reel (9:16)** option with optional duration/audio/outro toggle calling `POST /api/v1/carousels/{jobId}/repurpose` (`targetFormat: "REEL"`, handling `202 Accepted` asynchronously alongside existing `201` static targets) and preserving open-modal error handling on failures.
- **E04-REQ-14 — `REEL` badges, metadata & lineage (`OKR-4`, `MVP INV-2`):** `carousel-maker-ui` shall validate the 6 additive nullable `CarouselJob` video fields in `instaApi.ts` and render `REEL` format badges, formatted duration (`20.0s`), formatted file size (`11.4 MB`), and optional `sourceJobId` lineage links across `/queue` list cards, calendar views (`Month`/`Week`/`Timeline`), and `QueueJobDrawer`.
- **E04-REQ-14 — Native HTML5 `<video>` scrubbing (`OKR-4`, `MVP INV-2`):** WHEN a `REEL` job has a valid public HTTPS `videoUrl`, `QueueJobDrawer` shall render a native `<video controls preload="metadata">` player with optional `poster={coverUrl}` for scrubbing, showing zero editor chrome inside the video frame.
- **E04-REQ-17 (OKR-4) — Spec close & reliability queryability:** `docs/specs/automation_spec.md` §3A, §3B, §3C, and §5 shall be updated to match live `E04` code (`video-renderer`, Flyway `V4`, streaming storage, `REELS` Meta publishing, `MAX_VIDEO_UPLOAD_SIZE`), `docs/reels-video-setup.md` shall be verified accurate, and `insta-api` shall have verified test evidence showing `REEL` terminal statuses (`PUBLISHED` vs. `PUBLISH_FAILED`) are queryable by `mediaFormat = 'REEL'` for `OKR-4` Good tracking.

## Invariants & Boundaries

- Binding invariants: `MVP INV-1` (backwards compatibility), `MVP INV-2` (chrome-free exports), `MVP INV-5` (graceful backend degradation)
- Must not change: Existing `CAROUSEL`, `SINGLE_IMAGE`, and `STORY` creation/export/repurpose flows, `BrandKit`, `IndexedDB` draft storage, or legacy `1:1`/`4:5` export filenames. Do not add third-party video player dependencies to `carousel-maker-ui/package.json`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-13 | Select `REEL` on `/#/auto` with audio catalog `200` and `503`; open `RepurposeModal` and click **Reel (9:16)** | `9:16` locks, duration clamps `3–60`; on `503`, inline notice appears, drafts stay intact, silent `REEL` queues `202`; `RepurposeModal` dispatches `targetFormat: "REEL"` expecting `202` | `carousel-maker-ui` unit tests + live UI check |
| E04-REQ-14 | Load `REEL` job payload with `videoUrl`, `coverUrl`, `durationSeconds`, `videoSizeBytes`, `sourceJobId` | Validates cleanly; displays `REEL` chip, duration, file size, lineage link, and `<video controls preload="metadata" poster=...>` inside `QueueJobDrawer`; rejects non-HTTPS video/poster URLs | `carousel-maker-ui` unit tests + live UI check |
| E04-REQ-17 | Full verification suites + doc check | `node --test`, `tsc --noEmit`, `oxlint`, `vite build`, `insta-api` `.\gradlew.bat test`, `renderer` `npm test`, and `video-renderer` tests exit `0`; `automation_spec.md` §3A–3C/§5 and `docs/reels-video-setup.md` match live code | Full suites + doc review |

Verify: Run `npm --prefix carousel-maker-ui test`, `typecheck`, `lint`, and `build`; smoke-check `/#/auto` (`REEL` selector + `503` silent fallback) and `/#/queue` (`REEL` badge, `<video>` scrubbing, Repurpose → Reel) against running `insta-api` + `video-renderer`.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- contract — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml`
- spec — `docs/specs/automation_spec.md`, sections 3A, 3B, 3C, 5

## Notes

- Note: Uses `DESIGN.md` tokens and native HTML5 `<video>` directly — no standalone `ux-epic` companion per dated Decision in parent epic Notes.
- Note: `docs/reels-video-setup.md` is created in Story `4.1` and finalized here against any adjustments made in `4.2`/`4.3`.
