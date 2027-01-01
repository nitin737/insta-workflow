---
id: 5
type: story
title: "Inline caption and hashtag editing on queued jobs (Gated on OQ-1)"
parent: "epic-auto-queue-v2"
covers: ["REQ-17"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2"]
context:
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - carousel-maker-ui/src/components/auto-queue/SlotReviewPane.tsx
  - carousel-maker-ui/src/components/QueueJobDrawer.tsx
  - docs/specs/automation_spec.md
after: [2, 3]
refined: false
hitl: true
risk: medium
---

# Story 5: Inline caption & hashtag editing on queued jobs (Deferred per `OQ-1`)

> **DEFERRED (2027-01-01, `OQ-1`).** Not part of the active implementation pass for `epic-auto-queue-v2`. Creators use **Reopen in Studio** + **Copy Caption** until real usage justifies syncing edits across `jobs.caption`, `jobs.hashtags`, and `jobs.carousel_json`.

## Why It Is Gated

`GenerationController.java` currently has **no** endpoint to update caption/hashtags on an existing `Job` (`PATCH /api/v1/carousels/{jobId}/caption` does not exist). Before Amelia builds this, decide:

1. **Build it vs. skip it?** Is `Reopen in Studio` + Copy Caption enough, or do you want true inline editing inside Auto-Queue & `/queue`?
2. **Sync semantics (`OQ-1`):** Should the endpoint update only `jobs.caption` and `jobs.hashtags`, or also sync into `jobs.carousel_json` so **Reopen in Studio** reflects the edited copy?

## Draft Sketch (To Be Finalized After `OQ-1`)
- Backend: `PATCH /api/v1/carousels/{jobId}/caption` accepting `{ caption, hashtags }`, allowed only when `status` is `COMPLETED` (or `APPROVED` before publish claim), returning `409 Conflict` for `PUBLISHING`/`PUBLISHED`, validating `caption <= 2200` chars.
- Frontend: Inline Edit/Save/Cancel toggle inside `SlotReviewPane` (and optionally `QueueJobDrawer`), updating React Query cache immediately and re-running `publishLinter.ts` live as the user types.
- Doc sync: Add route to `docs/specs/automation_spec.md`.
