---
id: 4
type: story
title: "Topic Backlog inline editing, priority reorder, and Gemini preview-before-save"
parent: "epic-auto-queue-v2"
covers: ["REQ-13", "REQ-14", "REQ-15", "REQ-16"]
okrs: ["OKR-4"]
invariants: ["INV-4", "INV-5"]
context:
  - carousel-maker-ui/src/services/autoQueueApi.ts
  - carousel-maker-ui/src/components/auto-queue/TopicBacklogTab.tsx
  - carousel-maker-ui/src/components/auto-queue/InventTopicsPreviewModal.tsx
  - carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx
  - carousel-maker-ui/src/hooks/useDialogFocus.ts
  - carousel-maker-ui/tests/autoQueueApi.test.ts
  - insta-api/src/main/java/com/instaworkflow/api/dto/autoqueue/PatchAutoQueueTopicRequest.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/autoqueue/InventTopicsRequest.java
  - _bmad-output/epic-auto-queue-v2/ux-auto-queue-v2.md
after: [1]
refined: true
hitl: false
risk: low
---

# Story 4: Topic Backlog inline editing, priority reorder, and Gemini preview-before-save

## Description

Unlock backend capabilities that already exist in `insta-api` (`PatchAutoQueueTopicRequest` full edit + `sortOrder`, and `InventTopicsRequest.persist = false`), and surface non-blocking winning-pillar hints from `GET /api/v1/analytics/summary`.

## Requirements

- **REQ-13 (OKR-4) — Full topic PATCH client helper:**
  - Add `patchAutoQueueTopic(topicId, patch)` in `carousel-maker-ui/src/services/autoQueueApi.ts` supporting `topic`, `pillar`, `tone`, `deckFormat`, `slideCount`, `status`, and `sortOrder` (keep `patchAutoQueueTopicStatus` as a thin wrapper so existing callers/tests stay intact).
- **REQ-14 (OKR-4) — Inline edit & priority reorder:**
  - Add inline `Edit` mode on each backlog row (`topic`, `pillar`, `tone`, `deckFormat`, `slideCount` `3–10` disabled for `REPO_CARD_LEGACY`), saving via `patchAutoQueueTopic` with inline validation.
  - Add `↑` / `↓` priority buttons on `PENDING` rows (when viewing all formats or same format) that swap `sortOrder` values between adjacent items via `patchAutoQueueTopic` and refresh the list.
- **REQ-15 (OKR-4, INV-4) — Gemini `persist: false` preview-before-save modal:**
  - Change **Invent Topics (Gemini)** buttons (backlog form + stock strip quick invent) to call `inventAutoQueueTopics({ ..., persist: false })`.
  - Render returned items in `InventTopicsPreviewModal` (using `useDialogFocus`): checkboxes (all pre-checked), editable title input per item, `Regenerate` button, and **`Save N Selected Topics`** (calls `createAutoQueueTopics` with only checked edited items).
  - Closing/cancelling discards unconfirmed suggestions (zero DB rows created).
  - Gemini `429` quota countdown displays inside the modal without dismissing it.
- **REQ-16 (OKR-4) — Insights winning-pillar hint badge:**
  - Fetch `GET /api/v1/analytics/summary` (optional `?instagramAccountId=` when scoped) via React Query (`retry: false`, best-effort).
  - If `recommendedPillar` is present, render a subtle `"Insights pick: {pillar}"` chip in Topic Backlog and Schedule Editor (clicking in Backlog fills the pillar input). If analytics fails or has no samples, fail silently.

## Invariants & Boundaries

- Binding invariants: `INV-4`, `INV-5`.
- Keep button-click-only Gemini topic invention (`AutoQueueService` overnight runner untouched).
- Zero backend changes required.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-13 | `patchAutoQueueTopic(id, { topic, sortOrder })` | Sends `PATCH /api/v1/auto-queue/topics/{id}` with expected JSON body | `tests/autoQueueApi.test.ts` |
| REQ-14 | Edit topic title inline & swap `↑`/`↓` order | Persists updated fields and new `sortOrder` across page refresh | Manual smoke + unit test |
| REQ-15 | Click `Invent Topics`, uncheck 1, edit 1, click Cancel | Zero `POST /topics` requests sent; backlog unchanged | Manual smoke + network check |
| REQ-15 | Click `Invent Topics`, uncheck 1, edit 1, click `Save` | `POST /topics` saves only checked edited items | Manual smoke + network check |
| REQ-16 | Analytics endpoint returns `500` or empty | Backlog and Schedule Editor stay fully usable with zero error banner | Manual smoke |
