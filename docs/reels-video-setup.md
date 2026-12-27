# Reels video renderer setup

The `video-renderer` service is a separate Node.js 22 worker with Playwright/Chromium,
FFmpeg, and ffprobe. It listens on port `3002`, runs one render at a time, and turns
the renderer's chrome-free 9:16 HTML frames into H.264/AAC MP4 files. The existing
`renderer` on port `3001` stays lightweight; it remains commented out in Compose and
must be started separately when testing the full HTML-to-video flow.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `VIDEO_RENDERER_URL` | `http://video-renderer:3002` | Internal URL for future `insta-api` delegation (Story 4.2). |
| `VIDEO_RENDERER_PORT` | `3002` | Loopback-only host port mapped to the worker's port 3002. |
| `VIDEO_RENDERER_TOKEN` | empty | Optional shared secret. When non-empty, every endpoint requires a matching `X-Renderer-Token` header. |

Copy `.env.example` to `.env` for Compose. Keep the token private; do not commit a
real value. The worker stores render artifacts under `/tmp/video-renderer`, removes
them on explicit delete, and sweeps entries older than 30 minutes at startup and
every five minutes. Compose limits the worker to 2 GB of memory.

## Run and verify locally

Build and start only the video worker:

```powershell
docker compose up --build video-renderer
```

Check `GET http://localhost:3002/health`. If `VIDEO_RENDERER_TOKEN` is configured,
send `X-Renderer-Token` for health checks and all other routes. Use `GET /audio-tracks`
to inspect available tracks. A silent 48 kHz stereo AAC stream is generated when
`audioTrackId` is absent or `"none"`.
Compose binds the host port to `127.0.0.1`; other Compose services continue to reach
the worker at `http://video-renderer:3002`.

To exercise real HTML input, run the lightweight renderer separately using its
instructions in `docs/renderer-ssr-and-pipeline-setup.md`, request a `9:16` Reel
render from `http://localhost:3001`, then send its HTML, `slideIds`, and per-scene
durations to `POST http://localhost:3002/render-reel`. Download the returned MP4
and cover from their artifact URLs, then call `DELETE /artifacts/{renderId}` when
they are no longer needed. `POST /probe` accepts a `video/mp4` multipart field named
`file` or an HTTPS `url`; HTTP URLs and URLs resolving to private addresses are
rejected.

## Optional audio

No tracks are included by default. To bundle royalty-free tracks you are authorized
to distribute, add the files and a `tracks.json` manifest with accurate license and
attribution details. See `video-renderer/assets/audio/README.md`. The service reads
track duration with ffprobe and applies fades; a missing track catalog never prevents
silent renders.

Generated files use H.264, `yuv420p`, AAC at 48 kHz stereo, `+faststart`, and
1080×1920 output, with 23–60 fps, 3–60 seconds, and a 50 MB hard limit. An oversized
first encode is retried once at a lower bitrate; a second oversized result is
rejected. The 50 MB cap leaves headroom beneath Cloudinary Free's 100 MB video limit.
This sidecar is independent of the later `insta-api` integration in Story 4.2.
Story 4.2 will consume `VIDEO_RENDERER_URL` from `insta-api` and add
`MAX_VIDEO_UPLOAD_SIZE=50MB` for direct Reel uploads; those API settings are not
configured by this sidecar-only story.
