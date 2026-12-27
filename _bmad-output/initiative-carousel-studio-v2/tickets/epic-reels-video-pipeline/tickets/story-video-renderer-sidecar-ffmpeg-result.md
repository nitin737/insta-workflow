---
title: "Build decoupled video-renderer sidecar with FFmpeg, ffprobe, audio fallback, and setup doc"
ticket: "1"
status: built
baseline_revision: "80785a564bf520233fadee875f363fdb9c91f8f7"
---

## Outcome

**Built.** Follow-up to Story 4.1 fixes the confirmed high-review xfade timeline
defect, limits the sidecar's published Docker port to loopback, and adds repeatable
route, timer, transition, and audio-assembly coverage. No unrelated service or Story
4.2/4.3 code changed.

## Review-fix evidence

- Added the unequal three-scene regression first; it failed on the existing offsets
  (`1.5`, `3.75`) instead of the expected cumulative xfade offsets (`1.15`, `3.05`).
- Corrected xfade placement to subtract each completed overlap and extend the final
  input by the accumulated overlap, preserving the requested total timeline. The
  regression now checks unequal durations, at least three scenes, per-input lengths,
  and output duration.
- Bound Compose host port `VIDEO_RENDERER_PORT` to `127.0.0.1`; other containers
  retain access through `http://video-renderer:3002`. Updated the setup guide.
- Added multipart probe route coverage with an injected probe boundary, a live
  periodic-sweep test using a short real timer interval, and slideleft / bundled
  AAC-input assembly assertions.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E04-REQ-05 | `video-renderer/src/media.js:151`; `video-renderer/src/render.js:135`; `video-renderer/test/service.test.js:402` | `video-renderer`: `npm test`; live Docker render with three unequal scenes and `slideleft` | 15 passed; live render returned 200 and completed in 6,725 ms. |
| E04-REQ-06 | `video-renderer/src/app.js:262`; `video-renderer/src/media.js:91`; `video-renderer/test/service.test.js:89` | Multipart probe test; live upload of the rendered MP4; `docker compose build video-renderer` | Multipart returned 200; ffprobe reported 1080×1920 H.264/AAC, yuv420p, 30 fps, 6.767 seconds, faststart; Docker build passed. |
| E04-REQ-07 | `video-renderer/src/media.js:151`; `video-renderer/test/service.test.js:358,380` | Silent AAC test and bundled-track FFmpeg argument test; live silent render | AAC 48 kHz stereo output verified. No licensed bundled track is present; actual bundled-track encoding remains not applicable. |
| E04-REQ-16 | `video-renderer/src/app.js:119,312`; `video-renderer/test/service.test.js:166` | Startup and real periodic sweep tests; live artifact stream and delete | Stale artifacts removed; live artifact fetched and delete returned 204. |
| MVP INV-2 | `video-renderer/src/render.js:135` | Docker live browser render | Chrome-free 9:16 HTML frames rendered through the sidecar; no renderer or insta-api source changed. |
| OKR-4 | `video-renderer/src/app.js:201` | Live Docker render | `renderDurationMs=6,725`, below the 90-second target. |
| Compose host binding | `docker-compose.yml:42`; `docs/reels-video-setup.md:14,34-35` | `docker compose config --quiet`; `docker compose port video-renderer 3002` | Config valid; published port was `127.0.0.1:3002`; service-name networking remains `video-renderer:3002`. |
| Regression/build hygiene | `video-renderer/test/service.test.js:402` | `git diff --check` | Passed. |

`automation_spec.md` still matches the current API boundary: it rejects Reel requests
on the existing carousel endpoint; Story 4.2 owns that API integration.

## Review

This follow-up implements the user's confirmed high-review findings. The xfade
finding was reproduced with a failing regression before changing production code.
No independent review was rerun in this patch pass. The previous result's rejected
offset finding is superseded by this regression and the live three-scene render.

## Deferred

- No royalty-free tracks are bundled; add only properly licensed files and accurate
  attribution to `video-renderer/assets/audio/`.
- `insta-api` delegation, `MAX_VIDEO_UPLOAD_SIZE`, and Studio / `automation_spec.md`
  Reel API closure remain Story 4.2/4.3 work.
