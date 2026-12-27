---
id: 1
type: story
title: "Build decoupled video-renderer sidecar with FFmpeg, ffprobe, audio fallback, and setup doc"
parent: "epic-reels-video-pipeline"
covers: ["E04-REQ-05", "E04-REQ-06", "E04-REQ-07", "E04-REQ-16"]
okrs: ["OKR-4"]
invariants: ["MVP INV-2"]
context:
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml
  - docker-compose.yml
  - renderer/Dockerfile
  - renderer/src/renderer/renderTemplate.tsx
  - .env.example
after: []
refined: false
hitl: false
risk: high
---

# Build decoupled video-renderer sidecar with FFmpeg, ffprobe, audio fallback, and setup doc

## Description

Create the standalone `video-renderer/` Node.js + Playwright/Chromium + FFmpeg/ffprobe HTTP sidecar (`:3002`, concurrency `= 1`) that turns chrome-free `9:16` SSR HTML frames into Meta- and Cloudinary-compliant H.264/AAC MP4 Reels without touching the lightweight `:3001` HTML `renderer` or bloating `insta-api`:

- **Endpoints & auth:** Implement `GET /health`, `GET /audio-tracks`, `POST /render-reel`, `GET /artifacts/{renderId}`, `GET /artifacts/{renderId}/cover`, `DELETE /artifacts/{renderId}`, and `POST /probe`, enforcing `X-Renderer-Token` whenever `VIDEO_RENDERER_TOKEN` is set.
- **Compliance, audio & hygiene:** Enforce `1080×1920`, H.264 `yuv420p`, `48 kHz` stereo AAC, `23–60` fps, `3.0–60.0s`, `+faststart`, `<= 50 MB` (one lower-bitrate retry), bundled audio fade-in/out or silent `anullsrc` fallback, `renderDurationMs` telemetry, and `30 min` + startup temp sweeps in `/tmp/video-renderer`.
- **Ops & docs:** Add `video-renderer` to `docker-compose.yml` (`3002:3002`, `mem_limit: 2g`, `/health` check), document env vars in `.env.example`, and create `docs/reels-video-setup.md` (per root `AGENTS.md`).

## Requirements

- **E04-REQ-05 — Decoupled rendering sidecar (`MVP INV-2`, `AD-8`):** `video-renderer` shall expose `POST /render-reel` on port `3002` (concurrency `= 1`) capturing chrome-free `1080×1920` PNG frames from supplied `9:16` HTML (`slideIds[]` plus optional `2.5s` `outroHtml`) without adding FFmpeg or video dependencies to `:3001` `renderer` or `insta-api`.
- **E04-REQ-05 — Worker auth & busy guard (`AD-15`):** IF `VIDEO_RENDERER_TOKEN` is non-empty AND a request lacks a matching `X-Renderer-Token` header, THEN `video-renderer` shall return `401 Unauthorized`. IF a render is already active when `POST /render-reel` arrives, THEN `video-renderer` shall return `429 Too Many Requests`.
- **E04-REQ-06 — Meta & Cloudinary MP4 compliance (`AD-10`):** `video-renderer` shall encode MP4 output matching `1080×1920`, `h264`, `yuv420p`, `aac` (`48 kHz` stereo), `23`–`60` fps (default `30`), `3.0`–`60.0` seconds, `faststart` (`moov` before `mdat`), and `<= 52,428,800` bytes (`50 MB`), extract a JPEG cover frame, and return the `ffprobe`-verified `VideoProbe`.
- **E04-REQ-06 — Over-50 MB bitrate retry & rejection (`AD-10`):** IF the initial encode exceeds `52,428,800` bytes, THEN `video-renderer` shall re-encode once at a lower bitrate (`-crf 27 -maxrate 5M -bufsize 10M`). IF the retry still exceeds `52,428,800` bytes, THEN `video-renderer` shall delete the temp directory and return `400 Bad Request` naming the size limit.
- **E04-REQ-06 — External probe & SSRF guard (`AD-15`):** `video-renderer` shall expose `POST /probe` accepting either multipart `video/mp4` (`file`) or `{ "url": "https://..." }`, returning `VideoProbe` on valid MP4s. IF `{ url }` uses a non-HTTPS scheme OR media is unreadable/non-MP4, THEN `video-renderer` shall return `400 Bad Request`.
- **E04-REQ-07 — Audio track catalog & silent AAC fallback (`AD-9`):** `video-renderer` shall serve bundled royalty-free tracks from `assets/audio/` via `GET /audio-tracks`, loop or trim a valid `audioTrackId` with fade-in and fade-out, and synthesize a silent `48 kHz` stereo AAC track (`anullsrc`) WHEN `audioTrackId` is omitted or `"none"`.
- **E04-REQ-16 (OKR-4) — Render latency & artifact streaming (`AD-14`):** `video-renderer` shall return `renderDurationMs` on every `POST /render-reel` response, stream binary MP4/JPEG via `GET /artifacts/{renderId}` and `/cover` (no Base64), delete `/tmp/video-renderer/{renderId}` on `DELETE /artifacts/{renderId}` (`204 No Content`, idempotent on `404`), and sweep temp artifacts older than `30` minutes on startup and on a periodic timer.

