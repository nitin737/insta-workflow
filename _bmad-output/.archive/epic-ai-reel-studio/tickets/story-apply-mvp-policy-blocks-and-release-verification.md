---
id: 7
type: story
title: "Apply MVP policy blocks and release verification"
parent: "epic-ai-reel-studio"
covers: ["AR-REQ-20", "AR-REQ-21"]
okrs: []
invariants: ["INV-1", "INV-4"]
context: ["docs/reels-video-setup.md", "insta-api/AGENTS.md", "carousel-maker-ui/AGENTS.md", "docs/specs/automation_spec.md"]
after: [6]
refined: true
hitl: false
risk: high
---

# Apply MVP policy blocks and release verification

## Description

Run pre-asset and pre-export policy checks and release verification for supported moderation, music licensing, consent/rights, account, and Brand Kit cases.

## Requirements

- **AR-REQ-20 — Policy precheck:** WHEN expensive asset work or export is requested, the system shall run required moderation, licensing, consent, account, and Brand Kit checks.
- **AR-REQ-21 — Policy block:** WHEN a required policy check fails or is inconclusive, the system shall block affected work with actionable remediation.
- **INV-1 — Approval gate:** IF required policy checks block work, THEN the service shall not silently proceed around them.
- **INV-4 — Account isolation:** IF account/Brand Kit policy context is incompatible, THEN the service shall deny affected work.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
|---|---|---|---|
| Policy pass | Supported passing fixtures | Work proceeds | Contract/integration test |
| Policy fail | Determined rejection | Blocked with remediation | Contract/integration test |
| Policy inconclusive | Required check unresolved | `POLICY_REVIEW_REQUIRED`; export blocked | Contract test |
| Music | Missing/invalid license metadata | Track unavailable/block | Contract test |
| Release | Existing flows | No regressions | Full targeted suites |

Verify: run policy matrix and release suites; run existing `/auto`, `/queue`, carousel repurpose, static, and Reel publishing regressions.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-ai-reel-studio/epic-ai-reel-studio.md, section Requirements`
- Reel setup — `docs/reels-video-setup.md`
- automation spec — `docs/specs/automation_spec.md`

## Notes

- Moderation implementation, consent artifact, music provenance, and TTS remain open until authoritative implementations are added.
