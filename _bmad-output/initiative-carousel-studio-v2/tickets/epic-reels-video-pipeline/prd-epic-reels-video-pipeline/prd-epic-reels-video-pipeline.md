---
title: "E04 — Reels Video Pipeline: Epic PRD"
template: prd-epic
version: 1.2.0
status: final
created: "2026-12-27"
updated: "2026-12-27"
sources:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/arch-epic-reels-video-pipeline/contract.yaml
  - docs/specs/automation_spec.md
---

# E04 — Reels Video Pipeline: Epic PRD

## Table of Contents

- [Context](#context) — Parent alignment, `OKR-4` target band, inherited invariants, and scope boundaries.
- [Journeys and flows](#journeys-and-flows) — Fresh Reel, carousel-to-Reel repurpose, direct MP4 upload, and publishing flows (`E04-UJ-1`–`E04-UJ-3`).
- [Requirements](#requirements) — Atomic EARS requirements (`E04-REQ-01`–`E04-REQ-17`) covering behavior, failure modes, and `OKR-4` measurements.
- [Rules, edge cases and failure modes](#rules-edge-cases-and-failure-modes) — Validation bounds, retries, busy/timeout behavior, and job lifecycle states.
- [Instrumentation](#instrumentation) — Concrete signals proving `OKR-4` Passable, Good, and Excellent bands.
- [Seams](#seams) — Dependencies on `E02`, `E03`, internal rendering, storage, LLM, and Meta Graph API.
- [Product specifics](#product-specifics) — Storyboard LLM guardrails and minimal Studio preview conventions.
- [Changes to the parent](#changes-to-the-parent) — Proposed doc-sync deltas for stale resolved `OQ`s in parent files.
- [Chunky story slice map](#chunky-story-slice-map) — Recommended 3-story vertical slice plan with 100% requirement and invariant coverage.
- [Open questions](#open-questions) — Remaining build-time item (`E04-OQ-1`).
- [Assumptions](#assumptions) — Defaults proposed for `E04` pending user confirmation.

## Context

This epic delivers **Reels video pipeline (`CAP-4`)** under [prd-carousel-studio-v2.md](../../../prd-carousel-studio-v2.md#capabilities-matrix) and [epic-reels-video-pipeline.md](../epic-reels-video-pipeline.md). Its objective is to let a solo operator generate, repurpose, upload, preview, and publish Meta-compliant `9:16` MP4 Reels without leaving Carousel Studio or re-encoding video by hand.

- **Target outcome:** [Reels video delivery (`OKR-4` → `Excellent`)](../../../prd-carousel-studio-v2.md#okrs) — Passable (fresh and deck-repurposed H.264/AAC `9:16` MP4 passing dry-run container validation), Good (`>= 1` unattended live Reel with audio and Brand Kit outro and `<= 10%` terminal `PUBLISH_FAILED` across 10 consecutive runs), and Excellent (render p95 `< 90s` per 15–30s Reel with preview scrubbing inside Studio).
- **Binding invariants (inherited from parent [Invariants](../../../prd-carousel-studio-v2.md#invariants)):**
  - Account-routed publishing (`INV-4`) — execute publishing and insight fetches solely with the linked `BrandKit` / `InstagramAccount` credentials; never fall back to a global account.
  - Secret redaction (`INV-2`) — omit raw Instagram access tokens from every response, error message, and log entry.
  - Dry-run safety across formats (`INV-5`) — while `INSTAGRAM_DRY_RUN=true`, validate URLs, dimensions, codecs, duration, and payloads without calling `media_publish` for `REEL`.
  - Legacy carousel preservation (`INV-6`) — requests omitting `mediaFormat` default to `CAROUSEL`.
  - Future tenant readiness (`INV-7`) — persist `tenant_id` on every new or repurposed `REEL` job row.
  - Inherited MVP guardrails: backwards compatibility (`MVP INV-1`), chrome-free exports (`MVP INV-2`), and graceful backend degradation (`MVP INV-5`).
- **Pre-requisites:** `E02` (account registry, `Job.mediaFormat`, isolated publishing) and `E03` (Flyway `V3` `sourceJobId`/`aspectRatio`, `9:16` safe-zone frames, `/repurpose` contract). Technical design is already settled in [arch-epic-reels-video-pipeline.md](../arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md) (`AD-8`–`AD-15`).
- **Out of scope for `E04`:**
  - AI voiceover cloning and avatar presenters (parent non-goal).
  - Cross-platform vertical video publishing such as YouTube Shorts or TikTok (parent non-goal).
  - Cloud deployment for the video rendering worker (runs in local Docker Compose only during `E04`).
  - Custom transition-style pickers or timeline editors in Studio (uses deterministic transitions + native browser video scrubbing).
  - A standalone UX companion specification (`DESIGN.md` patterns govern the minimal Studio controls).

## Journeys and flows

### E04-UJ-1 — Generate a fresh Reel from a topic brief

**Protagonist:** Solo operator running two niche Instagram accounts inside Carousel Studio.
**Starts at:** `/#/auto` with an active `BrandKit` linked to an `InstagramAccount`.

1. The operator selects `MediaFormat` = `REEL` (`aspectRatio` locks to `9:16`), picks an optional bundled royalty-free audio track (or `No audio / silent`), sets a target duration between `3` and `60` seconds (default `20s`), and enters a topic brief (`E04-REQ-01`, `E04-REQ-02`, `E04-REQ-03`).
2. `insta-api` validates the request, persists a `PENDING` `REEL` job carrying `tenant_id`, returns immediately for async rendering, generates a `3`–`8` scene storyboard, renders chrome-free `1080×1920` safe-zone frames plus a `2.5s` Brand Kit outro card, encodes a Meta-compliant H.264/AAC MP4 with audio fade or silent stereo AAC, and retries once after `10s` if `video-renderer` is busy (`E04-REQ-04`, `E04-REQ-05`, `E04-REQ-06`, `E04-REQ-07`, `E04-REQ-12`).
3. **Value moment:** The operator opens the completed job in `/queue`, sees the `REEL` badge, duration (`20.0s`), file size (for example `11.4 MB`), and scrubbed preview inside an HTML5 player showing safe-zone-clean typography and the Brand Kit outro (`E04-REQ-14`, `E04-REQ-15`, `E04-REQ-16`).
4. **Resolution:** The operator approves (and optionally schedules) the Reel; `insta-api` runs pre-flight validation against the linked account and either logs the dry-run payload (`INV-5`) or publishes the live Reel with `share_to_feed=true` (`E04-REQ-10`, `E04-REQ-11`, `E04-REQ-15`).

### E04-UJ-2 — Repurpose an existing carousel deck into an animated Reel

**Protagonist:** Solo operator who already approved or published a 6-slide `CAROUSEL` deck.
**Starts at:** `QueueJobDrawer` on `/queue`.

1. On a `COMPLETED`, `APPROVED`, or `PUBLISHED` `CAROUSEL` job, the operator clicks **Repurpose → Reel (9:16)**, optionally picks an audio track, target duration, outro toggle (default `ON`), target account, or schedule, and submits (`E04-REQ-08`, `E04-REQ-13`).
2. `insta-api` derives the storyboard **deterministically** from the source deck's existing slides (zero LLM call), creates a linked `REEL` job with `sourceJobId` and the source job's `tenant_id`, returns immediately, and renders the animated `9:16` MP4 (`E04-REQ-05`, `E04-REQ-06`, `E04-REQ-08`, `E04-REQ-12`).
3. **Value moment:** Within `< 90s`, the operator previews the deck-faithful Reel in `/queue`, sees its lineage link back to the source carousel, and notices zero re-editing or re-encoding is required (`E04-REQ-14`, `E04-REQ-16`).
4. **Resolution:** The operator approves and publishes (dry-run or live) through the linked `InstagramAccount` (`E04-REQ-10`, `E04-REQ-11`).

### E04-UJ-3 — Upload a pre-made MP4 Reel directly for queueing and publishing

**Protagonist:** Solo operator with an externally edited `9:16` MP4 Reel.
**Starts at:** Direct Studio upload flow targeting `/api/v1/carousels/upload`.

1. The operator selects `REEL`, uploads one MP4 file (`<= 50 MB`) with an optional JPEG/PNG cover image, caption, and target `BrandKit` / `InstagramAccount` (`E04-REQ-09`, `E04-REQ-14`).
2. `insta-api` probes the uploaded MP4 before saving it to external storage, verifying `1080×1920`, H.264/AAC, `yuv420p`, `23`–`60` fps, `3`–`60s` duration, `<= 50 MB`, and `faststart` metadata (`E04-REQ-06`, `E04-REQ-09`).
3. **Value moment:** Valid uploads store once and enter `/queue` immediately ready for approval; invalid MP4s fail with an explicit field-level reason and leave zero orphaned media files in storage (`E04-REQ-09`, `E04-REQ-14`, `E04-REQ-15`).

```mermaid
flowchart TD
    S["Start: Operator chooses REEL"] --> E{"Entry path"}
    E -->|Fresh topic brief| F["E04-UJ-1: LLM storyboard (3-8 scenes) + Brand Kit outro"]
    E -->|Existing Carousel Job| R["E04-UJ-2: Deterministic storyboard (0 LLM calls, sourceJobId)"]
    E -->|External MP4 file| U["E04-UJ-3: Probe MP4 before upload (<=50 MB, 9:16, H.264/AAC)"]
    F --> V["video-renderer (:3002): 9:16 PNG frames -> FFmpeg MP4 + JPEG cover"]
    R --> V
    V --> P["Probe compliance -> stream to storage -> cleanup temp files"]
    U --> Q["/queue: REEL badge, preview scrubbing, Approve / Schedule"]
    P --> Q
    Q --> G{"INSTAGRAM_DRY_RUN?"}
    G -->|true| D["Validate specs + account creds; skip media_publish (INV-5)"]
    G -->|false| L["Create REELS container -> poll <=150s -> publish (INV-4)"]
```

## Requirements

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

## Rules, edge cases and failure modes

| Case | Behavior | Enforced by |
| --- | --- | --- |
| `mediaFormat` omitted or blank | Defaults to `CAROUSEL`; existing `1:1`/`4:5`/`9:16` static behavior unchanged | `INV-6` |
| `REEL` requested with `1:1` or `4:5` | Rejected with `400 Bad Request` before calling LLM or creating a job | `E04-REQ-01` |
| `targetDurationSeconds` outside `3`–`60` | Rejected with `400 Bad Request` (default `20` when omitted) | `E04-REQ-03` |
| Malformed LLM storyboard JSON | Job transitions to `FAILED` with redacted error; local drafts untouched (`MVP INV-5`) | `E04-REQ-04` |
| Render output `> 50 MB` on pass 1 | Re-encoded once at lower bitrate; if still `> 50 MB`, rejected with `400` and zero upload | `E04-REQ-06` |
| `audioTrackId` omitted or `"none"` | Silent `48 kHz` stereo AAC synthesized so MP4 stays Meta-compliant | `E04-REQ-07` |
| Repurpose source job has no slides / wrong ID | `400` / `404` returned without creating a job row | `E04-REQ-08` |
| Repurpose called with `SINGLE_IMAGE` / `STORY` | Preserves `E03`'s synchronous `201 Created` behavior | `E04-REQ-08` |
| Direct MP4 upload fails probe or != 1 video | Rejected with `400` before touching object storage | `E04-REQ-09` |
| `video-renderer` returns `429` busy | One retry after `10s`; fails explicitly if still busy/unreachable | `E04-REQ-12` |
| Linked account token missing/expired/disconnected | Transitions to `PUBLISH_FAILED` (redacted), even while `INSTAGRAM_DRY_RUN=true` | `E04-REQ-10` |
| Meta `REELS` poll `ERROR` / `EXPIRED` / `150s` timeout | Preserves container ID, marks `PUBLISH_FAILED`, allows idempotent retry | `E04-REQ-11` |
| Temp artifacts left after crash or upload error | Deleted in `finally` plus startup and `30 min` TTL sweep in `video-renderer` | `E04-REQ-09` |

```mermaid
stateDiagram-v2
    [*] --> PENDING : POST /carousels (REEL) or /repurpose
    PENDING --> GENERATING : fresh prompt (LLM storyboard)
    PENDING --> RENDERING : repurposed (deterministic storyboard)
    GENERATING --> RENDERING : valid 3-8 scenes
    GENERATING --> FAILED : malformed LLM output
    RENDERING --> COMPLETED : probe passes + MP4/cover stored
    RENDERING --> FAILED : busy after retry / unreachable / >50 MB / probe fail
    COMPLETED --> APPROVED : operator approves (+ optional schedule)
    APPROVED --> APPROVED : dry-run validation passes (INV-5)
    APPROVED --> PUBLISHING : live publish claimed
    PUBLISHING --> PUBLISHED : poll FINISHED -> media_publish
    PUBLISHING --> PUBLISH_FAILED : bad creds / container ERROR / 150s timeout
    PUBLISH_FAILED --> APPROVED : retry (optional resetContainer)
```

## Instrumentation

| `OKR-4` Band | Metric / Signal | Target | Where Read |
| --- | --- | --- | --- |
| **Passable** | `VideoProbe` JSON snapshot on fresh + repurposed `REEL` jobs + `[DRY RUN]` validation log | `>= 1` fresh + `>= 1` repurposed valid H.264/AAC `9:16` MP4 (`3–60s`, `<= 50 MB`, `faststart`) | `jobs.reel_spec_json` & `insta-api` logs (`E04-REQ-15`) |
| **Good** | Live `PUBLISHED` Reel count + terminal `PUBLISH_FAILED` ratio over 10 consecutive runs | `>= 1` live Reel with audio/outro, `<= 10%` terminal `PUBLISH_FAILED` | `jobs` rows where `media_format = 'REEL'` (`E04-REQ-17`) |
| **Excellent** | `renderDurationMs` p95 for `15–30s` Reels + Studio `<video>` scrubbing smoke check | p95 `< 90,000 ms` with working seek/scrub inside `/queue` | `jobs.reel_spec_json` & `ReelRenderingService` `INFO` logs (`E04-REQ-16`) |

## Seams

Exact HTTP paths, DTOs, Flyway `V4` SQL, and internal Java interfaces live in [arch-epic-reels-video-pipeline.md](../arch-epic-reels-video-pipeline/arch-epic-reels-video-pipeline.md) and [contract.yaml](../arch-epic-reels-video-pipeline/contract.yaml).

| Other Side | Needs / Offers | Owner | If Unavailable |
| --- | --- | --- | --- |
| **`E02` (`epic-multi-account-publishing`)** | `instagram_accounts`, `InstagramCredentialResolver`, `SecretRedactor`, `Job.mediaFormat` | `E02` (built, in review) | Fails closed (`PUBLISH_FAILED`, no global fallback) |
| **`E03` (`epic-single-image-story-formats`)** | Flyway `V3` (`source_job_id`, `aspect_ratio`), `9:16` safe-zone SSR preset, `/repurpose` contract | `E03` (Story `3.1` in progress) | `E04` implementation waits on `E03` completion |
| **`renderer` (`:3001`)** | Chrome-free `9:16` HTML/SVG frames (`>= 250px` safe zone) | Internal service | `REEL` render fails explicitly (`FAILED`, no legacy fallback) |
| **`video-renderer` (`:3002`, new)** | Frame capture, FFmpeg H.264/AAC encoding, `ffprobe` validation, bundled audio tracks | New `E04` sidecar | `429` retries once after `10s`; otherwise `FAILED` / `503` for track list |
| **Cloudinary Free (or Local storage)** | Streaming MP4 upload (`resource_type=video`, `100 MB` plan cap) + cover JPEG | Storage provider | Cleans up temp files and fails job without partial artifacts |
| **Gemini / Spring AI `ChatModel`** | Fresh-prompt `ReelStoryboard` generation only (repurpose makes zero LLM calls) | LLM provider | Marks job `FAILED` with redacted error; local drafts stay safe |
| **Meta Graph API (v25.0+)** | `REELS` container creation, `150s` polling, `media_publish` (`share_to_feed=true`) | Meta | Keeps container ID, marks `PUBLISH_FAILED` for retry |

## Product specifics

### AI storyboard generation (`ReelStoryboardService`)

- **Must never:** invent metrics or code fences, emit headlines `> 100` chars that break `9:16` safe zones, exceed `8` scenes or `60s` total duration, or run at all during carousel-to-Reel repurposing.
- **Deterministic fallback:** Malformed or empty model output marks the job `FAILED` with a redacted message while preserving the operator's topic brief and drafts (`MVP INV-5`).
- **Verification check:** Smoke-test at least `3` fresh-prompt briefs across different pillars plus `2` deck-repurposed Reels, inspecting safe-zone padding and Brand Kit outro legibility in the rendered MP4.

### Studio experience (`DESIGN.md` alignment)

- Uses native HTML5 `<video controls preload="metadata">` for zero-dependency scrubbing in `QueueJobDrawer`.
- Reuses `carousel-maker-ui/DESIGN.md` tokens, `REEL` format badge styling matching `E03`'s `CAROUSEL`/`SINGLE_IMAGE`/`STORY` badges, and existing non-destructive inline error banners (`MVP INV-5`).

## Changes to the parent

Applied inline on 2026-12-27 with user confirmation:

1. **[prd-carousel-studio-v2.md](../../../prd-carousel-studio-v2.md#deferred-decisions-and-risks):** Marked `OQ-2`, `OQ-3`, `OQ-4`, and `OQ-5` resolved with links to `epic-single-image-story-formats.md` and `arch-epic-reels-video-pipeline.md`, and bumped `updated:` to `"2026-12-27"`.
2. **[initiative-carousel-studio-v2.md](../../../initiative-carousel-studio-v2.md#notes):** Marked `OQ-1`–`OQ-5` resolved in `## Notes`.
3. **[epic-reels-video-pipeline.md](../epic-reels-video-pipeline.md#notes):** Replaced stale open `OQ-2`, `OQ-4`, and `OQ-5` bullets with resolved decision links and recorded `E04-OQ-1` (bundled audio track sourcing). *(Next step: Sofia adopts this Epic PRD to slice stories `4.1`–`4.3` and flip `refined: true`.)*

## Chunky story slice map

Recommended **3 sequential vertical slices** (`1 → 2 → 3`) for Sofia (`bmad-agent-po`) to adopt when slicing `E04`:

| Story | Outcome (Vertical Slice) | Journey Beats | Requirements Covered | OKR / Invariants |
| --- | --- | --- | --- | --- |
| **1 (`4.1`)** | Standalone `video-renderer` sidecar (`Playwright` + `FFmpeg` + `ffprobe`), bundled audio/silent AAC fallback, Docker Compose entry, and `docs/reels-video-setup.md` | `E04-UJ-1` beat 2, `E04-UJ-3` beat 2 | `E04-REQ-05`, `E04-REQ-06`, `E04-REQ-07`, `E04-REQ-16` | `OKR-4` (Passable/Excellent), `MVP INV-2` |
| **2 (`4.2`)** | Flyway `V4`, streaming video storage, fresh + deterministic `/repurpose` Reel generation, direct MP4 upload probe, and account-routed `REELS` Meta publishing | `E04-UJ-1` beats 1–2/4, `E04-UJ-2` beats 1–2/4, `E04-UJ-3` beats 1–3 | `E04-REQ-01`, `E04-REQ-02`, `E04-REQ-03`, `E04-REQ-04`, `E04-REQ-08`, `E04-REQ-09`, `E04-REQ-10`, `E04-REQ-11`, `E04-REQ-12`, `E04-REQ-15` | `OKR-4` (Passable/Good), `INV-2`, `INV-4`, `INV-5`, `INV-6`, `INV-7` |
| **3 (`4.3`)** | Studio `REEL` selector (`/#/auto`), `/queue` badges + lineage + HTML5 `<video>` scrubbing + Repurpose → Reel action, `OKR-4` verification suite, and `automation_spec.md` close | `E04-UJ-1` beat 3, `E04-UJ-2` beat 3, `E04-UJ-3` beat 3 | `E04-REQ-13`, `E04-REQ-14`, `E04-REQ-17` | `OKR-4` (Good/Excellent), `MVP INV-1`, `MVP INV-2`, `MVP INV-5` |

### 100% REQ, OKR & Invariant Coverage Matrix

| Item | Owning Story |
| --- | --- |
| `E04-REQ-01`–`E04-REQ-04` | Story `2` (`4.2`) |
| `E04-REQ-05`–`E04-REQ-07` | Story `1` (`4.1`) |
| `E04-REQ-08`–`E04-REQ-12` | Story `2` (`4.2`) |
| `E04-REQ-13`–`E04-REQ-14` | Story `3` (`4.3`) |
| `E04-REQ-15 (OKR-4)` | Story `2` (`4.2`) |
| `E04-REQ-16 (OKR-4)` | Story `1` (`4.1`) |
| `E04-REQ-17 (OKR-4)` | Story `3` (`4.3`) |
| `INV-2`, `INV-4`, `INV-5`, `INV-6`, `INV-7` | Story `2` (`4.2`) |
| `MVP INV-1`, `MVP INV-2`, `MVP INV-5` | Story `1` (`4.1`) / Story `3` (`4.3`) |

Zero uncovered requirements, OKR measurement clauses, or binding invariants.

## Open questions

| ID | Question | Owner | Needed by | Blocks |
| --- | --- | --- | --- | --- |
| **E04-OQ-1** | Select 3–5 license-clean royalty-free audio tracks (e.g., Pixabay / CC0 loops) with attribution in `video-renderer/assets/audio/README.md`. *(Non-blocking: silent stereo AAC fallback keeps rendering runnable until tracks land.)* | User / Dev | Before `E04 S1` (`4.1`) build | Audio track variety (`E04-REQ-07` Good polish) |

## Assumptions

Accepted defaults confirmed on 2026-12-27:

1. **Out-of-scope boundaries (`Context`):** Local Docker Compose only for `video-renderer` (`mem_limit: 2g`, concurrency `= 1`), no custom transition picker UI, and no standalone UX companion doc (`DESIGN.md` governs minimal Studio controls).
2. **Async creation & repurpose (`E04-REQ-03`, `E04-REQ-08`):** Both fresh `REEL` generation and `REEL` repurposing return `202 Accepted` asynchronously, while `E03`'s `SINGLE_IMAGE` / `STORY` repurposing stays synchronous `201 Created`.
3. **Default storyboard and upload limits (`E04-REQ-04`, `E04-REQ-09`):** `3`–`8` scenes (`2–8s` each, `20s` default total), `<= 100`-character headlines, `2.5s` Brand Kit outro card, `share_to_feed=true`, and `50 MB` MP4 upload cap (`MAX_VIDEO_UPLOAD_SIZE=50MB`).
4. **Retry timing (`E04-REQ-11`, `E04-REQ-12`):** `video-renderer` `429` busy retries once after `10s`; Meta `REELS` container polling caps at `30 × 5s` (`150s`).
5. **Recommended slice count (`Chunky story slice map`):** `3` sequential vertical slices (`4.1` sidecar → `4.2` backend/publish/repurpose → `4.3` Studio UI & spec close), mirroring `E02` and `E03` cadence.
