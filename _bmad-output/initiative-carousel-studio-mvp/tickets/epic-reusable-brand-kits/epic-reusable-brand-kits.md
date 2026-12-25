---
type: epic
title: "Reusable brand kits"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-5"]
okrs: ["OKR-5"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
companions:
  - carousel-maker-ui/DESIGN.md
after:
  - epic-saved-drafts-library
refined: false
risk: medium
---

# Reusable brand kits

## Description

Creators manage named brand profiles (handle, avatar/logo, accent palette, typography, background style/image, and default CTA footer) stored browser-locally and apply them across previews and exports on Classic Studio (`/`) and Auto-Generate (`/auto`). Exposes brand-kit styling tokens consumed by `E03`'s polymorphic slide layouts.

## Outcome

Creators can create, switch, and persist reusable brand kits locally and export pixel-consistent branded slides without manually re-entering styling fields.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-5 | Reusable brand kit profiles applied across slides & exports | Single handle string + 5 header theme options | Create/edit/select/delete named brand kits with handle, accent, font, background | Apply brand kit across preview and exported PNG/ZIP/PDF on `/` and `/auto` | Default brand kit attached per saved draft with zero `DESIGN.md` token breakage | Unit tests + visual export check | TBD at slicing |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Done when

- Creators can create, edit, select, delete, and attach named brand kits to saved drafts with zero loss across reloads (`OKR-5`, `INV-1`, `INV-5`).
- Active brand kit styling renders identically in preview and exported PNG/ZIP/PDF outputs with no editor chrome (`INV-2`).
- Styling token contract is exposed for `E03`'s polymorphic `SlideBlock` layouts.
- `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: PostgreSQL or server-side brand-kit sync endpoints (browser-local only per 2026-12-25 decision).
- Non-goal: Multi-account Instagram switching.
- Touch point: `epic-saved-drafts-library` workspace persistence schema — consumed to store the attached brand-kit ID per draft.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`

## Notes

- Decision: 2026-12-25 — Browser-local persistence only (`localStorage` or `IndexedDB`).
- Decision: 2026-12-25 — Run Sally (`bmad-agent-ux-designer`) for mockups before refining/slicing this epic.
- Decision: 2026-12-25 — Interactive HTML mockup approved (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html`, `E02` surface) and studio-shell tokens added to `carousel-maker-ui/DESIGN.md` (`0.2.0-alpha`); ready for Sofia (`bmad-agent-po`) to refine & slice.
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`.
