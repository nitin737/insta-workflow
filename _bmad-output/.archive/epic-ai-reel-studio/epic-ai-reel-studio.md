---
type: epic
title: "AI Reel Studio MVP"
parent: ""
covers:
  - "AR-REQ-01"
  - "AR-REQ-02"
  - "AR-REQ-03"
  - "AR-REQ-04"
  - "AR-REQ-05"
  - "AR-REQ-06"
  - "AR-REQ-07"
  - "AR-REQ-08"
  - "AR-REQ-09"
  - "AR-REQ-10"
  - "AR-REQ-11"
  - "AR-REQ-12"
  - "AR-REQ-13"
  - "AR-REQ-14"
  - "AR-REQ-15"
  - "AR-REQ-16"
  - "AR-REQ-17"
  - "AR-REQ-18"
  - "AR-REQ-19"
  - "AR-REQ-20"
  - "AR-REQ-21"
  - "AR-REQ-22"
  - "AR-REQ-23"
  - "AR-REQ-24"
okrs: []
invariants:
  - "INV-1"
  - "INV-2"
  - "INV-3"
  - "INV-4"
  - "INV-5"
  - "INV-6"
sources:
  - "_bmad-output/epic-ai-reel-studio/prd-epic-ai-reel-studio/prd-epic-ai-reel-studio.md"
  - "_bmad-output/epic-ai-reel-studio/spec-ai-reel-studio.md"
  - "docs/reels-video-setup.md"
companions:
  - "_bmad-output/epic-ai-reel-studio/ux-ai-reel-studio.md"
  - "_bmad-output/epic-ai-reel-studio/arch-ai-reel-studio.md"
  - "_bmad-output/epic-ai-reel-studio/prd-epic-ai-reel-studio/prd-epic-ai-reel-studio.md"
after: []
refined: true
risk: high
---

# AI Reel Studio MVP

## Description

Add a distinct AI Reel Studio for Topic/Script input, deterministic Educational storyboards, explicit approval, independent generation stages, normalized MP4 preview/download, save/reopen, and account-bound queue handoff.

## Outcome

A solo creator can complete a Topic or Script Reel project using a deterministic local MVP and existing Reel composition contracts without changing existing Studio/Reel flows.

## OKRs

The source contract has no numeric OKR targets. The contract's open measurement rubric is recorded in `AR-OQ-5`.

## Invariants

- **INV-1 — Approval gate:** IF expensive asset or composition work is requested, THEN the service shall require an approved storyboard snapshot.
- **INV-2 — Capability fidelity:** The UI and API shall validate provider capabilities and shall not silently substitute unsupported values.
- **INV-3 — Flow isolation:** AI Reel Studio shall not regress existing carousel, Reel, or repurpose flows.
- **INV-4 — Account isolation:** AI Reel projects/jobs shall enforce tenant/user ownership and account/Brand Kit compatibility.
- **INV-5 — Secret isolation:** Project/job records shall not persist credentials or raw provider secrets.
- **INV-6 — Output normalization:** Every composed Reel shall pass existing 9:16, probe, storage, and 50 MB constraints.

## Requirements

