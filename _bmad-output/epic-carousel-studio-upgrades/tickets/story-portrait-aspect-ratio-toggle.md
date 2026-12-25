---
id: 2
type: story
title: "Toggle 4:5 portrait mode (1080×1350) for preview and export"
parent: "epic-carousel-studio-upgrades"
covers: ["REQ-05", "REQ-06", "REQ-07"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/utils/exportCarousel.ts
  - carousel-maker-ui/src/index.css
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
after: [1]
refined: true
hitl: false
risk: medium
---

# Toggle 4:5 portrait mode (1080×1350) for preview and export

## Description

Add a `1:1` (`1080×1080`) / `4:5` (`1080×1350`) aspect-ratio toggle shared across Classic Studio and Auto-Generate. Switching ratios updates the preview scale frame, `.slide-inner` height, live overflow detection, and exported PNG/`.zip`/`PDF` dimensions cleanly without breaking existing presets.

## Requirements

- **REQ-05 — Aspect-ratio toggle:** WHEN a user switches the aspect ratio between `1:1` (`1080×1080`) and `4:5` (`1080×1350`), `SlideWrapper` shall update preview frame scaling, `.slide-inner` dimensions, and live overflow measurement to match the selected ratio and persist the selection in `localStorage`.
- **REQ-06 — Aspect-ratio export fidelity:** WHEN exporting a single PNG, `.zip`, or `PDF` while `4:5` is active, `exportCarousel.ts` shall capture each `#slide-N` at `1080×1350` pixels (and `1080×1080` while `1:1` is active) with zero cropping or scaling distortion.
- **REQ-07 — Aspect-ratio overflow re-check:** IF a user switches from `4:5` back to `1:1` and content exceeds `1080px` height, THEN `SlideWrapper` shall immediately re-measure and display the external `"Overflow — trim text"` badge without altering `#slide-N`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Export isolation), `INV-2` (Route parity), `INV-3` (Preserved contracts), `INV-4` (Clean baseline presets).
- Must not change: Existing `1:1` default for first-time users, existing `localStorage` keys, or `#slide-N` IDs. (New aspect-ratio key uses the existing `carousel-maker-ui:*` / `carousel-maker-ui:auto:*` naming convention.)

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-05 | Toggle `1:1` → `4:5` and reload | Preview frames become `4:5` (`1080×1350` logical) and selection persists | Live browser check |
| REQ-06 | Export single PNG, `.zip`, and `PDF` in `4:5` mode | Captured dimensions are exactly `1080×1350` with no clipping | Live `html2canvas` export dimension check |
| REQ-07 | Slide 3 with code fitting `1350px` but exceeding `1080px`, switch `4:5` → `1:1` | Overflow badge hidden in `4:5`, immediately visible in `1:1` | Live browser check |
| INV-4 | Render `cobra`, `Carbonyl`, and `chromem-go` in `1:1` and `4:5` | Zero overflow badges across Slides 1–5 in both modes | Live headless Chrome check |

Verify: On `vite preview`, switch to `4:5`, confirm all 3 presets show zero overflow badges, export Slide 1 PNG and confirm `naturalWidth === 1080` and `naturalHeight === 1350`, then switch back to `1:1` and confirm `1080×1080`.

## References

- parent — `_bmad-output/epic-carousel-studio-upgrades/epic-carousel-studio-upgrades.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- code — `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`, `carousel-maker-ui/src/utils/exportCarousel.ts`
