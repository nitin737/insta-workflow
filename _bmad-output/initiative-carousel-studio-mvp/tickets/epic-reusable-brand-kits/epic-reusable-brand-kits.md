---
type: epic
title: "Reusable brand kits"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-5"]
okrs: ["OKR-5"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/utils/exportCarousel.ts
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
companions:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
after:
  - epic-saved-drafts-library
refined: true
risk: medium
---

# Reusable brand kits

## Description

Creators manage named browser-local brand profiles (handle, avatar/initials/logo data URL, accent + secondary palette, background style, typography pairing, and default CTA footer) stored in IndexedDB behind an async `BrandKitRepository` and apply them consistently across previews and exported PNG/ZIP/PDF outputs on Classic Studio (`/`) and Auto-Generate (`/auto`). Exposes the `BrandKitTokens` contract consumed by `E03`'s polymorphic `SlideBlock` layouts.

## Outcome

Creators can create, switch, duplicate, delete, and persist reusable brand kits locally and export pixel-consistent branded slides without manually re-entering styling fields or breaking `DESIGN.md` tokens.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-5 | Reusable brand kit profiles applied across slides & exports | Single handle string + 5 header theme options | Create/edit/select/delete named brand kits with handle, accent, font, background | Apply brand kit across preview and exported PNG/ZIP/PDF on `/` and `/auto` | Default brand kit attached per saved draft with zero `DESIGN.md` token breakage | Unit tests (`node --test`) + visual export check | S1, S2 |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Requirements

- **E02-REQ-01 — Persist brand kits locally:** WHEN a creator creates or edits a named Brand Kit, the `BrandKitRepository` IndexedDB store (with in-memory adapter for tests) shall persist `id`, trimmed `name`, `handle`, `initials` or optional logo data URL, `accent`, `secondaryAccent`, `bgHex`, `surfaceHex`, `bgStyle` (`solid` | `grid` | `radial`), `fontPair`, `ctaFooter`, `isDefault`, `createdAt`, and `updatedAt`.
- **E02-REQ-02 — Default fallback & draft attachment:** WHEN a draft has no `brandKitId` or no custom kits exist yet, Studio shall fall back to the built-in `Go-AI Tech Neon` profile; WHEN a creator selects or applies a kit on `/` or `/auto`, the active draft's `brandKitId` shall bind to that kit's `id`.
- **E02-REQ-03 — Live preview & token contract (`E03`):** The Brand Kit module shall export a typed `BrandKitTokens` contract (`bgHex`, `surfaceHex`, `accent`, `secondaryAccent`, `bgStyle`, `fontPair`, `handle`, `ctaFooter`) that updates slide previews on `/` and `/auto` immediately without mutating `DESIGN.md` shell tokens.
- **E02-REQ-04 — Export background & styling fidelity:** WHEN exporting PNG, `.zip`, `PDF`, or direct Studio upload slides, `captureSlideElementCanvas` in `exportCarousel.ts` shall accept and render the active Brand Kit's `bgHex` instead of hardcoding `#0B0F19` so exports match previews with zero editor chrome (`INV-2`).
- **E02-REQ-05 — Duplicate brand kit:** WHEN a creator duplicates an existing Brand Kit, `BrandKitRepository` shall persist a new record with a unique `id`, `<name> (Copy)` label, `isDefault: false`, and identical visual tokens without modifying the source kit.
- **E02-REQ-06 — Guarded inline delete:** WHEN a creator clicks Delete on a Brand Kit, the UI shall show an inline confirmation control (never `window.confirm`), remove only that kit on confirm, re-point the active kit if deleted, and prevent deleting the final remaining kit.
- **E02-REQ-07 — Live AA contrast indicator:** WHILE editing a Brand Kit's `accent` or `bgHex`, the editor shall compute and display the WCAG luminance contrast ratio with an `AA ✓` badge when `>= 4.5:1` and a warning badge when `< 4.5:1`.
- **E02-REQ-08 — Edge states & non-destructive errors:** The Brand Kit view shall render explicit empty, loading-shimmer, and inline error states; IF IndexedDB write/quota fails, an uploaded avatar exceeds the client size cap, or `insta-api` is unreachable, THEN existing saved Brand Kits and drafts shall remain intact (`INV-5`).
- **E02-REQ-09 (OKR-5) — Reload persistence across routes:** WHEN a creator creates, edits, switches, duplicates, or deletes a Brand Kit and reloads the page or switches between `/` and `/auto`, the exact persisted kit list and active draft attachment shall restore cleanly.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | IndexedDB `BrandKitRepository`, `BrandKitTokens` contract, create/edit/switch UI on `/` & `/auto`, draft `brandKitId` binding & export `bgHex` fidelity | E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-04, E02-REQ-09 | INV-1, INV-2, INV-4, INV-5 | OKR-5 |
| **S2** | Brand Kit lifecycle management: duplicate, inline-confirm delete, live AA contrast readout & empty/loading/error recovery | E02-REQ-05, E02-REQ-06, E02-REQ-07, E02-REQ-08, E02-REQ-09 | INV-1, INV-2, INV-5 | OKR-5 |

## Done when

- Creators can create, edit, select, duplicate, delete, and attach named brand kits to saved drafts in IndexedDB with zero loss across reloads (`OKR-5`, `INV-1`, `INV-5`).
- Active brand kit styling (including `bgHex`, handle, font pair, background style, and CTA footer) renders identically in preview and exported PNG/ZIP/PDF outputs with no editor chrome (`INV-2`).
- `BrandKitTokens` contract is exported and consumed by `E03`.
- `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: PostgreSQL or server-side brand-kit sync endpoints (browser-local only per 2026-12-25 decision).
- Non-goal: Multi-account Instagram switching.
- Touch point: `epic-saved-drafts-library` (`1.1`) IndexedDB workspace schema — consumed to store the attached `brandKitId` per draft.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E02` surface)
- code — `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`
- code — `carousel-maker-ui/src/utils/exportCarousel.ts`

## Notes

- Decision: 2026-12-25 — Browser-local persistence only; use **IndexedDB** behind an async `BrandKitRepository` interface (matching `E01`'s IndexedDB decision to avoid 5 MB `localStorage` quota limits on avatar/backdrop data URLs) with an in-memory adapter for `node --test`.
- Decision: 2026-12-25 — Interactive HTML mockup approved (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html`, `E02` surface) and studio-shell tokens added to `carousel-maker-ui/DESIGN.md` (`0.2.0-alpha`).
- Decision: 2026-12-25 — Refined without separate `prd-epic` / `arch-epic` (settled by approved prototype, `DESIGN.md`, and `E01`'s IndexedDB schema); approved `S1 → S2` split.
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`.
