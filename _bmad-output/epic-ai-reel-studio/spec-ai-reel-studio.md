---
title: "AI Reel Studio MVP"
source: "Pasted requirements document: AI Reel Generator: Features, Options & Architecture"
references:
  - "AI Reel Studio epic"
  - "docs/reels-video-setup.md"
  - "_bmad-output/epic-ai-reel-studio/ux-ai-reel-studio/ai-reel-studio-mvp-wireframe-v2.svg"
  - "_bmad-output/epic-ai-reel-studio/ux-ai-reel-studio/ai-reel-studio-mvp-wireframe.svg"
  - "carousel-maker-ui/src/AppRouter.tsx"
  - "carousel-maker-ui/src/pages/AutoGeneratorPage.tsx"
  - "insta-api/src/main/java/com/instaworkflow/api/controller/ReelsController.java"
---

## UX Reference

The primary implementation wireframe is [AI Reel Studio MVP Wireframe V2](ux-ai-reel-studio/ai-reel-studio-mvp-wireframe-v2.svg). V2 establishes the MVP layout:

- persistent left project-flow rail;
- focused central configuration work panel;
- contextual storyboard/approval preview;
- generation-readiness and next-action states; and
- a compact shell that can become stacked with a scrollable stepper and sticky primary action on smaller screens.

[AI Reel Studio MVP Wireframe V1](ux-ai-reel-studio/ai-reel-studio-mvp-wireframe.svg) remains an alternate MVP overview. The original broader-source wireframe is reference-only and shall not expand MVP scope.

## Intent & Success Measures

Add a distinct `/#/ai-reel-studio` page for an AI-assisted Reel planning and generation MVP for solo creators who want to turn an existing topic or script into an editable, approved, normalized Reel more quickly than composing it manually.

The MVP shall accept Topic or Script input, create an Educational storyboard, obtain explicit user approval before expensive asset work, compose an image-motion MP4, and support preview, download, project save/reopen, and send-to-queue.

Platform reach is an external outcome, not a guaranteed product result. The system shall not claim or imply that it can guarantee Instagram or YouTube views or retention. Content-quality hypotheses such as hooks and structures may be offered as editable suggestions.

- **OKR-1 — MVP flow:** At least 80% of test projects from Topic or Script input shall reach a usable, approved storyboard without manual JSON editing.
- **OKR-2 — Usable output:** At least 90% of approved test projects shall produce a valid normalized MP4 under the existing Reel constraints.
- **OKR-3 — Completion:** At least 70% of test projects that reach storyboard approval shall complete composition and reach a preview/export/queue-ready state.
- **OKR-4 — Iteration:** A test user shall be able to edit and reapprove a storyboard and retry an independent failed stage without rebuilding completed work.

## MVP Product Decision

Phase 1 scope:

- Creation modes: **Topic to Reel** and **Script to Reel**.
- Storyboard variants: **Educational only**.
- Provider scope: test/local adapters only; the adapter boundary shall support future multiple providers but concrete external providers are undecided.
- Generation style: AI-generated 9:16 images with controlled motion, optional narration, optional subtitles, optional music, transitions, and existing FFmpeg/MP4 composition.
- Provider text-to-video and image-to-video routes: deferred unless declared by a concrete MVP provider adapter.
- Advanced Prompt/Images modes, Viral-style/Storytelling variants, voice cloning, dubbing, and advanced provider-specific controls: deferred.

## Invariants

- **INV-1:** WHERE a Reel generation request is submitted, the AI Reel service shall validate generation mode, content configuration, provider capabilities, and render/export constraints before starting work.
- **INV-2:** IF expensive image, video, or text-to-video assets have not been approved, THEN the AI Reel service shall not generate or charge for those assets.
- **INV-3:** WHEN provider-specific options are unavailable, the Studio shall hide or disable those options and shall not silently substitute unsupported settings.
- **INV-4:** The AI Reel Studio shall remain isolated from existing Reel, carousel, and repurpose implementations and shall not regress those flows.
- **INV-5:** Generated media and generated text shall not persist secrets or account credentials.
- **INV-6:** WHERE composition or export is requested, the system shall normalize output through the existing Reel 9:16 MP4, probe, storage, and publishing constraints.
- **INV-7:** WHEN project or job data is persisted, the system shall apply the same tenant/account ownership and authorization rules used by the repository's existing Reel and account-scoped publishing resources.
- **INV-8:** WHEN platform policy, moderation, music licensing, or consent checks are required, the system shall block export and show actionable policy status.

**Out of scope:** Prompt to Reel, Images to Reel, Viral-style and Storytelling variants, provider text-to-video/image-to-video for MVP, social analytics, content calendar, avatar/lip-sync, long-video ingestion, batch scheduling, voice cloning, dubbing, social publishing, and cross-platform automation.

**Must not change:** Existing `/auto` Reel controls, `/queue` Reel preview/publishing, and `POST /api/v1/carousels`/repurpose contracts unless explicitly versioned and backward-compatible.

## Requirements

