---
id: 5
type: story
title: "Orchestrate Reel stages, progress, manual retry, and cancellation"
parent: "epic-ai-reel-studio"
covers: ["AR-REQ-14", "AR-REQ-15", "AR-REQ-16", "AR-REQ-17"]
okrs: []
invariants: ["INV-1", "INV-5"]
context: ["insta-api/AGENTS.md", "docs/reels-video-setup.md"]
after: [3, 4]
refined: true
hitl: false
risk: high
---

# Orchestrate Reel stages, progress, manual retry, and cancellation

## Description

Run approved Reel jobs through independent stages with progress snapshots/events, manual retry, downstream invalidation, cancellation, and fresh-run-only reopen behavior.

## Requirements

- **AR-REQ-14 — Fresh execution:** WHEN a cancelled/interrupted job is reopened, the system shall require explicit fresh approved run start.
- **AR-REQ-15 — Stage states:** WHEN a job runs, the system shall expose independent states for finalization, assets, narration, subtitles, composition, and export validation.
- **AR-REQ-16 — Manual retry:** WHEN a retryable stage fails, the system shall allow manual retry of only that stage and preserve completed stages.
- **AR-REQ-17 — Cancellation:** WHEN cancelled, the system shall cancel pending/running work, preserve completed stage outputs, and mark the job non-resumable.
- **INV-5 — Secret isolation:** IF stage/progress data is persisted or emitted, THEN it shall not contain credentials or raw provider secrets.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
|---|---|---|---|
| Stage failure | Failed retryable stage | Completed stages preserved; retry available | Orchestration test |
| Manual retry | User retries stage | Only failed stage runs, downstream stale/re-run | Orchestration test |
| Cancel | Running job cancelled | Pending/running cancelled; fresh-run required | Orchestration test |
| Interrupted reopen | Reopen interrupted job | Project restores; no automatic resume | API/UI test |

Verify: run orchestration contract tests and confirm progress snapshots/events reconcile after replay.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-ai-reel-studio/epic-ai-reel-studio.md, section Requirements`
- Reel setup — `docs/reels-video-setup.md`

## Notes

- No automatic retry is permitted in MVP.
