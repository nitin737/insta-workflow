---
type: epic
title: "Saved drafts and carousel library"
parent: "initiative-carousel-studio-mvp"
covers: ["CAP-1"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
companions:
  - carousel-maker-ui/DESIGN.md
after: []
refined: false
risk: low
---

# Saved drafts and carousel library

## Description

Creators save, name, search, duplicate, reopen, and delete multiple carousel drafts across Classic Studio (`/`) and Auto-Generate (`/auto`) using browser-local storage without overwriting active work. Exposes the shared workspace persistence schema (brand-kit slot, variable-length deck support, and draft import contract) consumed by `E02`, `E03`, and `E04`.

## Outcome

Creators can keep, search, duplicate, and reopen multiple named drafts locally across reloads and preset switches with zero lost work.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Persisted carousel drafts usable without overwriting active work | `1` draft per route in `localStorage` | Save/reopen/delete multiple named drafts locally | Search, duplicate, and metadata (topic, pillar, tone, ratio) across `/` and `/auto` | Zero data loss across reloads and preset switches (verified by unit + browser tests) | Automated tests + live browser reload check | TBD at slicing |

## Invariants

- **INV-1 — Existing Studio & API compatibility:** `carousel-maker-ui` shall keep existing routes (`/`, `/auto`, `/queue`), legacy 5-slide JSON (`slide1`–`slide5`), `1:1`/`4:5` export behavior, and `insta-api` endpoint contracts backwards-compatible.
- **INV-2 — Export fidelity:** Exported PNG, `.zip`, `PDF`, and direct Studio upload outputs shall never include preview-only editor chrome, drag handles, or overflow badges.
- **INV-4 — Credential and tenant boundary:** `carousel-maker-ui` shall not store Meta/Cloudinary/Gemini secrets or invent auth flows while `auth-service` JWT wiring in `insta-api` remains pending.
- **INV-5 — Graceful backend degradation:** IF `insta-api` is unreachable or returns non-2xx/SSE errors, THEN `carousel-maker-ui` shall surface actionable inline errors without overwriting or discarding locally saved drafts or brand kits.

## Done when

- Creators can save, name, search, duplicate, reopen, and delete multiple drafts locally across `/` and `/auto` with zero loss across reloads (`OKR-1`, `INV-1`, `INV-5`).
- Shared workspace persistence schema supports attaching a brand kit (`E02`), storing variable-length slide decks (`E03`), and importing job `carouselJson` (`E04`).
- `node --test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass in `carousel-maker-ui`.

## Boundaries

- Non-goal: PostgreSQL or server-side draft sync endpoints in `insta-api` (browser-local only per 2026-12-25 decision).
- Non-goal: Cloud collaboration or multi-tenant workspace login.
- Touch point: `carousel-maker-ui/src/App.tsx` and `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` — draft save/load controls added on both routes.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md`, section Capabilities
- companion — `carousel-maker-ui/DESIGN.md`

## Notes

- Decision: 2026-12-25 — Browser-local persistence only (`localStorage` or `IndexedDB`); no PostgreSQL sync endpoints in `insta-api`.
- Decision: 2026-12-25 — Approved thin as part of `initiative-carousel-studio-mvp`; refine and slice into stories before build.
