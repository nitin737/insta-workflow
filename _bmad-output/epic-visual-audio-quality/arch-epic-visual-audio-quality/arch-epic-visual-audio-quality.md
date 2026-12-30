---
title: "Real-World Visual Quality — Epic Technical Design"
template: arch-epic
version: 1.0.0
status: draft
created: "2026-12-30"
updated: "2026-12-30"
sources:
  - _bmad-output/epic-visual-audio-quality/epic-visual-audio-quality.md
  - _bmad-output/.archive/e04-oq-1-bundled-audio-tracks/e04-oq-1-bundled-audio-tracks.md
  - docs/specs/automation_spec.md
  - docs/reels-video-setup.md
  - insta-api/src/main/java/com/instaworkflow/api/service/VisionQaService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/DeckFormat.java
  - insta-api/src/main/resources/application.properties
  - video-renderer/assets/audio/README.md
---

# Real-World Visual Quality — Epic Technical Design

## Context and Goals

Upgrades automated visual QA and real-world output fidelity across `CAROUSEL`, `SINGLE_IMAGE` (`1:1`/`4:5`), `STORY` (`9:16`), and fresh-prompt `REEL` (`9:16` with existing silent 48 kHz stereo AAC fallback) — **zero new services, zero migrations, zero bundled audio tracks (`E04-OQ-1` archived `2026-12-30`)**.

**Targets ([epic-visual-audio-quality.md](../epic-visual-audio-quality.md)):**
- **OKR-2:** `VisionQaService` supports `1:1`, `4:5`, `9:16` safe-zone prompts and both PNG and JPEG inputs; all `4` non-repo `DeckFormat`s pass live Gemini schema + Vision QA/DOM overflow check (`>= 80%` with `QA >= 80`); `>= 1` fresh-prompt live Reel renders cleanly with verified silent 48 kHz stereo AAC fallback (`ffprobe`) and visually inspected frames.
- **INV-3:** Preserve legacy 5-slide `CAROUSEL` PNG/ZIP/PDF flow, `inspectSlide(byte[], int)` signature, and silent AAC Reel fallback.
- **INV-4:** Runs locally without JWT auth or cloud workers.

---

## Codebase Grounding (Verified Gaps)

| Component | Current Live Behavior | Gap vs. `OKR-2` |
| --- | --- | --- |
| `VisionQaService` (`66` lines) | Single `inspectSlide(byte[] pngBytes, int slideNumber)` method; hardcoded `MimeTypeUtils.IMAGE_PNG` and `"1080x1080 Instagram carousel slide"` prompt; returns `new QaReport(100, "Vision QA unavailable: " + e.getMessage())` on error | No JPEG support; no `4:5` (`1080×1350`) or `9:16` (`1080×1920`) Story safe-zone prompt (`>= 250px` top/bottom chrome clearance); exception message in `qaNotes` not passed through `SecretRedactor.redact(...)` |
| `RenderingService.renderCarouselWithArtifacts` (line `181`) | Calls `visionQaService.inspectSlide(firstSlideBytes, 1)` on slide 1 PNG | Works for `CAROUSEL`; can delegate cleanly to new overload |
| `RenderingService.renderSingleFrameWithArtifacts` (line `256`) | Hardcodes `new RenderArtifacts(List.of(imageUrl), null, 100, "Vision QA skipped for static single-frame JPEG")` | **Completely bypasses `VisionQaService`** for `SINGLE_IMAGE` and `STORY` |
| `MediaFormat` | Already provides `resolveAspectRatio(format, raw)` and `dimensionsForAspectRatio(aspectRatio)` (`1080×1080`, `1080×1350`, `1080×1920`) | Reuse directly — single source of truth |
| `DeckFormat` | Defines 4 non-repo formats: `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE` (prompts under `insta-api/src/main/resources/prompts/`) | Live batch Gemini + Vision QA pass not yet recorded |
| `video-renderer/assets/audio/` | Empty (only `README.md`); `anullsrc` silent 48 kHz stereo AAC fallback active | `E04-OQ-1` archived `2026-12-30`; verify silent stream via `ffprobe` during fresh-prompt Reel QA |

---

## Architecture & Flow

```mermaid
flowchart LR
    subgraph RS["RenderingService"]
        C["renderCarouselWithArtifacts (PNG 1080x1080)"]
        SF["renderSingleFrameWithArtifacts (JPEG 1:1 / 4:5 / 9:16)"]
    end
    C -->|"inspectSlide(pngBytes, 1)"| VQ["VisionQaService"]
    SF -->|"inspectSlide(jpegBytes, 1, format, aspectRatio, IMAGE_JPEG)"| VQ
    VQ -->|"dimensionsForAspectRatio()"| MF["MediaFormat"]
    VQ -->|"enabled=false / invalid input"| SKIP["QaReport(100, skipped)"]
    VQ -->|"enabled=true"| GEM["Spring AI ChatModel (Gemini)"]
    GEM -->|"parseLeadingScore (0-100) + redact errors"| QA["Job.qaScore / Job.qaNotes"]
```

