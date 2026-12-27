---
title: "E03 — Single-Image & Story Export/Publish: Experience Contract"
status: final
created: "2026-12-27"
updated: "2026-12-27"
epic: epic-single-image-story-formats
sources:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/epic-single-image-story-formats.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/EXPERIENCE.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/ux-epic-single-image-story-formats/ux-epic-single-image-story-formats.md
---

# E03 — Single-Image & Story Export/Publish: Experience Contract

> **Inheritance:** Read-only extension of [carousel-maker-ui/DESIGN.md](../../../../../carousel-maker-ui/DESIGN.md) (`Go-AI Tech Neon` `0.2.0-alpha`) and [E02 EXPERIENCE.md](../../epic-multi-account-publishing/ux-epic-multi-account-publishing/EXPERIENCE.md). All `{path.to.token}` references resolve directly against `DESIGN.md`. Epic ticket Requirements (`E03-REQ-01`–`E03-REQ-12`) win on any conflict.

## Information Architecture

| Surface | Reached from | Purpose | Covers REQ |
| --- | --- | --- | --- |
| **`/#/auto` `Media Format` selector & `OQ-3` notice** | Left generator rail on `/#/auto` | Switches between `CAROUSEL`, `SINGLE_IMAGE` (`1:1`/`4:5`, default `4:5`), and `STORY` (`9:16` locked, no-caption/no-sticker notice) | `E03-REQ-10` |
| **Preview toolbar `9:16`, `Safe Zone` toggle & JPEG export** | Studio & `/#/auto` preview toolbar | Previews `1080×1920`, toggles `250px` top/bottom danger bands (default ON for `9:16`, always stripped on export), exports sRGB JPEG (`quality: 0.9`, `<= 8 MB`) | `E03-REQ-09` |
| **`PublishToInstagramAction` format-aware summary** | `Publish…` button on `/` & `/#/auto` | Shows `SINGLE_IMAGE` (editable caption) or `STORY` (`9:16`, caption hidden + `OQ-3` warning) + resolved `@handle` | `E03-REQ-10` |
| **`/queue` format badges & `sourceJobId` lineage** | `/queue` list, calendar views, `QueueJobDrawer` | Displays `CAROUSEL`, `SINGLE_IMAGE`, `STORY` chips and links repurposed jobs back to their source deck | `E03-REQ-11` |
| **`RepurposeModal` (Option B focused dialog)** | `Repurpose…` button in `QueueJobDrawer` (on `COMPLETED`/`APPROVED`/`PUBLISHED` `CAROUSEL` jobs) | Picks source slide (`S1..SN`), `SINGLE_IMAGE` aspect (`4:5`/`1:1`), optional account override, and triggers `Story`, `Feed Single`, or 1-click `Story + Feed Single (Batch)` | `E03-REQ-11` |

*Non-UI epic requirements:* `E03-REQ-01`–`E03-REQ-08` (Flyway `V3`, `renderer` SSR `9:16`, Playwright JPEG capture, Meta Graph API publish & `/repurpose` endpoint) live in Stories `3.1` and `3.2`.

## Key Flows

### Flow 1 — Create & export a `9:16` Story frame (`E03-REQ-09`, `E03-REQ-10`, `OQ-3`)
1. Operator selects `Story (9:16)` under `Media Format` on `/#/auto`.
2. Aspect ratio locks to `9:16 · 1080×1920`, caption/hashtags hide from the publish payload, and the inline amber `OQ-3` notice explains Stories via API do not support captions or interactive stickers.
3. The preview frame opens with **`Safe Zone: ON`** (Option A) displaying dashed amber `250px` top and bottom danger zones (`profile header` / `reply bar`).
4. Operator toggles `Safe Zone: OFF` for a clean full-bleed check, then clicks `Export JPEG`.
5. `exportCarousel.ts` always strips safe-zone overlays and editor chrome (`MVP INV-2`), encodes a `1080×1920` sRGB JPEG (`quality: 0.9`), and triggers download when `<= 8 MB`.
- **Failure branch:** If encoded JPEG exceeds `8 MB`, export stops with an inline `.inline-banner-error` message naming the size limit while preserving the canvas and local drafts.

### Flow 2 — Create & publish a `SINGLE_IMAGE` post (`E03-REQ-09`, `E03-REQ-10`)
1. Operator selects `Single Image` on `/#/auto`; aspect ratio defaults to `4:5` (`1080×1350`) with `1:1` (`1080×1080`) selectable.
2. Operator edits caption/hashtags and opens `PublishToInstagramAction`.
3. Modal displays the resolved `@handle`, `SINGLE_IMAGE` + aspect chips, editable caption, and uploads 1 sRGB JPEG (`<= 8 MB`) routed per `E02` (`INV-4`).
- **Legacy rule:** Leaving `Media Format` on `CAROUSEL` omits `mediaFormat` and `aspectRatio` when unset (`INV-6`).

