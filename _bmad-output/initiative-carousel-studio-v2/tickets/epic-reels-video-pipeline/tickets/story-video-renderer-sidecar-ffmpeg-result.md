---
title: "Build decoupled video-renderer sidecar with FFmpeg, ffprobe, audio fallback, and setup doc"
ticket: 1
status: built
baseline_revision: "80785a564bf520233fadee875f363fdb9c91f8f7"
---

## Outcome

**Built.** Added the standalone Node 22 `video-renderer` service on port 3002 with
Playwright/Chromium capture, FFmpeg encoding, ffprobe verification, optional
manifest-based audio tracks, and silent AAC fallback. Added Docker Compose wiring,
environment examples, and `docs/reels-video-setup.md`. No renderer, insta-api source,
carousel-maker-ui, or Story 4.2/4.3 files were changed.

## Implementation evidence

- Implemented all contract endpoints: health/version readiness, audio catalog,
  serialized `POST /render-reel`, streamed MP4/JPEG artifacts, idempotent delete,
  and multipart/HTTPS-URL probing with a public-address SSRF guard.
- Renders 1080×1920 frames, adds optional 2.5s outro, supports fade/slide-left/no
  transition, and validates H.264, yuv420p, AAC 48 kHz stereo, 23–60 fps,
  3–60 seconds, faststart, and the 50 MB limit. Oversized first output retries
  once at CRF 27 / 5 Mbps / 10 Mbps buffer; failed output is removed.
- Enforces the configured token on every endpoint, one active render, response
  `renderDurationMs`, and startup/5-minute sweeps for artifacts older than 30 minutes.
- Bundled tracks remain optional; the catalog is empty until licensed files and a
  `tracks.json` manifest are supplied. A synthetic test track verified catalog,
  fade/loop path, and AAC encoding without adding unlicensed audio.

## Verification

- `video-renderer`: `npm test` — 12 passed, 0 failed.
- `npm audit --omit=dev` and `npm audit --audit-level=moderate` — 0 vulnerabilities.
- `docker compose config --quiet`, `git diff --check`, and Docker image build passed.
- Docker live check: `/health` healthy; 15-second silent render completed in
  `10,140 ms`; streamed MP4 probed as 1080×1920 H.264/AAC yuv420p, 30 fps,
  15 seconds, 124,180 bytes, `hasFastStart=true`; cover streamed; repeated delete
  returned 204. A separate bundled-audio `slideleft` render also passed.
- Docker memory was limited to 2 GiB; RSS observed after render was 69.98 MiB
  (not a peak measurement).
- Unit/HTTP coverage includes token, busy guard, probe URL rejection, retry/reject,
  cleanup, temp sweep, streamed artifacts, track metadata, and transition offsets.

## Review

Medium two-pass review completed. The reported concern about multi-scene xfade
offsets was rejected: intermediate scene inputs are padded by the transition
duration, so cumulative offsets are correct. A real three-scene FFmpeg render
produced a 3-second compliant MP4, and a regression test asserts the padded input
durations and offsets.

## Deferred

- No royalty-free tracks are bundled; add only properly licensed files and accurate
  attribution to `video-renderer/assets/audio/`.
- `insta-api` delegation and `MAX_VIDEO_UPLOAD_SIZE` belong to Story 4.2; Studio and
  `automation_spec.md` closure belong to Story 4.3.
