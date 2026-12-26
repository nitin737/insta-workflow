---
id: 2
type: story
title: "Manage brand kit lifecycle with duplicate, guarded delete, contrast check, and offline recovery"
parent: "epic-reusable-brand-kits"
covers: ["E02-REQ-05", "E02-REQ-06", "E02-REQ-07", "E02-REQ-08", "E02-REQ-09"]
okrs: ["OKR-5"]
invariants: ["INV-1", "INV-2", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
after: [1]
refined: true
hitl: false
risk: low
---

# Manage brand kit lifecycle with duplicate, guarded delete, contrast check, and offline recovery

## Description

Completes day-to-day Brand Kit management on top of `2.1`'s `BrandKitRepository` so creators can safely copy, clean up, contrast-check, and recover from browser storage or API issues without losing work.

- **Safe lifecycle:** Adds duplicate with `<name> (Copy)` suffix and inline-confirm deletion that refuses to delete the last remaining kit.
- **Contrast guardrail:** Shows live WCAG luminance contrast feedback between `accent` and `bgHex` inside the editor form.
- **Resilient states:** Renders explicit empty, loading-shimmer, and non-destructive inline error banners for quota/oversized-avatar/API-offline cases.

## Requirements

- **E02-REQ-05 — Duplicate brand kit:** WHEN a creator duplicates a Brand Kit, `BrandKitRepository` shall persist a new record with a unique `id`, `<name> (Copy)` label, `isDefault: false`, and copied tokens without altering the source kit.
- **E02-REQ-06 — Inline delete confirmation:** WHEN a creator clicks Delete on a Brand Kit, the UI shall display an inline confirmation control instead of `window.confirm`.
- **E02-REQ-06 — Guard final kit:** IF only 1 Brand Kit remains, THEN the UI shall disable deletion and keep that kit intact.
- **E02-REQ-06 — Re-point active kit:** WHEN the active Brand Kit is deleted while another kit exists, Studio shall activate a remaining kit without clearing the current canvas content.
- **E02-REQ-07 — Live AA contrast readout:** WHILE editing a Brand Kit's `accent` or `bgHex`, the editor shall display the computed WCAG contrast ratio with an `AA ✓` badge when `>= 4.5:1` and a warning badge when `< 4.5:1`.
- **E02-REQ-08 — Storage & upload error guard:** IF an IndexedDB write fails or an avatar image exceeds the client size cap, THEN the UI shall abort the write, preserve existing saved Brand Kits and drafts, and show an actionable inline error.
- **E02-REQ-08 — API offline degradation:** IF `insta-api` is unreachable while on `/` or `/auto`, THEN Brand Kit management shall remain usable and display a non-destructive inline banner.
- **E02-REQ-08 — Empty & loading states:** WHEN zero custom kits exist or IndexedDB is loading, the Brand Kit panel shall render the starter empty state or loading shimmer cards respectively.
- **E02-REQ-09 (OKR-5) — Reload persistence:** WHEN a creator duplicates or deletes a Brand Kit and reloads the page, the persisted list shall match the last confirmed mutation.

## Invariants & Boundaries

- Binding invariants: `INV-1` (existing routes & compatibility), `INV-2` (export fidelity, zero editor chrome), `INV-5` (graceful backend degradation)
- Must not change: `BrandKitTokens` shape exported by `2.1` or `DESIGN.md` shell tokens.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-05 | Duplicate `"Go-AI Tech Neon"` | New record `"Go-AI Tech Neon (Copy)"` created with `isDefault: false` and unique `id` | `node --test` |
| E02-REQ-06 | Delete last remaining kit | Delete action disabled/rejected; kit remains persisted | Unit test + browser check |
| E02-REQ-07 | Set `accent: "#1E293B"`, `bgHex: "#0B0F19"` vs `"#00ADD8"` | Low pair shows warning `< 4.5:1`; passing pair shows `AA ✓` | `node --test` + browser check |
| E02-REQ-08 | Trigger simulated quota error / oversized avatar | Write aborted; prior kits preserved; inline error banner rendered | Unit test + browser check |
| E02-REQ-09 | Reload after duplicate & delete | Exact surviving kits restore from IndexedDB | Live browser reload check |

Verify: Duplicate a kit, check both passing and failing contrast badges, confirm inline delete blocks removing the last kit, trigger an oversized-image warning, and reload to verify saved kits stayed intact.

## References

- parent — `_bmad-output/initiative-carousel-studio-mvp/tickets/epic-reusable-brand-kits/epic-reusable-brand-kits.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`, section Do's and Don'ts
- design — `_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` (`E02` surface)