### Flow 3 — Repurpose a completed Carousel via `RepurposeModal` (Option B) (`E03-REQ-11`, `OKR-3`)
1. Operator opens a `COMPLETED`, `APPROVED`, or `PUBLISHED` `CAROUSEL` job inside `QueueJobDrawer`.
2. Operator clicks **`Repurpose…`** to open the focused `RepurposeModal` dialog.
3. Operator selects a source slide tile (`S1`–`SN`, defaulting to `S1`), chooses `SINGLE_IMAGE` aspect (`4:5` default / `1:1`), and optionally overrides the target Instagram account.
4. Operator clicks **`Story + Feed Single (Batch)`** (or either single-target button).
5. Client calls `POST /api/v1/carousels/{jobId}/repurpose` for `STORY` (`9:16`) and `SINGLE_IMAGE` (`4:5`/`1:1`) sequentially, displays per-item `[OK]` results carrying `sourceJobId`, and refreshes `/queue` so both new jobs appear with format chips and lineage links.
- **Partial failure branch:** If one item succeeds and the other fails (e.g., `500`), the modal **stays open**, displays the succeeded item as created, and provides an inline **`Retry`** button for the failed item only (never re-running or duplicating the succeeded job).

## State Patterns

| Surface | Cold load | Populated | Empty | Error / `> 8 MB` / Partial fail | Offline | Focus & Chrome rules |
| --- | --- | --- | --- | --- | --- | --- |
| **`/#/auto` format & safe-zone** | Inherits `/#/auto` load | Shows `CAROUSEL` / `SINGLE_IMAGE` / `STORY` pills; `9:16` opens with `Safe Zone: ON` | Prompt placeholder adapted for single frame | Inline error on `> 8 MB` JPEG; drafts & Brand Kits untouched (`MVP INV-5`) | Local JPEG/PNG export continues offline; remote queue disabled with amber banner | Safe-zone overlays use `pointer-events: none` and are excluded from every export (`MVP INV-2`) |
| **`PublishToInstagramAction`** | Inherits loaded accounts | Shows format chip, aspect chip, `@handle` route; hides caption for `STORY` | Warns on unlinked custom kit (`INV-4`) | Inline `.publish-error-box` for `400`/`500` preserving canvas state | Disables submit with offline warning | Reuses `E02` focus trap & `Escape` behavior |
| **`QueueJobDrawer` + `RepurposeModal`** | Inherits queue drawer load | Shows `Repurpose…` only on eligible `CAROUSEL` jobs; tiles `S1..SN` | Source deck without slides disables `Repurpose…` with tooltip | Partial batch keeps modal open with per-item `[OK]` + inline **`Retry`** on failed item; `404`/`400` shown inline | Disables repurpose submit with amber banner | `role="dialog"`, `aria-modal="true"`, traps focus, `Escape` closes modal back to `Repurpose…` trigger |

## Component Patterns

- **Format Chips:** Reuse `E02`'s `.ig-format-chip` grammar (`{typography.ui-label}`, uppercase mono, `{rounded.sm}`):
  - `CAROUSEL` / `SINGLE_IMAGE`: Go Cyan tint (`{colors.tertiary}`, `rgba(0, 173, 216, 0.12)`).
  - `STORY`: Neural Violet tint (`{colors.neon-ai}`, `rgba(139, 92, 246, 0.14)`, text `#C4B5FD`) so vertical `9:16` assets scan distinctly inside `/queue`.
- **Safe-Zone Guide Overlay:** Top and bottom `250px` logical bands (`62.5px` at `480px` preview height) rendered as translucent diagonal amber hatching (`{colors.status-warning}`) with dashed inner border and uppercase labels (`Top 250px · Profile header`, `Bottom 250px · Reply bar`). Always omitted during `html2canvas` / Playwright capture (`MVP INV-2`).
- **`RepurposeModal`:** Reuse `.publish-modal-backdrop` / `.publish-modal` (`max-width: 560px`, `{colors.primary}`, `1px solid rgba(0, 173, 216, 0.42)`), 5-column slide tile grid on desktop (`3`-column on `<= 640px`), and `>= 44px` mobile touch targets.
- **Lineage Chip:** Subtle dashed violet callout (`Source deck: #<short-id>`) inside `QueueJobDrawer` and job cards when `job.sourceJobId` is non-null.

## Microcopy and Accessibility

| Context | Do | Don't |
| --- | --- | --- |
| `STORY` `OQ-3` constraint | `Instagram Stories API constraint: Captions and interactive stickers (link, poll, question, music) are not supported. Put your headline and CTA directly inside the safe zone.` | `Caption disabled` |
| Safe-zone toggle | `Safe Zone: ON` / `Safe Zone: OFF` + `Always stripped on export` | `Overlay` |
| `> 8 MB` JPEG block | `JPEG exceeds Instagram's 8 MB limit. Export stopped; your canvas and drafts are intact.` | `Export failed` |
| Partial batch fail | Show created badge on succeeded job + `Retry` button on failed job inside open modal | Close modal or re-run both |

- **Accessibility:** `role="dialog"` + `aria-modal="true"` + focus trap on `RepurposeModal`; `role="status"` on `OQ-3` notices and export confirmations; `role="alert"` on `> 8 MB` and batch failures; color dots always paired with uppercase format/status text; `>= 44px` touch targets at `<= 640px`.

## Mockups

- [single-image-story-prototype.html](mockups/single-image-story-prototype.html) — Interactive `Go-AI Tech Neon` prototype covering `/#/auto` + `9:16` safe-zone toggle + JPEG export, `PublishToInstagramAction` (`SINGLE_IMAGE` vs `STORY`), `/queue` format badges + `sourceJobId` lineage, `RepurposeModal` (Option B), and simulator toggles (`Normal`, `JPEG > 8 MB`, `Partial Batch Fail`, `API Offline`).