## Invariants & Boundaries

- Binding invariants: `MVP INV-2` (chrome-free exports)
- Must not change: `renderer/` (`:3001`) `package.json`, `Dockerfile`, or SSR HTML output; `insta-api/` Java source (integration lands in Story `4.2`); existing `docker-compose.yml` services (only add `video-renderer`, noting `renderer` remains commented out unless explicitly enabled).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-05 | `POST /render-reel` with `9:16` HTML + `outroHtml`; concurrent 2nd call; missing `X-Renderer-Token` when configured | 1st returns `200` with `renderId`, `artifactUrl`, `coverUrl`, `probe`, `renderDurationMs`; 2nd returns `429`; bad token returns `401` | `video-renderer` unit/HTTP tests |
| E04-REQ-06 | `POST /render-reel` + `ffprobe` on streamed MP4; `POST /probe` with `http://` URL; simulated `> 50 MB` pass 1 & pass 2 | MP4 matches `1080×1920`, `h264`, `aac`, `yuv420p`, `3–60s`, `hasFastStart=true`, `<= 50 MB`; `http://` returns `400`; pass 1 > 50 MB triggers 1 retry, pass 2 > 50 MB returns `400` with temp dir deleted | `video-renderer` tests + live FFmpeg/ffprobe check |
| E04-REQ-07 | `GET /audio-tracks` and `POST /render-reel` with `audioTrackId: "none"` (and with bundled track if present) | `audioTrackUsed: "silent"` produces `48 kHz` stereo `aac` stream; valid track applies fade-in/out | `video-renderer` tests |
| E04-REQ-16 | Measure `renderDurationMs`, `GET /artifacts/{id}`, `DELETE /artifacts/{id}`, repeat `DELETE` | `renderDurationMs > 0`; `GET` streams `video/mp4`; `DELETE` removes dir and returns `204` idempotently | `video-renderer` HTTP tests |

Verify: Start `video-renderer` (locally or via `docker compose up --build video-renderer`), call `GET /health` (`200`), run one 15s `POST /render-reel` with silent fallback, probe the downloaded MP4 with `ffprobe`, confirm `renderDurationMs < 90000` (`OKR-4` Excellent), and confirm `DELETE /artifacts/{renderId}` returns `204`.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline.md`, section Requirements
- architecture — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md`, sections Story seam contracts §1, Component and state flows (FFmpeg recipe), Invariants and decisions (`AD-8`, `AD-9`, `AD-10`, `AD-14`, `AD-15`), Stack
- contract — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml`
- compose — `docker-compose.yml`
- env — `.env.example`

## Notes

- High-risk extra check (`risk: high`): Execute one real end-to-end `1080×1920` `15–20s` render inside the built Docker image (or local Playwright + FFmpeg) and confirm peak RSS stays under `2g` and `ffprobe` verifies `moov` atom precedes `mdat` (`hasFastStart: true`).
- Open question: **E04-OQ-1** — Add 3–5 license-clean royalty-free audio tracks with attribution in `video-renderer/assets/audio/README.md` (Owner: User / Dev; non-blocking because silent stereo AAC fallback keeps rendering runnable).
- Note: `renderer` (`:3001`) is currently commented out in `docker-compose.yml`; Story `4.1` creates `docs/reels-video-setup.md` explaining how to run `renderer` + `video-renderer` together for local `E04` verification (and notes `E04-REQ-05`'s `insta-api` delegation client lands in Story `4.2`).
