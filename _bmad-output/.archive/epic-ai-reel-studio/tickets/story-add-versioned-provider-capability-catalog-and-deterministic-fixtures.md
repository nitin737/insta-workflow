---
id: 2
type: story
title: "Add versioned provider capability catalog and deterministic fixtures"
parent: "epic-ai-reel-studio"
covers: ["AR-REQ-07", "AR-REQ-08", "AR-REQ-09", "AR-REQ-10"]
okrs: []
invariants: ["INV-2"]
context: ["insta-api/AGENTS.md", "docs/reels-video-setup.md"]
after: []
refined: true
hitl: false
risk: high
---

# Add versioned provider capability catalog and deterministic fixtures

## Description

Define the versioned local provider capability catalog, deterministic Topic/Script fixtures, stable IDs, and capability/fallback validation used by Studio and API.

## Requirements

- **AR-REQ-07 — Catalog:** WHEN generation configuration is rendered/submitted, the system shall source allowed values from a versioned capability catalog.
- **AR-REQ-08 — Unsupported values:** WHEN a provider/capability does not support a selected value, the system shall disable or clearly mark it and reject unsupported API input.
- **AR-REQ-09 — Fixtures:** WHEN the local storyboard adapter is used, the system shall resolve bundled versioned Topic/Script fixtures deterministically.
- **AR-REQ-10 — Asset fallback:** WHEN an asset fixture is unavailable, the system shall follow catalog-supported bundled image, deterministic background, then HTML scene precedence.
- **INV-2 — Fidelity:** IF unsupported values are requested, THEN the system shall not silently substitute supported values.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
|---|---|---|---|
| Valid catalog request | Supported mode/configuration | Deterministic storyboard and catalog versions | Contract test |
| Unsupported request | Unsupported capability value | Disabled UI; structured API rejection | Contract test |
| Missing fixture | Unknown/invalid fixture ID | `FIXTURE_NOT_FOUND` or catalog mismatch | Contract test |
| Asset fallback | Missing image; supported background/HTML | Precedence result with reason/source | Contract test |

Verify: run fixture/provider contract tests twice and confirm identical storyboard fixture outputs.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-ai-reel-studio/epic-ai-reel-studio.md, section Requirements`
- renderer constraints — `docs/reels-video-setup.md`

## Notes

- TTS shall remain unsupported until an authoritative deterministic local implementation is named.
