---
title: "Add Studio REEL controls, HTML5 video scrubbing, Repurpose to Reel UI, and close E04 spec"
ticket: "3"
status: built
interactive: true
review: "medium"
baseline_revision: "d43a9a241190fa9bfec28cfb654a01e68d3f16c7"
---

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E04-REQ-13 (`/#/auto` controls) | `carousel-maker-ui/src/utils/slideHelpers.ts:3-67`; `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:445-510,1050-1315`; `carousel-maker-ui/src/services/instaApi.ts:750-820` | `npm --prefix carousel-maker-ui test` (`reelsStudio.test.ts`), `typecheck`, `lint`, `build` | Exit `0` (`203/203` tests, `0` errors); `REEL` locks `9:16`, clamps duration `3–60s` with clearable string draft, disables `PublishToInstagramAction`, submits on Enter & click (`202`), guards stale `reelAudioTrackId` against catalog. |
| E04-REQ-13 (`503` silent fallback) | `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:445-465,1145-1160`; `carousel-maker-ui/src/components/RepurposeModal.tsx:78-96,380-405` | `reelsStudio.test.ts` (`fetches audio tracks on 200 and surfaces 503 cleanly for silent fallback`) | Passed; `503` renders non-destructive inline notice, keeps drafts/Brand Kits intact, forces `<select>` to `"none"`, and submits silent `REEL` (`audioTrackId: "none"`). |
| E04-REQ-13 (Repurpose → Reel) | `carousel-maker-ui/src/components/RepurposeModal.tsx:130-165,335-420,520-540`; `carousel-maker-ui/src/services/instaApi.ts:1240-1335` | `reelsStudio.test.ts` (`repurposes CAROUSEL to REEL expecting HTTP 202 Accepted...`) | Passed; `targetFormat: "REEL"` requires `202` (rejects `201`), resets `statuses.REEL` on option edits, keeps open-modal retry/error state, and preserves `STORY`/`SINGLE_IMAGE` flows. |
| E04-REQ-14 (badges, metadata & lineage) | `carousel-maker-ui/src/utils/queueHelpers.ts:15-45,785-845`; `carousel-maker-ui/src/pages/QueuePage.tsx:1245-1335`; `carousel-maker-ui/src/components/QueueCalendarViews.tsx:250-480`; `carousel-maker-ui/src/components/QueueJobDrawer.tsx:180-400` | `reelsStudio.test.ts` (`validates all 6 nullable video fields...`); `staticFormatsRepurpose.test.ts` | Passed; 6 nullable video fields validated, `REEL` chip/duration/file size/`sourceJobId` lineage rendered on list cards & drawer, `REEL · <duration>` & lineage tooltip on Month/Week, and `from #xxxx` chip on Timeline. |
| E04-REQ-14 (`<video>` scrubbing) | `carousel-maker-ui/src/components/QueueJobDrawer.tsx:375-400`; `carousel-maker-ui/src/utils/queueHelpers.ts:795-820` | `reelsStudio.test.ts` (`accepts only public HTTPS video/poster URLs and rejects unsafe schemes`) | Passed; `<video controls preload="metadata" poster=...>` renders only for public `https://` URLs with zero editor chrome and zero new video JS deps. |
| E04-REQ-17 (docs & `OKR-4` queryability) | `docs/specs/automation_spec.md` §3A–3C, §5; `docs/reels-video-setup.md`; `insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java:26`; `ReelsApiStorageAndPublishTests.java:630-646` | `.\insta-api\gradlew.bat -p insta-api test --tests com.instaworkflow.api.ReelsApiStorageAndPublishTests`; `npm --prefix renderer test`; `npm --prefix video-renderer test` | All exit `0` (`renderer` `9/9`, `video-renderer` `17/17`, `insta-api` targeted `BUILD SUCCESSFUL`); `countByMediaFormatAndStatus("REEL", ...)` verified; docs match live code. |
| Live UI/browser smoke check | `/#/auto` (`REEL` + `503`), `/#/queue` (`<video>` scrubbing, Repurpose → Reel) | NOT VERIFIED | Unit tests, typecheck, lint, and Vite production build verified; interactive browser scrubbing against running `insta-api` + `video-renderer` not run in this environment. |

## Review

- **Level:** `medium` (independent read-only `research` subagent two-pass review; fallback to default host subagent).
- **Initial verdict:** `pass with findings` — 0 critical, 0 high, 2 medium, 4 low.
- **All 6 findings fixed in this pass (re-verified via `carousel-maker-ui` test/typecheck/lint/build exit `0`):**
  1. **Medium:** Form `onSubmit` in `AutoGeneratorPage` invoked `handleGenerate` in `REEL` mode on Enter. Bound `onSubmit` to `handleQueueReel` and made `#btn-queue-reel` `type="submit"`.
  2. **Medium:** Stale persisted `reelAudioTrackId` could be sent when missing from `200` audio catalog responses. Added `effectiveReelAudioTrackId` guard used by both `<select value>` and `submitCarouselJob` (and mirrored in `RepurposeModal`).
  3. **Low:** Duration `<input type="number">` resisted clearing digits while typing. Switched both `AutoGeneratorPage` and `RepurposeModal` to string drafts clamped on blur/submit.
  4. **Low:** Changing Reel options in `RepurposeModal` did not reset `statuses.REEL`. Reset `statuses.REEL` to `idle` on duration, audio track, and outro changes.
  5. **Low:** `QueueCalendarViews` omitted `sourceJobId` lineage. Added `from #xxxx` chip on Timeline cards and `from #xxxx` in Month/Week event `title` tooltips (preserving single-`<button>` semantics).
  6. **Low:** Updated `RepurposeModal` subtitle and `QueueJobDrawer` `Repurpose…` tooltip copy to mention `Reel (9:16)`.
- **Rejected findings:** none.