- **AR-REQ-01 — Studio route:** WHEN the creator opens AI Reel Studio, the system shall show Topic and Script modes and shall preserve existing routes.
- **AR-REQ-02 — Storyboard:** WHEN Topic or Script input is submitted, the deterministic provider shall create an Educational storyboard.
- **AR-REQ-03 — Storyboard editing:** WHERE a storyboard is shown, the system shall allow supported scene and script edits.
- **AR-REQ-04 — Approval:** WHEN a storyboard is ready, the system shall require explicit approval before expensive work.
- **AR-REQ-05 — Invalidation:** WHEN storyboard content/duration/scene count changes after approval, the system shall require reapproval.
- **AR-REQ-06 — Downstream changes:** WHEN downstream-only settings change, the system shall regenerate affected stages and preserve unrelated completed stages.
- **AR-REQ-07 — Catalog:** WHEN generation configuration is rendered/submitted, the system shall source values from a versioned capability catalog.
- **AR-REQ-08 — Unsupported values:** WHEN a provider does not support a value, the system shall disable/reject it.
- **AR-REQ-09 — Fixtures:** WHEN the local storyboard adapter is used, the system shall resolve bundled versioned fixtures deterministically.
- **AR-REQ-10 — Asset fallback:** WHEN an asset fixture is unavailable, the system shall follow catalog-supported image, background, then HTML precedence.
- **AR-REQ-11 — Narration:** WHERE enabled, the system shall support silent/bundled narration and only a named deterministic local TTS implementation.
- **AR-REQ-12 — Subtitles/music:** WHERE supported, the system shall apply bundled/local presets and licensed/local tracks.
- **AR-REQ-13 — Restore:** WHEN saved/reopened, the system shall restore project state and stage outputs.
- **AR-REQ-14 — Fresh execution:** WHEN cancelled/interrupted, reopening shall require explicit fresh approved run start.
- **AR-REQ-15 — Stages:** WHEN a job runs, the system shall expose ordered independent stage states.
- **AR-REQ-16 — Manual retry:** WHEN a retryable stage fails, the system shall allow manual retry and preserve completed stages.
- **AR-REQ-17 — Cancellation:** WHEN cancelled, the system shall cancel pending/running work and keep the job non-resumable.
- **AR-REQ-18 — Account/Brand Kit:** WHEN generation starts, the system shall enforce ownership and account-compatible Brand Kit.
- **AR-REQ-19 — Queue binding:** WHEN preview/download is requested, account binding shall not be required; queue shall require re-binding.
- **AR-REQ-20 — Policy precheck:** WHEN assets/export are requested, the system shall run required policy checks.
- **AR-REQ-21 — Policy block:** WHEN a policy check fails/inconclusive, the system shall block affected work with actionable remediation.
- **AR-REQ-22 — Normalization:** WHEN composition completes, the system shall validate normalized MP4 constraints.
- **AR-REQ-23 — Export:** WHEN export validates, the system shall provide preview/download/save/queue actions.
- **AR-REQ-24 — Concurrency:** WHEN concurrent project writes occur, the system shall report conflict and require reload.

## Story Coverage Matrix

| Story | Requirements | Invariants |
|---|---|---|
| Project foundation and authorization | AR-REQ-13, AR-REQ-18, AR-REQ-19, AR-REQ-24 | INV-4, INV-5 |
| Provider catalog and fixtures | AR-REQ-07, AR-REQ-08, AR-REQ-09, AR-REQ-10 | INV-2 |
| Studio/storyboard approval | AR-REQ-01 through AR-REQ-06 | INV-1, INV-2, INV-3 |
| Local media stages | AR-REQ-10, AR-REQ-11, AR-REQ-12 | INV-2, INV-5 |
| Stage orchestration | AR-REQ-14 through AR-REQ-17 | INV-1, INV-5 |
| Composition/export/queue | AR-REQ-22, AR-REQ-23 | INV-3, INV-6 |
| Policy/release verification | AR-REQ-20, AR-REQ-21 | INV-1, INV-4 |

## Done when

- Topic and Script projects complete or fail actionably through the MVP flow.
- Storyboard approval and downstream invalidation behavior is verified.
- Provider/fixture/asset fallback contracts are deterministic.
- Manual stage retry and cancellation preserve the specified state.
- Normalized MP4 preview/download and account-bound queue handoff pass.
- Existing Reel/carousel flows remain green.

## Boundaries

- Non-goal: external providers, Prompt/Images modes, additional storyboard variants, provider video routes, voice cloning, dubbing, social publishing, analytics, and scheduling.
- Touch point: dedicated AI Reel resources in `insta-api`, distinct `/#/ai-reel-studio` route, existing `video-renderer`/storage/queue contracts.

## References

- epic PRD contract — `_bmad-output/epic-ai-reel-studio/prd-epic-ai-reel-studio/prd-epic-ai-reel-studio.md`
- source spec — `_bmad-output/epic-ai-reel-studio/spec-ai-reel-studio.md`
- Reel setup — `docs/reels-video-setup.md`

## Notes

- Decision: MVP UX and architecture companions in `_bmad-output/epic-ai-reel-studio/` are narrowed to Topic/Script, deterministic fixtures, and existing Reel normalization/queue contracts.
- Deferred implementation: TTS is exposed only behind an authoritative deterministic local adapter.
- Deferred implementation: moderation/rights/licensing integrations may use deterministic/local fixture policy adapters until authoritative engines are registered; inconclusive required checks block.
