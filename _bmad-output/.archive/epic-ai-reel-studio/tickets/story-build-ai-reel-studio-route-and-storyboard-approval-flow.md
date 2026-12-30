---
id: 3
type: story
title: "Build AI Reel Studio route and storyboard approval flow"
parent: "epic-ai-reel-studio"
covers: ["AR-REQ-01", "AR-REQ-02", "AR-REQ-03", "AR-REQ-04", "AR-REQ-05", "AR-REQ-06"]
okrs: []
invariants: ["INV-1", "INV-2", "INV-3"]
context:
  - "carousel-maker-ui/AGENTS.md"
  - "carousel-maker-ui/DESIGN.md"
  - "carousel-maker-ui/src/AppRouter.tsx"
  - "_bmad-output/epic-ai-reel-studio/ux-ai-reel-studio.md"
  - "_bmad-output/epic-ai-reel-studio/arch-ai-reel-studio.md"
after: [1, 2]
refined: true
hitl: false
risk: high
---

# Build AI Reel Studio route and storyboard approval flow

## Description

Add the distinct AI Reel Studio route and capability-aware Topic/Script/storyboard experience. Creators edit and explicitly approve an Educational storyboard before expensive work.

## Requirements

- **AR-REQ-01 — Route:** WHEN the creator opens AI Reel Studio, the system shall show Topic/Script modes and shall preserve existing routes.
- **AR-REQ-02 — Storyboard:** WHEN valid input is submitted, the system shall create an Educational storyboard containing hook, scenes, duration, and script summary.
- **AR-REQ-03 — Editing:** WHEN a storyboard is shown, the system shall allow supported scene/order/duration/narration/visual edits and regeneration.
- **AR-REQ-04 — Approval:** WHEN an editable storyboard is ready, the system shall require explicit approval before expensive work.
- **AR-REQ-05 — Reapproval:** WHEN storyboard content/duration/scene count changes after approval, the system shall revoke approval and require reapproval.
- **AR-REQ-06 — Downstream changes:** WHEN downstream-only settings change, the system shall preserve storyboard approval and regenerate affected stages.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
|---|---|---|---|
| Topic/Script | Both creation modes | Correct brief/storyboard flow | UI/API test |
| Unsupported option | Catalog unsupported value | Disabled/rejected option | UI/API test |
| Approval gate | Unapproved storyboard | Expensive stage blocked | API test |
| Reapproval | Storyboard-affecting edit | Approval revoked | UI/API test |
| Route isolation | Navigate existing routes | Existing flows unchanged | Regression/UI test |

Verify: run UI tests/typecheck/lint/build and API tests; complete both modes from create through approval.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-ai-reel-studio/epic-ai-reel-studio.md, section Requirements`
- design — `carousel-maker-ui/DESIGN.md`
- route — `carousel-maker-ui/src/AppRouter.tsx`
- ux — `_bmad-output/epic-ai-reel-studio/ux-ai-reel-studio.md`
- architecture — `_bmad-output/epic-ai-reel-studio/arch-ai-reel-studio.md`

## Notes
