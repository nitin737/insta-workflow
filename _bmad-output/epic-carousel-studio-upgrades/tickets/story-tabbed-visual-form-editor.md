---
id: 3
type: story
title: "Edit slides via tabbed visual form editor with raw JSON toggle"
parent: "epic-carousel-studio-upgrades"
covers: ["REQ-08", "REQ-09", "REQ-10", "REQ-12"]
okrs: ["OKR-3"]
invariants: ["INV-2", "INV-3", "INV-4"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/types/carousel.ts
  - carousel-maker-ui/src/components/EditorPanel.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/App.tsx
after: [2]
refined: true
hitl: false
risk: medium
---

# Edit slides via tabbed visual form editor with raw JSON toggle

## Description

Add a shared tabbed visual form editor (`Slide 1`..`Slide 5`) with a `Form` / `Raw JSON` mode toggle inside both Classic Studio and Auto-Generate so users can edit headlines, code snippets, tags, avatars, stats, resources, and CTAs directly without editing raw JSON.

## Requirements

- **REQ-08 — Tabbed slide form editor:** WHEN a user selects `Form` mode in the shared editor, the UI shall render tabs for Slides 1–5 exposing structured inputs for all `CarouselData` fields (including `contributorAvatars` and dynamic list rows for `tags`, `features`, `points`, `resources`, and `ctas`), syncing changes live to preview and JSON state.
- **REQ-09 — Two-way Form/JSON sync:** WHEN a user toggles between `Form` mode and `Raw JSON` mode, the UI shall preserve all edits two-way with zero dropped fields and keep `jsonrepair` recovery intact for raw JSON.
- **REQ-10 — Invalid JSON guard:** IF the raw JSON textarea contains invalid JSON when the user tries to switch to `Form` mode, THEN the UI shall keep `Raw JSON` active and display the parse error with the existing `Auto-Repair JSON` action instead of overwriting the draft.
- **REQ-12 (OKR-3) — Default editor mode:** On first load with no saved editor-mode preference, the shared editor shall open in `Form` mode.

## Invariants & Boundaries

- Binding invariants: `INV-2` (Route parity), `INV-3` (Preserved contracts), `INV-4` (Clean baseline presets).
- Must not change: Existing `CarouselData` wire schema, preset definitions, `jsonrepair` behavior, or `localStorage` draft keys.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-08 | Edit text/list fields across Slide 1–5 tabs (add/remove tag, edit `contributorAvatars`, edit code block) | Slide preview updates live and serialized JSON matches edited values | Unit tests for immutable update helpers + live browser check |
| REQ-09 | Unknown extra field present in JSON; toggle `Raw JSON → Form → Raw JSON` | Extra field and all Slide 1–5 edits remain preserved | Unit test + live browser round-trip check |
| REQ-10 | Paste malformed JSON and click `Form` tab | Stays in `Raw JSON`, shows error banner and `Auto-Repair JSON` button; draft unchanged | Live browser negative check |
| REQ-12 | Load Classic Studio or Auto-Generate with empty `localStorage` | Shared editor opens on `Form` mode (Slide 1 tab active) | Live browser check |

Verify: On `vite preview` in both Classic Studio and Auto-Generate, edit Slide 1 `bigTitle` and Slide 5 `quickstart` via `Form` tabs, verify live preview update, toggle to `Raw JSON` and confirm identical values, break JSON and confirm switching back to `Form` is blocked until repaired.

## References

- parent — `_bmad-output/epic-carousel-studio-upgrades/epic-carousel-studio-upgrades.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- code — `carousel-maker-ui/src/types/carousel.ts`, `carousel-maker-ui/src/components/EditorPanel.tsx`, `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`

## Notes

- Decision: 2026-12-25 — Shared editor defaults to `Form` mode on first load when no saved preference exists (`REQ-12`).
