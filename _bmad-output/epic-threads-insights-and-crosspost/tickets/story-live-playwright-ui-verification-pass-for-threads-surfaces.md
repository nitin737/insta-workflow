---
id: 3
type: story
title: "Live Playwright UI verification pass for Threads surfaces"
parent: epic-threads-insights-and-crosspost
covers: ["REQ-07"]
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/components/ThreadsAccountsSection.tsx
  - carousel-maker-ui/src/pages/InsightsPage.tsx
  - carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx
after: [1, 2]
refined: true
hitl: false
risk: low
---

# Live Playwright UI verification pass for Threads surfaces

## Description

Executes a single live Playwright pass across all Threads UI surfaces introduced in `epic-threads-publishing` and this epic, checking desktop (`1440×900`) and mobile (`390×844`) viewports, console cleanliness, horizontal overflow, focus traps, and color contrast.

## Requirements

- **REQ-07 — Live Playwright UI verification pass (OKR-3):** A Playwright pass against `carousel-maker-ui` shall verify Threads Accounts + quota badge, Brand Kit Threads link, `QueueJobDrawer` cross-post & `STORY` disabled state, `/auto-queue?platform=threads` composer, Instagram schedule cross-post toggle, and `/insights` platform switcher at `1440×900` and `390×844`, recording results and fixing any UI defects found.

## Invariants & Boundaries

- Binding invariants: `INV-1`, `INV-5`
- Must not change: Production backend contracts or commit real credentials/tokens.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-07 | Desktop `1440×900` & mobile `390×844` across Threads surfaces | Zero uncaught console errors, no horizontal overflow, AA contrast & focus traps verified | Live Playwright pass |

Verify: Playwright checks pass and findings are documented in the Story 3 result receipt.

## References

- parent — _bmad-output/epic-threads-insights-and-crosspost/epic-threads-insights-and-crosspost.md
- design — carousel-maker-ui/DESIGN.md
