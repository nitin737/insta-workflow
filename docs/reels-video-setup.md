# Reels video renderer setup

The `video-renderer` service is a separate Node.js 22 worker with Playwright/Chromium,
FFmpeg, and ffprobe. It listens on port `3002`, runs one render at a time, and turns
`renderer`'s chrome-free `9:16` HTML frames into Meta-compliant H.264/AAC MP4 files.
The existing `renderer` on port `3001` stays lightweight; it remains commented out in
Compose and must be started separately when testing the full HTML-to-video flow.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `VIDEO_RENDERER_URL` | `http://video-renderer:3002` | Internal URL used by `insta-api`'s `VideoRendererClient` (`app.video-renderer.url`). |
| `VIDEO_RENDERER_PORT` | `3002` | Loopback-only host port mapped to the worker's port `3002`. |
| `VIDEO_RENDERER_TOKEN` | empty | Optional shared secret. When non-empty, every endpoint requires a matching `X-Renderer-Token` header. |
| `MAX_VIDEO_UPLOAD_SIZE` | `50MB` | Max multipart MP4 upload size for `REEL` uploads (`spring.servlet.multipart.max-file-size` and `app.upload.max-video-size`). |
| `MAX_UPLOAD_FILE_SIZE` | `15MB` | Separate image upload cap (`app.upload.max-image-size`); static JPEG uploads still enforce Instagram's `8 MB` limit. |
| `MAX_UPLOAD_REQUEST_SIZE` | `60MB` | Overall multipart request cap (`spring.servlet.multipart.max-request-size`). |
| `INSTAGRAM_REEL_POLL_MAX_ATTEMPTS` | `30` | Live Meta `REELS` container status polling attempts (`instagram.reel-poll-max-attempts`). |
| `INSTAGRAM_REEL_POLL_INTERVAL_MS` | `5000` | Interval between Meta `REELS` container polls (`150s` ceiling at defaults). |

Copy `.env.example` to `.env` for Compose. Keep `VIDEO_RENDERER_TOKEN` private; do not
commit a real value. The worker stores render artifacts under `/tmp/video-renderer`,
removes them on explicit `DELETE /artifacts/{renderId}`, and sweeps entries older than
30 minutes at startup and every five minutes. Compose limits the worker to 2 GB of memory.

## End-to-end flow (`insta-api` + `video-renderer` + Studio)

1. **Audio catalog (`GET /api/v1/reels/audio-tracks`):** `insta-api` proxies
   `video-renderer`'s `GET /audio-tracks`. When `video-renderer` is unreachable,
   `insta-api` returns `503 Service Unavailable`; Studio keeps local drafts and Brand
   Kits intact and allows queueing silent (`"none"`) Reels.
2. **Fresh & repurposed generation:** `POST /api/v1/carousels` (`mediaFormat: "REEL"`)
   and `POST /api/v1/carousels/{jobId}/repurpose` (`targetFormat: "REEL"`, zero LLM
   calls from source `carouselJson`) lock `aspectRatio` to `9:16`, validate duration
   `3–60s` (default `20s`), and return `202 Accepted`. `ReelRenderingService` renders
   each scene as a chrome-free `9:16` `story` frame via `renderer` (`:3001`), rewrites
   unique `slide-N-wrap`/`slide-N` IDs and `N / total` counters, sends HTML + optional
   `2.5s` Brand Kit outro to `video-renderer`, streams the MP4 to a temp file, uploads
   via `StorageService.saveVideo(Path, String)` (`resource_type: "video"` on Cloudinary;
   `./output/<name>.mp4` locally), and always deletes temp files and sidecar artifacts
   in `finally`.
3. **Direct MP4 upload:** `POST /api/v1/carousels/upload` (`mediaFormat=REEL`) streams
   the uploaded MP4 (`<= 50 MB`, optional JPEG/PNG `cover`) to a temp file and validates
   it via `video-renderer` `POST /probe` (non-buffered `JdkClientHttpRequestFactory`)
   before uploading anything to storage. Unreachable `video-renderer` returns `503`;
   partial failures clean up uploaded cover/video assets.
4. **Publishing & dry-run safety:** `InstagramPublisherService.publish(Job)` checks
   HTTPS `videoUrl` (and optional HTTPS `coverUrl`), `VideoProbe` compliance
   (`1080×1920`, `h264`, `aac`, `yuv420p`, `23–60` fps, `3–60s`, `<= 50 MB`,
   `faststart`), and resolves per-account credentials strictly through
   `InstagramCredentialResolver` (`INV-4`). When `INSTAGRAM_DRY_RUN=true`, it logs a
   validated `[DRY RUN]` summary and never calls `media_publish` (`INV-5`). Live mode
   posts `media_type=REELS`, `share_to_feed=true`, persists `instagramContainerId`
   before polling (`30 × 5s`), and retains `instagramContainerId` on `ERROR`/`EXPIRED`/timeout.
5. **Studio preview:** `carousel-maker-ui` exposes `REEL` controls on `/#/auto`,
   `REEL` badges / duration / file size / `sourceJobId` lineage across `/#/queue` and
   calendar views, a native HTML5 `<video controls preload="metadata">` scrubber inside
   `QueueJobDrawer`, and **Repurpose → Reel (9:16)** inside `RepurposeModal`.

## Run and verify locally

Build and start the video worker:

```powershell
docker compose up --build video-renderer
```

Check `GET http://localhost:3002/health`. If `VIDEO_RENDERER_TOKEN` is configured, send
`X-Renderer-Token` on every request. Compose binds the host port to `127.0.0.1`; other
Compose services reach the worker at `http://video-renderer:3002`.

## Optional audio

No tracks are bundled by default. To bundle royalty-free tracks you are authorized to
distribute, add the files and a `tracks.json` manifest with accurate license and
attribution details (see `video-renderer/assets/audio/README.md`). A missing track
catalog never prevents silent `48 kHz` stereo AAC renders.

Generated files enforce H.264, `yuv420p`, AAC `48 kHz` stereo, `+faststart`, `1080×1920`,
`23–60` fps, `3–60` seconds, and a `50 MB` cap (retrying once at lower bitrate before
failing), leaving `2×` headroom beneath Cloudinary Free's `100 MB` video upload limit.
