<!-- Verified 2026-12-27 against b78bb05. -->

# video-renderer

Decoupled Node.js 22 sidecar (Playwright/Chromium + FFmpeg + `ffprobe`) turning chrome-free `9:16` HTML frames into Meta-compliant H.264/AAC MP4 Reels.

## Where things are

- Setup doc: `docs/reels-video-setup.md`.
- Optional bundled audio catalog instructions: `video-renderer/assets/audio/README.md`.

## Running and verifying

- Test: `npm test` (`node --test`).
- Default port: `3002` (bound to loopback `127.0.0.1:3002:3002` in `docker-compose.yml`; other Compose services reach `http://video-renderer:3002`).

## Contracts & pitfalls

- Enforces concurrency `= 1` (`429` when busy), `3–8` scenes (`2.0–8.0s` each), total `3.0–60.0s`, `1080×1920`, `h264`/`aac` (`yuv420p`, `48 kHz` stereo, `+faststart`), and `<= 50 MB` (retries once at lower bitrate before failing).
- When `VIDEO_RENDERER_TOKEN` is non-empty, every endpoint (including `/health`) requires matching `X-Renderer-Token`.
- When isolating scenes by inner `#slide-N`, keep the enclosing `.slide-wrapper` visible (`target.closest('.slide-wrapper') ?? target`).
