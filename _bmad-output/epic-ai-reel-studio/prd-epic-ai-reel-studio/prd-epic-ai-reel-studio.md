---
title: "AI Reel Studio MVP Contract"
template: prd-epic
label: "Epic PRD"
version: 1.0.0
status: final
created: "2026-12-28"
updated: "2026-12-28"
sources:
  - _bmad-output/epic-ai-reel-studio/spec-ai-reel-studio.md
  - _bmad-output/epic-ai-reel-studio/epic-ai-reel-studio.md
  - docs/reels-video-setup.md
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
---

# AI Reel Studio MVP Contract

## Table of Contents

- [Context](#context)
- [Invariants](#invariants)
- [Journeys and flows](#journeys-and-flows)
- [Requirements](#requirements)
- [Rules, edge cases and failure modes](#rules-edge-cases-and-failure-modes)
- [Instrumentation](#instrumentation)
- [Seams](#seams)
- [Product specifics](#product-specifics)
- [Changes to the parent](#changes-to-the-parent)
- [Chunky story slice map](#chunky-story-slice-map)
- [Open questions](#open-questions)

## Context

This epic is for a solo creator who needs to turn Topic or Script input into an approved Educational Reel storyboard and a normalized MP4, preview/download it, save/reopen it, and hand it to the existing queue.

Parent: [Carousel Studio v2 PRD](prd-carousel-studio-v2.md). The broader source may mention modes, providers, or variants beyond this MVP; this contract is the MVP source of truth.

- **Objective:** Complete a Topic or Script Reel project through storyboard approval and normalized local composition.
- **Owned nouns:** AI Reel project, project snapshot, approved storyboard snapshot, AI Reel job, stage, provider capability catalog, provider fixture, policy result.
- **In scope:** Topic/Script creation; deterministic local Educational storyboard fixtures; local asset, narration, subtitle, music, and composition adapters; project save/reopen; approval gate; independent stages; preview/download; existing queue handoff.
- **Out of scope:** External providers, Prompt/Images modes, Viral/Storytelling variants, text-to-video/image-to-video, voice cloning, dubbing, social publishing, analytics, calendar, batch scheduling, avatar/lip-sync, and long-video ingestion.

## Invariants

- **INV-1 — Approval gate:** Where expensive image, video, voice, or final composition work is requested, the AI Reel service shall require an approved storyboard snapshot.
- **INV-2 — Capability fidelity:** The UI and API shall validate provider capability values and shall not silently substitute unsupported values.
- **INV-3 — Flow isolation:** AI Reel Studio shall not regress existing `/auto`, `/queue`, carousel, repurpose, static format, or Reel publishing flows.
- **INV-4 — Account isolation:** AI Reel projects and jobs shall enforce tenant/user ownership and account/Brand Kit compatibility.
- **INV-5 — Secret isolation:** Generated text/media and project/job records shall not persist credentials or raw provider secrets.
- **INV-6 — Output normalization:** Every composed Reel shall pass the existing 9:16, probe, storage, and 50 MB constraints.

## Journeys and flows

### AR-UJ-1 — Create and approve a Topic Reel

1. The creator opens `/#/ai-reel-studio` and chooses Topic.
2. The creator enters the brief and Brand Kit/account context.
3. The system presents only catalog-supported configuration.
4. The deterministic storyboard provider creates an Educational storyboard.
5. The creator edits scenes and explicitly approves the snapshot.
6. The system runs approved stages and presents a preview/download/queue-ready result.

**Realized requirements:** AR-REQ-01 through AR-REQ-05, AR-REQ-12, AR-REQ-18.

### AR-UJ-2 — Restore and continue a saved project

1. The creator reopens a tenant-owned project.
2. The system restores draft or approval snapshot state and configuration.
3. The creator resolves account/Brand Kit context if needed.
4. The creator explicitly starts a fresh approved run.

Cancelled and interrupted jobs are not automatically resumed.

**Realized requirements:** AR-REQ-06, AR-REQ-13, AR-REQ-19.

### AR-UJ-3 — Recover a failed stage

1. The running job reports a failed retryable stage.
2. The creator sees a redacted actionable error.
3. Completed stages remain intact.
4. The creator retries the failed stage manually.
5. Dependent downstream stages are invalidated and rerun or marked stale.

**Realized requirements:** AR-REQ-14 through AR-REQ-17.

## Requirements

- **AR-REQ-01 — Studio route:** WHEN the creator opens AI Reel Studio, the system shall show Topic and Script creation modes and shall preserve existing routes.
- **AR-REQ-02 — Educational storyboard:** WHEN Topic or Script input is submitted, the deterministic storyboard provider shall create an Educational storyboard containing hook, scene outline, duration, and script summary.
- **AR-REQ-03 — Storyboard editing:** WHERE a storyboard is shown, the system shall allow reorder and add/remove scene operations, duration edit, narration edit, visual prompt edit, and scene regeneration.
- **AR-REQ-04 — Approval:** WHEN a storyboard is ready, the system shall require explicit approval before expensive assets or composition work starts.
- **AR-REQ-05 — Approval invalidation:** WHEN storyboard content, duration, or scene-count configuration changes after approval, the system shall revoke that approval and require reapproval.
- **AR-REQ-06 — Downstream changes:** WHEN Brand Kit, narration, subtitle, or music settings change, the system shall regenerate affected downstream stages and shall preserve unrelated completed stages.
- **AR-REQ-07 — Capability catalog:** WHEN generation configuration is rendered or submitted, the system shall source allowed values from a versioned capability catalog.
- **AR-REQ-08 — Unsupported values:** WHEN a provider or capability does not support a selected value, the system shall disable or clearly mark that value and shall reject unsupported API input.
- **AR-REQ-09 — Deterministic storyboard fixtures:** WHEN the local storyboard adapter is used, the system shall resolve Topic/Script requests through bundled versioned fixtures with repeatable results.
- **AR-REQ-10 — Asset fallback:** WHEN an asset fixture is unavailable, the system shall follow Bundled 9:16 image, deterministic background, then HTML scene precedence only when catalog-supported.
- **AR-REQ-11 — Narration:** WHERE narration is enabled, the system shall support silent, bundled prerecorded narration, and an authoritative local/deterministic TTS implementation.
- **AR-REQ-12 — Subtitles and music:** WHERE supported, the system shall apply bundled/local subtitle presets and silent or bundled licensed/local music tracks.
- **AR-REQ-13 — Save and restore:** WHERE a project is saved or reopened, the system shall restore creation mode, content, configuration, storyboard, approval state, stage outputs, and user edits.
- **AR-REQ-14 — Fresh execution:** WHEN a cancelled or interrupted job is reopened, the system shall require explicit user start of a fresh approved run.
- **AR-REQ-15 — Stage states:** WHEN a generation job runs, the system shall expose independently ordered stage states for finalization, assets, narration, subtitles, composition, and export validation.
- **AR-REQ-16 — Manual retry:** WHEN a stage fails, the system shall allow manual retry of only that retryable stage and shall preserve completed stages.
- **AR-REQ-17 — Cancellation:** WHEN the user cancels a running job, the system shall cancel pending/running work, preserve completed stage outputs, and mark the job non-resumable.
- **AR-REQ-18 — Account and Brand Kit:** WHEN a project is generated, the system shall require tenant/user ownership and an account-compatible Brand Kit; account switching shall preserve tenant project visibility.
- **AR-REQ-19 — Queue binding:** WHERE preview/download is requested, active account binding shall not be required; before queue/publish handoff, the system shall require re-binding to a valid account.
- **AR-REQ-20 — Policy precheck:** WHEN expensive asset work or export is requested, the system shall run the required moderation, licensing, consent, and account/Brand Kit policy checks.
- **AR-REQ-21 — Policy block:** WHEN a required policy check fails or is inconclusive, the system shall block the requested stage/export and shall offer actionable remediation.
- **AR-REQ-22 — Normalized output:** WHEN composition completes, the system shall produce and validate a 9:16 MP4 under existing probe and 50 MB constraints.
- **AR-REQ-23 — Export actions:** WHEN export validation completes, the system shall provide preview, MP4 download, save, and account-bound queue handoff actions.
- **AR-REQ-24 — Concurrency:** WHEN a project snapshot is written concurrently in another session/tab, the system shall report a conflict and shall require reload; it shall not merge writes.

## Rules, edge cases and failure modes

| Case | Product behavior |
|---|---|
| Storyboard fixture missing | Show structured `FIXTURE_NOT_FOUND`; do not fall back to external providers. |
| Asset all fallbacks exhausted | Fail the asset stage; preserve earlier completed stages and allow correction/retry. |
| Local TTS unavailable or unspecified | Hide or disable TTS unless an authoritative deterministic local implementation is configured. |
| Policy check inconclusive | Block affected work with `POLICY_REVIEW_REQUIRED`; do not represent it as passed. |
| Account switches | Keep project visible; preview/download remains available; queue requires re-binding. |
| Brand Kit changes | Revalidate account compatibility and regenerate affected stages. |
| Interrupted run | Restore project state, but require explicit start of a fresh approved run. |
| Cancelled run | Preserve completed stage records; never offer automatic resume. |
| Concurrent save | Return conflict and require reload; never silently merge or last-write-win. |
| Composition unavailable/busy | Return actionable renderer availability state; 429 behavior shall remain observable. |

## Instrumentation

- Measure storyboard usable approval, valid normalized MP4 output, and approval-to-completed-run rates against the source OKRs once test sample size and rubric are defined.
- Emit project create/open/save, storyboard approve/revoke, stage start/complete/fail/retry/cancel, policy block, download, and queue handoff events.
- Store catalog/provider/fixture versions with each snapshot and job.
- Read provider, stage failure, and composition metrics for MVP release review.

## Seams

| Other side | Contract | Owner/availability behavior |
|---|---|---|
| `insta-api` | Dedicated AI Reel project/job/stage resources, authorization, persistence, and state transitions | Block with structured service unavailable/error if unavailable. |
| `video-renderer` | Existing Reel composition/probe constraints | Existing 3–8 scenes, 3–60s, 9:16/1080×1920, codec, 50 MB, and concurrency constraints apply. |
| Existing Reel queue/storage/publishing | MP4 storage and account-bound queue handoff | Preview/download unaffected; queue requires valid account re-binding. |
| Auth/tenant/account services | Subject/tenant, account ownership, credentials, and account-compatible Brand Kits | Deny unauthorized or incompatible resources. |
| Policy adapters | Moderation, licensing, consent, and rights results | Inconclusive required checks block affected work. |

## Product specifics

### Provider adapter

- MVP storyboard and local fixture provider shall be deterministic and versioned.
- Asset precedence is fixture image, deterministic background, then HTML scene.
- TTS shall not be advertised until a deterministic/local TTS implementation is named and testable.
- Bundled music shall include license, attribution, territory/platform, and permitted-use metadata.

### User-facing states

The Studio shall distinguish draft, storyboard ready, approval required, approved, running, partial failed, policy blocked, completed, and cancelled.

## Changes to the parent

No parent changes are proposed. The initiative PRD should reference this contract as the detailed epic-level source for AI Reel Studio.

## Chunky story slice map

1. **Project foundation and authorization:** project/snapshot persistence, tenant/user ownership, account/Brand Kit binding, save/restore, conflicts.
2. **Provider catalog and local fixtures:** capability schema, deterministic Topic/Script storyboards, fixture lookup, unsupported values.
3. **Studio route and storyboard approval:** Topic/Script brief, capability-aware configuration, storyboard editing/approval.
4. **Local asset/narration/subtitle/music stages:** bundled fixtures, fallback sources, silent/bundled narration and future gated local TTS.
5. **Stage orchestration and resilience:** job/stage states, progress, manual retry, cancellation, fresh-run behavior.
6. **Composition/export/queue:** existing renderer integration, normalized MP4, preview/download, account rebound queue.
7. **Policy and release verification:** policy matrix, redacted failures, contract/integration/regression tests.

### 100% REQ Coverage Matrix

| Story | Requirements |
|---|---|
| Project foundation and authorization | AR-REQ-13, AR-REQ-18, AR-REQ-19, AR-REQ-24 |
| Provider catalog and local fixtures | AR-REQ-07, AR-REQ-08, AR-REQ-09, AR-REQ-10 |
| Studio route and storyboard approval | AR-REQ-01, AR-REQ-02, AR-REQ-03, AR-REQ-04, AR-REQ-05, AR-REQ-06 |
| Local asset/narration/subtitle/music stages | AR-REQ-11, AR-REQ-12 |
| Stage orchestration and resilience | AR-REQ-14, AR-REQ-15, AR-REQ-16, AR-REQ-17 |
| Composition/export/queue | AR-REQ-22, AR-REQ-23 |
| Policy and release verification | AR-REQ-20, AR-REQ-21 |

This matrix covers every `AR-REQ-*` once. Binding invariants INV-1 through INV-6 shall be accepted criteria across relevant stories.

## MVP decisions and deferred implementations

- **Local TTS:** MVP exposes TTS only when an authoritative deterministic local adapter is registered; it is not a release-blocking capability.
- **Moderation:** MVP may use deterministic/local fixture policy adapters; unsupported or inconclusive required checks block with `POLICY_REVIEW_REQUIRED`.
- **Consent/rights:** User attestation/rights metadata is required for real-person or uploaded likeness content where the repository/product policy deems it applicable.
- **Music provenance:** Bundled tracks require license, attribution, territory/platform, and permitted-use metadata before selection.
- **Measurement:** Numeric storyboard usability, MP4 validity, and approval-to-completion targets require a test sample and rubric before release; no target is invented here.
