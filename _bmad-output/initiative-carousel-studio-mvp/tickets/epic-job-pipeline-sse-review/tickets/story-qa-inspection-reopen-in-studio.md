---
id: 2
type: story
title: "QA score/notes, PDF link inspection, and one-click Reopen in Studio"
parent: "epic-job-pipeline-sse-review"
covers: ["E04-REQ-04", "E04-REQ-05", "E04-REQ-06", "E04-REQ-07"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/utils/draftStore.ts
  - carousel-maker-ui/src/utils/slideBlockAdapter.ts
  - carousel-maker-ui/src/App.tsx
after: [1]
refined: true
hitl: false
risk: low
---

# QA score/notes, PDF link inspection, and one-click Reopen in Studio

## Description

Surfaces visual QA feedback, rendered PDF links, and error diagnostics directly on `/queue` job cards and adds a shared one-click **Reopen in Studio** workflow (consumed again by `E05`'s calendar drawer) so creators can edit any generated job's slides locally using `E01`'s draft store and `E03`'s unified `SlideBlock` schema.

- **QA & artifact inspection:** Displays color-coded `qaScore` badge, `qaNotes`, validated `http(s)://` `pdfUrl` link, and `errorMessage` details on `/queue`.
- **Reopen in Studio contract:** Exports a pure/reusable `reopenJobInStudio` helper that parses and validates `job.carouselJson` (legacy `slide1`–`slide5` or variable `slides[]`), imports it via `importCarouselDraft` (`source: 'imported'`), writes Classic Studio's active draft pointer, and navigates to `/`.

## Requirements

- **E04-REQ-04 — QA score, notes & PDF inspection:** WHEN a job includes `qaScore`, `qaNotes`, or `pdfUrl`, its `/queue` card shall display a color-coded QA score badge (e.g. `>= 80` pass, `60–79` warn, `< 60` low), readable `qaNotes`, and a safe `http(s)://` PDF link (`target="_blank" rel="noopener noreferrer"`).
- **E04-REQ-04 — Error diagnostics & unsafe URL filtering:** Unsafe `pdfUrl` schemes (e.g. `javascript:`, `data:`) shall be ignored cleanly; `FAILED` / `PUBLISH_FAILED` jobs shall display `errorMessage` clearly inside the card without breaking layout.
- **E04-REQ-05 — Shared Reopen in Studio helper (`E01` + `E03` + `E05`):** WHEN a creator clicks **Reopen in Studio** on a job with valid `carouselJson` (either legacy `slide1`–`slide5` or non-empty valid `slides[]`), the shared `reopenJobInStudio` helper shall parse and validate the JSON via `validateGeneratedCarouselPayload`, save it into `DraftRepository` via `importCarouselDraft` (`source: 'imported'`), set Classic Studio's active draft ID pointer (`localStorage`), and navigate to `/`.
- **E04-REQ-06 — Invalid or missing `carouselJson` guard:** IF `job.carouselJson` is null, blank, malformed JSON, or fails `validateGeneratedCarouselPayload`, THEN **Reopen in Studio** shall be disabled (when missing) or surface an actionable inline error (when malformed) without creating a corrupt draft or overwriting Studio's active draft (`INV-5`).
- **E04-REQ-07 — Existing queue compatibility:** All existing approve, schedule, publish-now, retry, and live SSE streaming controls from Story `4.1` and `epic-instagram-publishing` shall continue working unchanged (`INV-1`, `INV-3`).

## Invariants & Boundaries

- Binding invariants: `INV-1` (routes & API compatibility), `INV-2` (export fidelity, zero editor chrome), `INV-3` (reuse existing `/queue` actions), `INV-5` (graceful backend degradation)
- Must not change: `importCarouselDraft` signature in `draftStore.ts` or `validateGeneratedCarouselPayload` contract in `instaApi.ts`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-04 | Job with `qaScore: 88`, `qaNotes`, `https://.../deck.pdf` vs `javascript:alert(1)` | Score badge, notes, and safe PDF link render; unsafe `javascript:` URL ignored | `node --test` + browser CDP check |
| E04-REQ-05 | Reopen legacy 5-slide job AND variable `slides[]` job | Saved via `importCarouselDraft` (`source: 'imported'`), active draft pointer updated, `/` renders imported slides cleanly | `node --test` + browser CDP check |
| E04-REQ-06 | Job with `carouselJson: null` vs `"{ broken"` | Missing disables button; malformed shows inline error without creating draft or mutating active draft | `node --test` + browser CDP check |
| E04-REQ-07 | Existing queue & SSE controls on `/queue` | All actions work unchanged | `node --test` |

Verify: Open `/#/queue` with jobs carrying high/low QA scores, safe/unsafe PDF URLs, valid legacy and variable `carouselJson`, and malformed/missing JSON; confirm safe inspection and one-click **Reopen in Studio** into `/`.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-job-pipeline-sse-review/epic-job-pipeline-sse-review.md`, section Requirements
- companion — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-content-calendar-views/epic-content-calendar-views.md` (reuses `reopenJobInStudio` in `E05` drawer)
- code — `carousel-maker-ui/src/utils/draftStore.ts`
- code — `carousel-maker-ui/src/services/instaApi.ts`
