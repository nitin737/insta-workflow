---
id: 1
type: story
title: "Persist AI Reel projects, snapshots, jobs, stages, and authorization"
parent: "epic-ai-reel-studio"
covers: ["AR-REQ-13", "AR-REQ-18", "AR-REQ-19", "AR-REQ-24"]
okrs: []
invariants: ["INV-4", "INV-5"]
context:
  - "insta-api/src/main/java/com/instaworkflow/api/entity/Job.java"
  - "insta-api/src/main/resources/db/migration/V1__baseline_existing_schema.sql"
  - "insta-api/src/main/resources/db/migration/V4__reels_video_pipeline.sql"
  - "auth-service/AGENTS.md"
  - "insta-api/AGENTS.md"
after: []
refined: true
hitl: false
risk: high
---

# Persist AI Reel projects, snapshots, jobs, stages, and authorization

## Description

Create dedicated AI Reel persistence and authorization for tenant/user-owned projects, approval snapshots, jobs, stages, and progress. Project preview/download is account-independent; queue/export requires a valid re-bound account.

## Requirements

- **AR-REQ-13 — Restore:** WHEN a project is saved/reopened, the AI Reel service shall restore creation mode, content, configuration, storyboard, approval state, stage outputs, and edits.
- **AR-REQ-18 — Account/Brand Kit:** WHEN a project is generated, the AI Reel service shall enforce tenant/user ownership and account-compatible Brand Kit context.
- **AR-REQ-19 — Queue binding:** WHEN preview/download is requested, account binding shall not be required; WHEN queue/export handoff is requested, the service shall require re-binding to a valid account.
- **AR-REQ-24 — Concurrency:** WHEN concurrent project writes occur, the AI Reel service shall report a conflict and require reload; it shall not merge writes.
- **INV-4 — Isolation:** IF an operation crosses tenant/user/account/Brand Kit authorization boundaries, THEN the AI Reel service shall deny it.
- **INV-5 — Secret isolation:** IF provider credentials or account credentials are supplied, THEN AI Reel persistence shall not store raw secrets.

## Invariants & Boundaries

- Binding invariants: `INV-4`, `INV-5`
- Must not change: existing `jobs` media/publishing contracts or account credential storage.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
|---|---|---|---|
| Save/restore | Two projects and valid/invalid account context | Authorized project state restores; unauthorized state denies | API/integration tests |
| Concurrent write | Same project version from two sessions | Conflict response; reload required | API test |
| Preview/download | No active account binding | Authorized preview/download remains available | API/UI test |
| Queue handoff | No valid account binding | Re-binding required | API/UI test |

Verify: run focused `insta-api` migration/API tests and confirm no credential or provider secret appears in persisted records.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-ai-reel-studio/epic-ai-reel-studio.md, section Requirements`
- existing ownership — `insta-api/src/main/java/com/instaworkflow/api/entity/Job.java`
- service guidance — `insta-api/AGENTS.md`

## Notes

- Open question: confirm auth subject claim and tenant identifier conventions in `auth-service/AGENTS.md`.
