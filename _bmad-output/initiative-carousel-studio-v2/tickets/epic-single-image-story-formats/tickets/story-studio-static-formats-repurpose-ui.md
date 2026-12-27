---
id: 3
type: story
title: "Studio 9:16 preview, JPEG export, /queue repurpose batch UI, and spec close"
parent: "epic-single-image-story-formats"
covers: ["E03-REQ-09", "E03-REQ-10", "E03-REQ-11", "E03-REQ-12"]
okrs: ["OKR-3"]
invariants: ["INV-4", "INV-5", "INV-6"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/ux-epic-single-image-story-formats/EXPERIENCE.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/ux-epic-single-image-story-formats/mockups/single-image-story-prototype.html
  - carousel-maker-ui/src/utils/slideHelpers.ts
  - carousel-maker-ui/src/utils/exportCarousel.ts
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/components/QueueJobDrawer.tsx
  - carousel-maker-ui/src/components/QueueCalendarViews.tsx
  - carousel-maker-ui/src/components/PublishToInstagramAction.tsx
  - docs/specs/automation_spec.md
after: [1, 2]
refined: true
hitl: false
risk: low
---

# Studio 9:16 preview, JPEG export, /queue repurpose batch UI, and spec close

## Description

Connect `carousel-maker-ui` to Stories `1` and `2` for creating, previewing, exporting, and repurposing `SINGLE_IMAGE` (`1:1`/`4:5`) and `STORY` (`9:16`) posts, and close out `docs/specs/automation_spec.md`:

- **Preview & chrome-free JPEG export:** Extend `AspectRatio` to `'9:16'` (`1080×1920`), add a toggleable Story safe-zone guide overlay (`top`/`bottom 250px`) excluded from exports (`MVP INV-2`), and add single-frame JPEG export (`quality: 0.9`, `<= 8 MB` check).
- **Creation & repurposing flows:** Add `Media Format` selector on `/#/auto` (showing the `OQ-3` Story no-caption/no-sticker notice), format badges + `sourceJobId` lineage in `/queue`, and single + 1-click **"Repurpose → Story + Feed Single"** batch actions in `QueueJobDrawer` (`OKR-3` Excellent).

## Requirements

- **E03-REQ-09 — `9:16` aspect ratio preset (`MVP INV-1`):** `carousel-maker-ui` shall extend `AspectRatio` in `slideHelpers.ts` to `'1:1' | '4:5' | '9:16'` (`1080×1920`) while keeping `'1:1'` as default.
- **E03-REQ-09 — Toggleable safe-zone guide (`MVP INV-2`, `OQ-3`):** Studio and `/#/auto` shall render a toggleable `9:16` Story safe-zone overlay (default **ON** when `9:16` / `STORY` opens) marking the top and bottom `250px` danger zones and exclude that overlay (and all editor chrome) from exported PNG and JPEG blobs.
- **E03-REQ-09 — Single-frame JPEG export (`OQ-3`, `MVP INV-1`):** `exportCarousel.ts` shall export single-frame JPEG blobs (`quality: 0.9`), warning or rejecting when the encoded blob exceeds `8 MB`, while preserving existing PNG, ZIP, and PDF exports.
- **E03-REQ-10 — `/#/auto` format selector (`OQ-3`, `INV-6`):** `/#/auto` shall provide a `Media Format` selector (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, defaulting to `CAROUSEL`), allowing `1:1`/`4:5` (default `4:5`) for `SINGLE_IMAGE` and locking `9:16` for `STORY`.
- **E03-REQ-10 — Story API constraints notice (`OQ-3`):** WHEN `STORY` is selected on `/#/auto` or in `PublishToInstagramAction`, the UI shall display an inline notice that Instagram Stories via API do not support captions or interactive stickers and omit `caption` from Story upload/publish metadata.
- **E03-REQ-10 — Legacy payload omission (`INV-6`):** WHEN `CAROUSEL` is selected without explicit overrides, `instaApi.ts` shall omit `mediaFormat` and `aspectRatio` for legacy callers.
- **E03-REQ-11 — `/queue` format badges & lineage:** `QueuePage`, `QueueCalendarViews`, and `QueueJobDrawer` shall display `CAROUSEL`, `SINGLE_IMAGE`, and `STORY` format badges and display `sourceJobId` lineage when present on a job.
- **E03-REQ-11 — Repurpose & 1-click batch actions (`OKR-3`, `MVP INV-5`):** On `COMPLETED`, `APPROVED`, or `PUBLISHED` `CAROUSEL` jobs, `QueueJobDrawer` shall provide a **`Repurpose…`** button opening a focused **`RepurposeModal`** (Option B: `S1..SN` slide tile picker, `1:1`/`4:5` aspect toggle, optional account override, **Story (9:16)**, **Feed Single**, and 1-click **Story + Feed Single (Batch)**) calling `POST /api/v1/carousels/{jobId}/repurpose`. On partial batch failure, the modal shall stay open showing `[OK]` on the succeeded item and an inline **`Retry`** button on the failed item without duplicating the succeeded job or clearing existing queue state.
- **E03-REQ-12 (`OKR-3`) — Spec sync & verification:** `docs/specs/automation_spec.md` §3A, §3B, and §3C shall be updated for `SINGLE_IMAGE`, `STORY`, Flyway `V3`, JPEG capture, and `/repurpose`, and automated tests shall confirm fresh + repurposed flows, dry-run validation (`INV-5`), account routing (`INV-4`), and zero `CAROUSEL` regressions (`INV-6`).

## Invariants & Boundaries

- Binding invariants: `INV-4` (account-routed publishing), `INV-5` (dry-run safety across formats), `INV-6` (legacy carousel preservation), `MVP INV-1` (backwards compatibility), `MVP INV-2` (chrome-free exports), `MVP INV-5` (graceful backend degradation)
- Must not change: Existing `BrandKit`, `SlideStripBar`, `InstagramAccountsModal`, `IndexedDB` draft storage, or legacy `1:1`/`4:5` carousel export filenames.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-09 | Select `9:16`, toggle safe-zone overlay ON, export JPEG | Preview shows top/bottom `250px` safe-zone guides; exported JPEG is `1080×1920`, chrome-free (no overlay), `<= 8 MB` | Unit tests + Playwright live check |
| E03-REQ-10 | Select `STORY` vs `SINGLE_IMAGE` vs `CAROUSEL` on `/#/auto` | `STORY` locks `9:16`, shows no-caption/no-sticker notice, omits `caption`; `SINGLE_IMAGE` defaults `4:5`; `CAROUSEL` omits fields when unset | `carousel-maker-ui` unit tests + live UI check |
| E03-REQ-11 | Open a `COMPLETED` `CAROUSEL` job in `QueueJobDrawer` and click batch repurpose | Dispatches `STORY` + `SINGLE_IMAGE` `/repurpose` calls, refreshes queue showing format badges + `sourceJobId`, preserves state on HTTP error | Unit tests + live UI check |
| E03-REQ-12 | Full suite + spec review | `node --test`, `tsc --noEmit`, `oxlint`, `vite build`, and `insta-api`/`renderer` tests exit `0`; `automation_spec.md` §3A/§3B/§3C updated | Full verification commands |

Verify: Run `node --test tests/*.test.ts`, `npx tsc --noEmit`, `npx oxlint`, and `npm run build` in `carousel-maker-ui/`, then smoke-check `/#/auto` (`9:16` safe-zone toggle) and `/#/queue` repurpose actions against running `insta-api`.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/epic-single-image-story-formats.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- ux — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/ux-epic-single-image-story-formats/EXPERIENCE.md`, sections `#information-architecture`, `#key-flows`, `#state-patterns`, `#component-patterns`, `#microcopy-and-accessibility`, `#mockups`
- mockup — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/ux-epic-single-image-story-formats/mockups/single-image-story-prototype.html`
- spec — `docs/specs/automation_spec.md`, sections 3A, 3B, 3C

## Notes

- Decision: 2026-12-27 — **UX companion completed & adopted:** Sally (`ux-epic-single-image-story-formats/`) settled Option A (`Safe Zone: ON` default for `9:16`/`STORY`, always stripped on export), Option B (`Repurpose…` button opening focused `RepurposeModal` with slide picker & account override), and partial-failure retry without duplicating the succeeded job.
- Decision: 2026-12-27 — Includes `OKR-3` Excellent 1-click **"Repurpose → Story + Feed Single"** batch action in `RepurposeModal`.
