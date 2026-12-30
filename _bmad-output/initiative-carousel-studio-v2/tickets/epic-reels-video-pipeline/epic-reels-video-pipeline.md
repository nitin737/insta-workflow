---
type: epic
title: "Reels Video Pipeline"
parent: initiative-carousel-studio-v2
covers: ["CAP-4"]
okrs: ["OKR-4"]
invariants: ["INV-2", "INV-4", "INV-5", "INV-6", "INV-7"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
companions:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/prd-epic-reels-video-pipeline/prd-epic-reels-video-pipeline.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml
  - docs/specs/automation_spec.md
after: ["epic-multi-account-publishing", "epic-single-image-story-formats"]
status: done
refined: true
risk: high
---

# Reels Video Pipeline

## Description

Build a decoupled `video-renderer` sidecar (`:3002`, Playwright + FFmpeg + `ffprobe`) producing Meta-compliant `9:16` H.264/AAC MP4 Reels both from fresh topic briefs and deterministically from existing carousel decks, stream MP4/cover assets to storage via Flyway `V4`, preview/scrub them in Studio, and publish through Meta `REELS` container flows on the linked Instagram account.

## Outcome

A solo operator generates fresh-prompt and deck-repurposed MP4 Reels (plus direct MP4 uploads) inside Studio, verifies Meta/Cloudinary spec compliance, previews with native scrubbing, and publishes unattended Reels with zero manual re-encoding.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-4 | Reels video delivery | `0` (no video dependencies in `renderer`) | `>= 1` valid H.264/AAC MP4 (`9:16`, Meta-compliant duration) produced from both a fresh prompt and an existing deck, passing dry-run container validation | `>= 1` unattended live Reel published via Graph API with audio/brand-kit outro and zero manual re-encoding (`<= 10%` terminal `PUBLISH_FAILED` across 10 consecutive runs) | Render p95 `< 90s` per 15–30s Reel with preview scrubbing inside Studio | `VideoProbe` snapshot (`ffprobe`), `renderDurationMs`, `jobs` status query (`media_format = 'REEL'`), and live dry-run/publish check at `E04` close | `1`, `2`, `3` |

## Invariants

Inherited from [initiative-carousel-studio-mvp.md](../../../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md#invariants): `MVP INV-1` (backwards compatibility), `MVP INV-2` (chrome-free exports), and `MVP INV-5` (graceful backend degradation).

- **INV-2 — Secret redaction:** Omit raw Instagram access tokens from every response, error message, SSE event, and log entry.
- **INV-4 — Account-routed publishing:** Publishing and insight fetches execute solely with the referenced `BrandKit` / `InstagramAccount` credentials, recording `PUBLISH_FAILED` when unavailable without global fallback.
- **INV-5 — Dry-run safety across formats:** WHILE `INSTAGRAM_DRY_RUN=true`, validate media URLs, format dimensions, codecs, duration, and container payloads without calling `media_publish` for `REEL`.
- **INV-6 — Legacy carousel preservation:** Requests omitting `mediaFormat` default to `CAROUSEL`.
- **INV-7 — Future tenant readiness:** Extended `jobs` rows persist `tenant_id` on every new, uploaded, or repurposed `REEL` job.

## Requirements

Adopted verbatim from [prd-epic-reels-video-pipeline.md](prd-epic-reels-video-pipeline/prd-epic-reels-video-pipeline.md#requirements) (`status: final`, `2026-12-27`):

- **E04-REQ-01 — Reel format selection and aspect lock (`INV-6`, `INV-7`):** `insta-api` shall accept `REEL` as a `mediaFormat` value with `aspectRatio` defaulted and locked to `9:16` (`1080×1920`). IF a `REEL` request specifies any other aspect ratio, THEN `insta-api` shall return `400 Bad Request`.
- **E04-REQ-02 — Audio track catalog discovery (`MVP INV-5`):** `insta-api` shall expose the bundled royalty-free audio track catalog to Studio. IF `video-renderer` is unreachable, THEN `insta-api` shall return `503 Service Unavailable` with an explicit error payload while Studio keeps local drafts and non-audio actions usable.
- **E04-REQ-03 — Duration bounds and async creation (`INV-7`):** WHEN an operator submits a fresh `REEL` generation request, `insta-api` shall accept an optional `targetDurationSeconds` validated to `3`–`60` seconds (default `20`), persist `tenant_id`, and return `202 Accepted` for asynchronous rendering.
- **E04-REQ-04 — Bounded fresh Reel storyboard:** `insta-api` shall generate fresh `REEL` storyboards containing `3`–`8` scenes (each clamped to `2.0`–`8.0` seconds, total `3.0`–`60.0` seconds), strip markdown code fences from any code snippets, and cap headlines at `100` characters to respect `9:16` safe zones. IF the model returns malformed output, THEN `insta-api` shall mark the job `FAILED` with a redacted error message.
- **E04-REQ-05 — Decoupled MP4 rendering with Brand Kit outro (`MVP INV-2`):** `insta-api` shall delegate Reel encoding to the standalone `video-renderer` worker reusing `9:16` chrome-free safe-zone slide frames (`>= 250px` top and bottom padding) and an optional `2.5s` Brand Kit outro card, while keeping the `:3001` HTML SSR service free of video dependencies.
- **E04-REQ-06 — Meta and Cloudinary spec compliance:** `video-renderer` and `insta-api` shall enforce MP4 output matching `1080×1920`, H.264 (`yuv420p`), AAC audio (`48 kHz` stereo), `23`–`60` fps, `3.0`–`60.0` seconds, `faststart` metadata, and `<= 52,428,800` bytes (`50 MB`). IF the first encode exceeds `50 MB`, THEN `video-renderer` shall re-encode once at a lower bitrate and return `400 Bad Request` without uploading if the retry still exceeds `50 MB`.
- **E04-REQ-07 — Audio mixing and silent AAC fallback:** WHEN a valid bundled `audioTrackId` is selected, `video-renderer` shall loop or trim the track with fade-in and fade-out. WHEN `audioTrackId` is absent or `"none"`, `video-renderer` shall synthesize a silent `48 kHz` stereo AAC track so every MP4 remains Meta-compliant.
- **E04-REQ-08 — Deterministic carousel-to-Reel repurposing (`INV-7`):** WHEN an operator repurposes a `COMPLETED`, `APPROVED`, or `PUBLISHED` `CAROUSEL` job to `REEL`, `insta-api` shall build the storyboard deterministically from the source job's `carouselJson` with zero LLM calls, persist `sourceJobId` and the source job's `tenant_id`, and return `202 Accepted` for async rendering. IF the source job is missing (`404`), lacks renderable slides (`400`), or specifies invalid routing (`400`), THEN `insta-api` shall reject the request without creating a job.
- **E04-REQ-09 — Pre-upload MP4 validation and storage cleanup:** WHEN a `REEL` is uploaded directly via multipart upload, `insta-api` shall require exactly `1` MP4 file (`<= 50 MB`, optional JPEG/PNG cover) and validate its video probe before uploading to object storage. IF probe validation fails OR rendering or storage fails partway through, THEN `insta-api` shall delete any temporary or orphaned assets and return an explicit error without keeping partial artifacts.
- **E04-REQ-10 — Account-routed `REELS` publishing and dry-run safety (`INV-4`, `INV-5`):** `insta-api` shall execute `REEL` publishing solely with the linked `BrandKit` / `InstagramAccount` credentials, validate HTTPS media URLs, `1080×1920`, H.264/AAC, `3`–`60s` duration, and `<= 50 MB` pre-flight, and skip Meta's `media_publish` endpoint while `INSTAGRAM_DRY_RUN=true`. IF linked account credentials are missing, expired, or disconnected, THEN `insta-api` shall mark the job `PUBLISH_FAILED` with a redacted error message (including under dry-run mode).
- **E04-REQ-11 — Live `REELS` container polling and failure handling (`INV-2`, `INV-4`):** In live mode, `insta-api` shall create a `REELS` container (`video_url`, `caption`, optional `cover_url`, `share_to_feed=true`), persist the container ID immediately, and poll container status for up to `30` attempts every `5s` (`150s` ceiling) before calling `media_publish`. IF Meta returns `ERROR`, `EXPIRED`, or times out, THEN `insta-api` shall keep the persisted container ID, transition the job to `PUBLISH_FAILED` with a redacted message, and allow idempotent retry.
- **E04-REQ-12 — Worker busy retry and unavailability error:** IF `video-renderer` responds `429` (busy, concurrency `= 1`), THEN `insta-api` shall retry once after `10s`. IF `video-renderer` remains busy or unreachable, THEN `insta-api` shall mark the job `FAILED` with an explicit error message naming `video-renderer`.
- **E04-REQ-13 — Minimal Studio `REEL` creation and repurpose controls (`MVP INV-5`):** `carousel-maker-ui` shall allow selecting `REEL` (with locked `9:16` notice, duration input, and audio track picker) on `/#/auto` and **Repurpose → Reel (9:16)** inside `QueueJobDrawer`. IF the audio-track catalog returns `503`, THEN `carousel-maker-ui` shall retain local drafts and allow queueing silent Reels.
- **E04-REQ-14 — Studio `REEL` badges, lineage, and preview scrubbing (`OKR-4`, `MVP INV-2`):** `carousel-maker-ui` shall display `REEL` format badges, duration, file size, optional `sourceJobId` lineage link, and a native HTML5 `<video controls preload="metadata">` preview player across `/queue` cards, calendar views, and `QueueJobDrawer`, with zero editor chrome inside video frames.
- **E04-REQ-15 (OKR-4) — Spec compliance and dry-run probe evidence:** `insta-api` shall record the verified `VideoProbe` snapshot (`width`, `height`, `videoCodec`, `audioCodec`, `pixFmt`, `frameRate`, `durationSeconds`, `fileSizeBytes`, `hasFastStart`) on every completed or uploaded `REEL` job, and log the pre-flight dry-run validation summary without calling `media_publish` (`INV-5`).
- **E04-REQ-16 (OKR-4) — Render latency measurement:** `video-renderer` and `insta-api` shall record `renderDurationMs` on every rendered `REEL` job so operators can verify p95 render time stays `< 90s` per `15`–`30s` Reel (`OKR-4` Excellent).
- **E04-REQ-17 (OKR-4) — Publish reliability measurement and spec close:** `insta-api` shall persist terminal `REEL` job statuses (`PUBLISHED` vs. `PUBLISH_FAILED`) queryable by `mediaFormat = 'REEL'` to verify `<= 10%` terminal failure across `10` consecutive runs (`OKR-4` Good). At `E04` close, the implementing engineer shall update `docs/specs/automation_spec.md` §3A–3C and §5 and add `docs/reels-video-setup.md`.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **1** (`4.1`) | Standalone `video-renderer` sidecar (`Playwright` + `FFmpeg` + `ffprobe`), bundled audio/silent AAC fallback, Docker Compose entry, and `docs/reels-video-setup.md` | `E04-REQ-05`, `E04-REQ-06`, `E04-REQ-07`, `E04-REQ-16` | `MVP INV-2` | `OKR-4` |
| **2** (`4.2`) | Flyway `V4`, streaming video storage, fresh + deterministic `/repurpose` Reel generation, direct MP4 upload probe, and account-routed `REELS` Meta publishing | `E04-REQ-01`, `E04-REQ-02`, `E04-REQ-03`, `E04-REQ-04`, `E04-REQ-08`, `E04-REQ-09`, `E04-REQ-10`, `E04-REQ-11`, `E04-REQ-12`, `E04-REQ-15` | `INV-2`, `INV-4`, `INV-5`, `INV-6`, `INV-7` | `OKR-4` |
| **3** (`4.3`) | Studio `REEL` selector (`/#/auto`), `/queue` badges + lineage + HTML5 `<video>` scrubbing + Repurpose → Reel action, `OKR-4` verification suite, and `automation_spec.md` close | `E04-REQ-13`, `E04-REQ-14`, `E04-REQ-17` | `MVP INV-1`, `MVP INV-2`, `MVP INV-5` | `OKR-4` |

## Done when

- Fresh-prompt and deck-repurposed Reels each produce a valid H.264/AAC `9:16` MP4 (`3–60s`, `<= 50 MB`, `faststart`) verified with `ffprobe` and persisted in `jobs.reel_spec_json` (`OKR-4` Passable).
- Meta `REELS` container publishing passes dry-run validation (`INV-5`) and live publish check when credentials are configured, with `<= 10%` terminal `PUBLISH_FAILED` rate across 10 runs for Good.
- Render p95 stays `< 90s` per `15–30s` Reel with working HTML5 `<video>` scrubbing in Studio (`OKR-4` Excellent).
- Video rendering runs in decoupled `video-renderer` (`:3002`, `mem_limit: 2g`, concurrency `= 1`) without bloating `:3001` `renderer` or `insta-api` JVM.
- `docs/reels-video-setup.md` and `docs/specs/automation_spec.md` §3A–3C and §5 are up to date, and all affected checks pass (`video-renderer` tests, `insta-api` `.\gradlew.bat test`, `renderer` `npm test`, `carousel-maker-ui` `node --test`, `tsc --noEmit`, `oxlint`, `vite build`).

## Boundaries

- Non-goal: AI voiceover cloning or avatar presenters.
- Non-goal: Cross-platform vertical video publishing (YouTube Shorts, TikTok).
- Non-goal: Cloud worker deployment for `video-renderer` (local Docker Compose only during `E04`).
- Non-goal: Custom transition pickers or timeline editors in Studio; no standalone UX companion doc (`DESIGN.md` governs minimal controls).
- Touch point: `renderer` (`:3001`) — remains lightweight HTML/SVG SSR; video rendering lives in `video-renderer` (`:3002`).
- Touch point: `E02` (`instagram_accounts`, `InstagramCredentialResolver`, `SecretRedactor`) and `E03` (Flyway `V3`, `9:16` safe-zone frames, `/repurpose` contract) — both built, awaiting merge/sign-off.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md`, section Capabilities (`CAP-4`)
- prd — `_bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md`, sections OKRs (`OKR-4`), Epic map (`E04`)
- prd-epic — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/prd-epic-reels-video-pipeline/prd-epic-reels-video-pipeline.md`, sections Requirements, Chunky story slice map
- architecture — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md`, sections Story seam contracts, Data schema and migrations, Invariants and decisions (`AD-8`–`AD-15`)
- contract — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml`
- design — `carousel-maker-ui/DESIGN.md`
- spec — `docs/specs/automation_spec.md`, sections 3A, 3B, 3C, 5

## Notes

- Decision: 2026-12-27 — **OQ-2 resolved (`AD-8`):** Decoupled Playwright/Chromium + FFmpeg `video-renderer` sidecar (`:3002`, concurrency `= 1`) reusing `renderer` (`:3001`) `9:16` HTML frames.
- Decision: 2026-12-27 — **OQ-4 resolved (`AD-9`):** Bundled royalty-free local audio beds with fade-in/out + silent stereo AAC fallback (`anullsrc`).
- Decision: 2026-12-27 — **OQ-5 resolved (`AD-10`):** Local Docker Compose (`3002:3002`, `mem_limit: 2g`, concurrency `= 1`) during `E04`; Cloudinary Free `100 MB` cap with `<= 50 MB` and `3–60s` MP4 output cap.
- Decision: 2026-12-27 — **No standalone `ux-epic` companion:** Minimal Studio `REEL` controls (locked `9:16`, duration, audio picker, native HTML5 `<video controls preload="metadata">`, existing format badges & inline banners) follow `carousel-maker-ui/DESIGN.md` directly (per finalized `prd-epic-reels-video-pipeline.md` Assumptions #1).
- Decision: 2026-12-27 — **Adopted 3 sequential vertical slices (`4.1 → 4.2 → 4.3`) verbatim from finalized `prd-epic-reels-video-pipeline.md`:** `4.1` = `video-renderer` sidecar + FFmpeg/ffprobe + audio/silent fallback + Compose + setup doc; `4.2` = Flyway `V4` + streaming storage + fresh/repurpose/upload APIs + `REELS` Meta publish; `4.3` = Studio `REEL` UI + `<video>` scrubbing + `OKR-4` checks + `automation_spec.md` close.
- Decision: 2026-12-27 — **Story `4.1` and `4.2` `risk: high`:** FFmpeg/Playwright resource/codec compliance (`4.1`) and Flyway `V4` + streaming 50 MB upload + live Meta `REELS` publishing (`4.2`); `4.3` is `risk: low`.
- Decision: 2026-12-27 — **Dependency pin:** `E02` and `E03` stories (`2.1`–`2.3`, `3.1`–`3.3`) are built (state: `review`); `4.2` and `4.3` rely on `E03` V3/repurpose/UI contracts already on `feat/story-3-3-studio-static-formats-ui`.
- Open question: **E04-OQ-1** — Select 3–5 license-clean royalty-free audio tracks with attribution in `video-renderer/assets/audio/README.md` (Owner: User / Dev; needed before `4.1` build; non-blocking because silent stereo AAC fallback keeps rendering runnable).
- Closure: 2026-12-27 — Closed `done` by user confirmation (`accepted-with-open-items` per `epic-reels-video-pipeline-retrospective.md`); stories `4.1`, `4.2`, and `4.3` marked `done`. Note: upstream `E03` remains open pending `bmad-retrospective`, while its code/contracts (`V3`, `9:16` frames, `/repurpose`) are built and verified in live Docker Compose E2E (`114a21ae-9395-460f-b913-350078be069e`). Remaining open items: fresh-prompt live Reel E2E, live non-dry-run Meta `REELS` publish (`OKR-4` Good), interactive browser `<video>` scrubbing / `503` banner click-through, and `E04-OQ-1` bundled royalty-free audio tracks.
- Note: 2026-12-30 — **`E04-OQ-1` archived:** Bundled royalty-free audio tracks deferred and archived by user request to [`_bmad-output/.archive/e04-oq-1-bundled-audio-tracks/e04-oq-1-bundled-audio-tracks.md`](../../../.archive/e04-oq-1-bundled-audio-tracks/e04-oq-1-bundled-audio-tracks.md). Silent 48 kHz stereo AAC fallback (`anullsrc`) and optional `tracks.json` loading remain unchanged.
