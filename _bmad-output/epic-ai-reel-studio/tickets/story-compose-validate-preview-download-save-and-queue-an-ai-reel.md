---
id: 6
type: story
title: "Compose, validate, preview, download, save, and queue an AI Reel"
parent: "epic-ai-reel-studio"
covers: ["AR-REQ-22", "AR-REQ-23"]
okrs: []
invariants: ["INV-3", "INV-6"]
context:
  - "docs/reels-video-setup.md"
  - "video-renderer/AGENTS.md"
  - "carousel-maker-ui/AGENTS.md"
  - "_bmad-output/epic-ai-reel-studio/ux-ai-reel-studio.md"
  - "_bmad-output/epic-ai-reel-studio/arch-ai-reel-studio.md"
after: [5]
refined: true
hitl: false
risk: high
---

# Compose, validate, preview, download, save, and queue an AI Reel

## Description

Integrate approved local stages with existing Reel composition/probe/storage/queue contracts and expose preview/download/save plus account-bound queue handoff.

## Requirements

- **AR-REQ-22 — Normalization:** WHEN composition completes, the system shall validate an existing-contract 9:16 MP4 within probe and 50 MB constraints.
- **AR-REQ-23 — Export actions:** WHEN export validation completes, the system shall provide preview, MP4 download, project save, and account-bound queue handoff.
- **INV-6 — Normalization:** IF an output does not satisfy existing Reel constraints, THEN the service shall reject or correct it before export.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
|---|---|---|---|
| Topic composition | Approved Topic project | Valid normalized MP4/preview/download | Integration/live smoke |
| Script composition | Approved Script project | Valid normalized MP4/preview/download | Integration/live smoke |
| Invalid MP4 | Failed probe/constraint | Export blocked/actionable failure | Negative test |
| Queue handoff | Valid account | Existing queue receives Reel | Integration test |

Verify: complete silent and supported narrated Topic/Script local flows and ffprobe/download output.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-ai-reel-studio/epic-ai-reel-studio.md, section Requirements`
- Reel setup — `docs/reels-video-setup.md`
- renderer guidance — `video-renderer/AGENTS.md`
- ux — `_bmad-output/epic-ai-reel-studio/ux-ai-reel-studio.md`
- architecture — `_bmad-output/epic-ai-reel-studio/arch-ai-reel-studio.md`

## Notes

- Existing `/auto`, `/queue`, carousel repurpose, static formats, and publishing flows remain regression gates.