---

## Detailed Contracts

### 1. `VisionQaService` (Multi-Format, Multi-Aspect, PNG/JPEG)

**Backwards-compatible public API (`INV-3`):**
```java
public QaReport inspectSlide(byte[] pngBytes, int slideNumber) {
    return inspectSlide(pngBytes, slideNumber, MediaFormat.CAROUSEL, MediaFormat.ASPECT_1_1, MimeTypeUtils.IMAGE_PNG);
}

public QaReport inspectSlide(
        byte[] imageBytes,
        int slideNumber,
        MediaFormat mediaFormat,
        String aspectRatio,
        MimeType mimeType)
```

**Input validation & normalization:**
- If `!enabled || imageBytes == null || imageBytes.length == 0` → return `new QaReport(100, "Vision QA skipped")`.
- Supported MIME types: `MimeTypeUtils.IMAGE_PNG` and `MimeTypeUtils.IMAGE_JPEG` only. If `mimeType` is null or unsupported → log warning and return `new QaReport(100, "Vision QA skipped: unsupported media type")`.
- Effective format: `mediaFormat != null ? mediaFormat : MediaFormat.CAROUSEL`.
- Effective aspect ratio:
  - For `CAROUSEL`: `MediaFormat.ASPECT_1_1` (`1080×1080`) even if caller passes null.
  - For `SINGLE_IMAGE`, `STORY`, `REEL`: `MediaFormat.resolveAspectRatio(effectiveFormat, aspectRatio)`.
- Dimensions: `MediaFormat.dimensionsForAspectRatio(effectiveAspectRatio)` (no duplicated dimension math).

**Format-aware prompt matrix:**

| Format | Aspect Ratio | Dimensions | Prompt Inspection Criteria |
| --- | --- | --- | --- |
| `CAROUSEL` | `1:1` | `1080×1080` | Text clipping, overlapping elements, code block truncation, unreadable contrast |
| `SINGLE_IMAGE` | `1:1` or `4:5` | `1080×1080` / `1080×1350` | Text clipping, overlapping elements, unreadable contrast, balanced edge padding and crop-safe framing |
| `STORY` | `9:16` | `1080×1920` | **Explicit `>= 250px` top and bottom Instagram Story chrome safe-zone intrusion check** (no text, logos, or focal content in top 250px header or bottom 250px reply bar), clipping, overlaps, contrast |
| `REEL` (optional future cover hook) | `9:16` | `1080×1920` | `>= 250px` top/bottom safe zones + `4:5` center-grid legibility, clipping, overlaps, contrast |

**Response parsing & safety:**
- Retain strict leading-score parsing (`0–100`, defaulting to `90` when blank/non-numeric).
- Keep non-blocking failure degradation: on `Exception`, log warning and return `new QaReport(100, "Vision QA unavailable: " + SecretRedactor.redact(e.getMessage()))`.
- Also add `boolean isEnabled()` getter if callers/tests need to branch cleanly.
- Extract package-private `String buildPrompt(MediaFormat format, String aspectRatio, int width, int height, int slideNumber)` so prompt rules are trivially unit-testable without mocking Gemini internals.

### 2. `RenderingService` Integration

In `renderSingleFrameWithArtifacts(...)` (replacing hardcoded lines `255–259`):
```java
VisionQaService.QaReport qaReport = (visionQaService != null)
        ? visionQaService.inspectSlide(
                jpegBytes, 1, mediaFormat, resolvedAspectRatio, MimeTypeUtils.IMAGE_JPEG)
        : new VisionQaService.QaReport(100, "Vision QA skipped");
```
And return `qaReport.score()`, `qaReport.notes()` in `RenderArtifacts`.
- Existing unit tests constructing `RenderingService` with `visionQaService = null` still get `100 / "Vision QA skipped"`.
- Existing tests mocking `VisionQaService`: verify whether any mock expects `inspectSlide` not to be called or returns `null` (if mocked with default Mockito behavior, stubbing `null` would NPE on `qaReport.score()` — guard with `(qaReport != null) ? qaReport : new VisionQaService.QaReport(100, "Vision QA skipped")` to avoid breaking unstubbed Mockito mocks!). **Great catch.**

### 3. Live Non-Repo Deck & Fresh-Prompt Reel Quality Pass

Not code architecture — operational QA protocol executed against local Docker Compose (`insta-api:8081`, `renderer:3001`, `video-renderer:3002`, `GEMINI_API_KEY` set, `VISION_QA_ENABLED=true`, `INSTAGRAM_DRY_RUN=true`):