- **REQ-01 — Studio route:** WHEN the user opens AI Reel Studio, the system shall show Topic and Script creation modes and shall preserve project/job state without changing existing pages.
- **REQ-02 — Topic brief:** WHEN the user selects Topic mode, the system shall collect topic/brief, content type, audience, tone, language, CTA, and script style needed to generate an Educational storyboard.
- **REQ-03 — Script brief:** WHEN the user selects Script mode, the system shall accept source script text, derive scene requirements, and preserve source text for project review.
- **REQ-04 — Educational storyboard:** WHEN the user requests an Educational storyboard, the system shall show the hook, scene outline, estimated duration, and script summary from one brief.
- **REQ-05 — Storyboard editing:** WHEN a storyboard is generated, the system shall allow scene reorder, add/remove, duration edit, narration edit, visual prompt edit, and scene regeneration.
- **REQ-06 — Approval gate:** WHEN an Educational storyboard is generated, the system shall present it for explicit approval before image/clip, voice, and final composition work.
- **REQ-07 — Approved stages:** WHEN the user approves a storyboard, the system shall start independent asynchronous stages for script/storyboard finalization, assets, voiceover, subtitles, and composition.
- **REQ-08 — Progress:** WHERE generation is in progress, the Studio shall report job status, progress, current stage, and recoverable stage failures.
- **REQ-09 — Stage retry:** WHEN a stage fails, the system shall retain completed stages and shall allow retry of only the failed retryable stage.
- **REQ-10 — Provider capabilities:** WHEN provider capabilities are fetched or configured, the system shall filter generation mode and supported duration, resolution, aspect ratio, FPS, visual style, scene count, transition, camera motion, and audio/subtitle values.
- **REQ-11 — Unsupported options:** WHEN provider-specific options are not supported, the Studio shall present those options as unavailable/disabled and shall not send unsupported values to providers or the final renderer.
- **REQ-12 — Image-motion generation:** WHERE image-motion generation is selected, the system shall support AI-generated 9:16 images, controlled motion, optional narration, optional subtitles, optional music, transitions, and FFmpeg composition.
- **REQ-13 — Narration:** WHERE narration is enabled, the system shall support enabled/disabled narration, voice profile/source, language, speed, and style; dubbing and voice cloning are out of MVP scope.
- **REQ-14 — Subtitles:** WHERE subtitles are enabled, the system shall support style, position, font/color, keyword highlighting, animation, word highlighting, emoji insertion, and text background.
- **REQ-15 — Export:** WHEN composition completes, the system shall provide preview, MP4 download, send-to-queue, and project-save actions.
- **REQ-16 — Project restore:** WHEN a project is saved or reopened, the system shall restore creation mode, content, configuration, storyboard, approval state, stage outputs, and user edits.
- **REQ-17 — Policy block:** IF required moderation, music licensing, or consent checks fail, THEN the system shall block export and shall show actionable policy status.
- **REQ-18 — Test/local providers:** WHEN test/local provider adapters are used, the system shall expose capabilities through the same provider capability contract used for future providers and shall not require external credentials.

## Configuration Contract

The MVP page shall export/save a versioned configuration shaped as:

- `creationMode`: `TOPIC_TO_REEL | SCRIPT_TO_REEL`
- `content`: topic/script, type, audience, tone, language, CTA, script style
- `generation`: `IMAGE_MOTION_MVP`
- `video`: duration, `9:16`, resolution, FPS, visual style, scene count, transition, camera motion
- `audio`: narration enabled/profile/source/language/speed/style, music enabled/mood/ducking
- `subtitles`: enabled/style/position/font/color/highlight keywords/animation/word highlight/emojis/background
- `export`: MP4/FPS

Provider capability metadata shall be the source of truth for allowed values. The final API contract shall be versioned separately from existing `/api/v1/carousels` payloads.

## Backend/API Direction

- Add dedicated AI Reel project and job resources rather than overloading carousel `Job` payloads.
- Persist AI Reel projects/jobs in PostgreSQL via `insta-api`, with tenant/account ownership and authorization decisions settled before refinement.
- Introduce asynchronous orchestration around existing content, asset, voice, subtitle, composition, storage, and notification responsibilities.
- Separate AI content/storyboard generation from media rendering, following the existing architecture's provider-adapter principle.
- Normalize every MVP generation route through the existing Reel probe, 50 MB, 9:16 MP4, storage, and publishing constraints.
- Add SSE progress preferred for MVP unless existing infrastructure dictates otherwise.
- Persist provider request metadata, stage status, retryability, and redacted errors; do not persist provider secrets or raw credentials.

## Proposed Page Flow

1. **Create:** choose Topic or Script mode.
2. **Brief:** enter source content and choose MVP content options.
3. **Style:** choose test/local provider-aware image-motion, audio, and subtitle options.
4. **Educational Storyboard:** review/edit/approve the storyboard.
5. **Generate:** run stages and retry failed stages.
6. **Review & Export:** preview, download, send to queue, and save project.

## Verification

- Frontend tests shall cover Topic/Script mode selection, conditional configuration, provider capability filtering, storyboard editing/approval, failed-stage retry UX, project save/reopen, and navigation isolation.
- Frontend typecheck, lint, and production build shall pass.
- Backend contract tests shall cover invalid combinations, unsupported provider capabilities, storyboard approval gate, stage retry, redacted failures, and normalized MP4 output.
- Integration tests shall cover Topic/Script → Educational storyboard → approved image-motion composition → MP4.
- Live runtime check shall boot Studio and relevant services, create and approve a project from Topic and Script modes, complete silent and narrated image-motion Reels, download a valid MP4, and send it to the existing queue.
- Live external-provider checks remain out of MVP scope; test/local adapters shall verify capability filtering.
- Existing `/auto`, `/queue`, carousel repurpose, static format, and Reel publishing tests shall remain green.

## Open Product/Architecture Questions

- Which concrete external providers, if any, shall be supported after MVP, and what capability catalog shall each declare?
- Which tenant/account/Brand Kit ownership and authorization rules shall apply to AI Reel projects/jobs?
- Which test/local storyboard, asset, voice, and composition adapters are authoritative for MVP verification?
