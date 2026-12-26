---
id: 1
type: story
title: "Persist brand kits in IndexedDB and apply tokens across /, /auto, and exports"
parent: "epic-reusable-brand-kits"
covers: ["E02-REQ-01", "E02-REQ-02", "E02-REQ-03", "E02-REQ-04", "E02-REQ-09"]
okrs: ["OKR-5"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/utils/exportCarousel.ts
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
after: ["1.1"]
refined: true
hitl: false
risk: medium
---

# Persist brand kits in IndexedDB and apply tokens across /, /auto, and exports

## Description

Creators store and reuse named Brand Kits locally in IndexedDB instead of retyping a handle and theme per carousel, with exported files matching the live preview.

- **Local persistence:** Adds an async `BrandKitRepository` (plus in-memory test adapter) backed by IndexedDB, linked from `E01`'s draft `brandKitId` slot.
- **Studio wiring:** Adds Brand Kit creation, editing, and switching controls on Classic Studio (`/`) and Auto-Generate (`/auto`), exporting a typed `BrandKitTokens` contract for `E03`.
- **Export parity:** Passes the active kit's `bgHex` into `captureSlideElementCanvas` so PNG, `.zip`, `PDF`, and upload outputs match preview backgrounds.

## Requirements

- **E02-REQ-01 — Persist brand kits locally:** WHEN a creator saves a new or edited Brand Kit, `BrandKitRepository` shall persist `id`, trimmed `name`, `handle`, `initials` or optional logo data URL, `accent`, `secondaryAccent`, `bgHex`, `surfaceHex`, `bgStyle` (`solid` | `grid` | `radial`), `fontPair`, `ctaFooter`, `isDefault`, `createdAt`, and `updatedAt` in IndexedDB.
- **E02-REQ-02 — Default fallback & draft attachment:** WHEN a draft has no `brandKitId` or zero custom kits exist, Studio shall apply the built-in `Go-AI Tech Neon` profile.
- **E02-REQ-02 — Bind kit on selection:** WHEN a creator selects a Brand Kit on `/` or `/auto`, the active draft shall update its `brandKitId` to that kit's `id`.
- **E02-REQ-03 — Token contract & live preview:** The Brand Kit module shall export `BrandKitTokens` (`bgHex`, `surfaceHex`, `accent`, `secondaryAccent`, `bgStyle`, `fontPair`, `handle`, `ctaFooter`) to drive slide previews on `/` and `/auto` without mutating Studio shell tokens.
- **E02-REQ-04 — Export background fidelity:** WHEN `captureSlideElementCanvas` captures a slide for PNG, `.zip`, `PDF`, or direct upload export, it shall render the active kit's `bgHex` instead of hardcoding `#0B0F19`.
- **E02-REQ-09 (OKR-5) — Reload persistence across routes:** WHEN a creator creates, edits, or switches a Brand Kit and reloads or navigates between `/` and `/auto`, Studio shall restore the persisted kit list and active draft's `brandKitId`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (existing routes & 5-slide/aspect-ratio compatibility), `INV-2` (export fidelity, zero editor chrome), `INV-4` (no secrets or cloud auth), `INV-5` (graceful backend degradation)
- Must not change: `insta-api` endpoints, database schemas, or `DESIGN.md` shell color tokens.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-01 | Save kit `{ name: "Neural Lab", accent: "#8B5CF6", bgHex: "#0D0B18" }` | Record persists in `BrandKitRepository` with trimmed `name` and timestamps | `node --test` (in-memory adapter) |
| E02-REQ-02 | Open draft with `brandKitId: null` | Preview falls back to `Go-AI Tech Neon` (`#0B0F19`, `#00ADD8`) | Unit test + browser check |
| E02-REQ-03 | Switch active kit on `/` and `/auto` | Slide preview updates handle, accent, bgStyle, fontPair, and CTA footer immediately | Browser check |
| E02-REQ-04 | Export PNG/ZIP with `bgHex: "#0D0B18"` | `html2canvas` receives `backgroundColor: "#0D0B18"` and zero editor chrome | Unit test on `exportCarousel.ts` + visual check |
| E02-REQ-09 | Reload browser after attaching kit to draft | Same kit list and draft `brandKitId` restore on `/` and `/auto` | Live browser reload check |

Verify: Create a custom Brand Kit with a non-default `bgHex` and accent, attach it to a draft on `/`, switch to `/auto` and reload, confirm it stays selected, and export a PNG verifying the background color matches the preview.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-reusable-brand-kits/epic-reusable-brand-kits.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`, section Components
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E02` surface)
- code — `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`
- code — `carousel-maker-ui/src/utils/exportCarousel.ts`