1. **Non-repo decks batch (`4` formats × `>= 1` topic each):**
   - `TUTORIAL`
   - `COMPARISON`
   - `DIAGRAM_EXPLAINER`
   - `LISTICLE`
   - Record per job: `deckFormat`, `slideCount`, DOM overflow auto-scale warnings, `qaScore`, `qaNotes`, manual visual check verdict.
   - Pass bar (`OKR-2` Good): `>= 80%` pass schema validation + zero overflow + `qaScore >= 80`.
2. **Static single-frame JPEG QA check:**
   - `SINGLE_IMAGE` (`1:1` and `4:5`) and `STORY` (`9:16`) with `VISION_QA_ENABLED=true`; verify `qaNotes` reflects aspect-specific checks (especially `250px` Story safe zones).
3. **Fresh-prompt Reel pass (`>= 1` live Reel):**
   - `POST /api/v1/carousels` with `mediaFormat: "REEL"`, `audioTrackId: "none"`, `targetDurationSeconds: 15–20`.
   - Run `ffprobe` on rendered MP4 to confirm: H.264 `yuv420p`, `1080×1920`, silent **48 kHz stereo AAC** audio stream (`anullsrc`).
   - Visually inspect cover frame + sampled video frames for safe-zone clearance, contrast, and clean outro.
4. **Prompt / CSS tuning loop (only if defects appear):**
   - Narrow edits to `insta-api/src/main/resources/prompts/deck-*.st` and/or `renderer` slide spacing CSS; re-run affected format only.

---

## Invariants & Decisions

- **VAQ-AD-1 — Backwards-compatible `VisionQaService` overload (`INV-3`):** Preserve `inspectSlide(byte[], int)` delegating to the 5-arg overload with `CAROUSEL`, `1:1`, `IMAGE_PNG`.
- **VAQ-AD-2 — Reuse `MediaFormat` as dimension source of truth:** Never hardcode width/height strings in `VisionQaService`; resolve via `MediaFormat.resolveAspectRatio` + `MediaFormat.dimensionsForAspectRatio`.
- **VAQ-AD-3 — Non-blocking + redacted QA failures (`INV-2`, `INV-3`):** Vision QA errors degrade to `QaReport(100, ...)` with `SecretRedactor.redact(...)` applied, and null Mockito returns in `RenderingService` fall back cleanly to skipped.
- **VAQ-AD-4 — No bundled audio tracks (`E04-OQ-1` archived `2026-12-30`):** Do not add files to `video-renderer/assets/audio/`; verify silent 48 kHz stereo AAC fallback (`anullsrc`) during live Reel QA.

---

## Verification Plan

1. **Automated unit tests (`.\gradlew.bat fastTest --offline`):**
   - `VisionQaServiceTests`:
     - Legacy 2-arg call sends `IMAGE_PNG` with `1080x1080` prompt.
     - `SINGLE_IMAGE` (`1:1` and `4:5`) sends `IMAGE_JPEG` with matching dimensions.
     - `STORY` (`9:16`) sends `IMAGE_JPEG` with `1080x1920` and explicit `250px` top/bottom safe-zone prompt.
     - Disabled, null/empty bytes, and unsupported MIME type skip without calling `ChatModel`.
     - Score parsing bounds (`0–100`, blank/non-numeric → `90`).
     - Exception path returns `100` with secret-redacted `qaNotes`.
   - `RenderingService` single-frame test: verifies `renderSingleFrameWithArtifacts` invokes `VisionQaService` with `IMAGE_JPEG` + resolved `aspectRatio` and handles `null` service/report gracefully.
2. **Live QA pass (requires `GEMINI_API_KEY` + running Compose stack):**
   - Execute the 4 non-repo deck formats + static `SINGLE_IMAGE`/`STORY` + 1 fresh-prompt `REEL` and save a brief pass/fail report.

---

## Suggested Story Slice Order

1. **Slice 1 (`VisionQaService` multi-aspect + JPEG + `RenderingService` hookup)** — `risk: low`
   - Overload `VisionQaService`, wire `renderSingleFrameWithArtifacts`, add unit tests, update `docs/specs/automation_spec.md` §3B.
2. **Slice 2 (Live non-repo deck, JPEG safe-zone & fresh-prompt Reel QA pass)** — `risk: medium` (requires live Gemini + Docker Compose)
   - Run batch check, `ffprobe` silent AAC verification, inspect frames, apply targeted prompt/spacing tweaks only where defects appear.

## Deferred / Out of Scope

- Bundled royalty-free audio tracks (`E04-OQ-1`, archived `2026-12-30`).
- Calling `VisionQaService` from `ReelRenderingService` on generated Reel cover frames (can be added as a small follow-up if live Reel QA finds cover issues).
- Scoring slides 2–N on `CAROUSEL` decks (extra Gemini latency/cost; slide 1 + DOM overflow check across all slides covers layout regressions today).
