---
id: 1
type: story
title: "Export carousel as a single ZIP or PDF bundle"
parent: "epic-carousel-studio-upgrades"
covers: ["REQ-01", "REQ-02", "REQ-03", "REQ-04", "REQ-11"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/utils/exportCarousel.ts
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/components/Header.tsx
  - carousel-maker-ui/package.json
after: []
refined: true
hitl: false
risk: medium
---

# Export carousel as a single ZIP or PDF bundle

## Description

Consolidate `carousel-maker-ui`'s duplicate PNG export code into the shared `exportCarousel.ts` helper and let users export all 5 slides as one downloadable bundle in either `.zip` format (5 PNGs plus `caption.txt` when present) or 5-page `PDF` format across both Classic Studio and Auto-Generate.

- **Shared exporter:** `App.tsx` removes its local `exportSlideByIndex` copy and reuses `exportCarousel.ts`.
- **Two bundle formats:** `.zip` (via `jszip` or equivalent) for Instagram uploads and `PDF` (via `jspdf` or equivalent) for LinkedIn carousels.
- **Safety:** Any capture failure aborts cleanly without emitting a partial archive or PDF.

## Requirements

- **REQ-01 — ZIP bundle export:** WHEN a user triggers `.zip` export in Classic Studio or Auto-Generate, the UI shall capture `#slide-1`..`#slide-5` through `exportCarousel.ts` and download one `.zip` archive containing 5 PNGs plus `caption.txt` whenever `caption` or `hashtags` are non-empty.
- **REQ-02 — PDF bundle export:** WHEN a user triggers `PDF` export in Classic Studio or Auto-Generate, the UI shall capture `#slide-1`..`#slide-5` through `exportCarousel.ts` and download one 5-page PDF sized to the active slide aspect ratio with one slide per page and zero cropping.
- **REQ-03 — Bundle export failure handling:** IF `html2canvas` fails on any slide during `.zip` or `PDF` export, THEN the UI shall abort creating a partial archive or PDF, restore export controls to idle state, and display the failing slide number and error message in the alert banner.
- **REQ-04 — Single export helper:** `App.tsx` shall delegate single-slide PNG export to `exportCarousel.ts` instead of maintaining a duplicate `html2canvas` implementation.
- **REQ-11 (OKR-1) — Classic Studio caption card:** Classic Studio (`App.tsx`) shall display editable `caption` and `hashtags` fields with a copy action synced to `CarouselData` and bundled as `caption.txt` inside `.zip` exports when non-empty.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Export isolation), `INV-2` (Route parity), `INV-3` (Preserved contracts), `INV-4` (Clean baseline presets).
- Must not change: `#slide-1`..`#slide-5` DOM IDs, single-slide PNG download filenames, existing `localStorage` keys, or `insta-api`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-01 | Valid carousel with `caption` and `hashtags` exported as `.zip` | 1 `.zip` download containing 5 valid PNGs and `caption.txt` | Unit test for caption/archive helper + live browser download check |
| REQ-01 (no caption) | Preset with no `caption` or `hashtags` exported as `.zip` | 1 `.zip` download containing 5 PNGs and no empty `caption.txt` | Unit test |
| REQ-02 | Valid carousel exported as `PDF` | 1 `.pdf` download with 5 pages sized to the active slide dimensions | Unit test for PDF page metadata + live browser check |
| REQ-03 | `html2canvas` rejects on Slide 3 | No download triggered; alert banner names Slide 3 and reason; buttons re-enabled | Unit test with mocked capture failure |
| REQ-04 | Single-slide PNG export from Classic Studio & Auto-Generate | Both routes call `exportCarousel.ts` and produce `1080×1080` PNG without preview controls | Code inspection + live browser export check |
| REQ-11 | Edit `caption` and `hashtags` in Classic Studio and export `.zip` | JSON state updates live, copy button copies caption + hashtags, and `caption.txt` inside `.zip` matches edits | Live browser check |

Verify: On `vite preview` in both Classic Studio and Auto-Generate, trigger `.zip` export and `PDF` export, confirm 1 download per action with no console errors, and confirm `node --test`, `tsc --noEmit`, `oxlint`, and `vite build` exit `0`.

## References

- parent — `_bmad-output/epic-carousel-studio-upgrades/epic-carousel-studio-upgrades.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- code — `carousel-maker-ui/src/utils/exportCarousel.ts`

## Notes

- Decision: 2026-12-25 — Classic Studio includes an editable caption/hashtags card with copy action synced to `CarouselData` (`REQ-11`).
- Risk note (`medium`): Adding `jszip` and `jspdf` increases Vite bundle size; consider dynamic `import()` inside the bundle export functions so initial page load stays fast.
