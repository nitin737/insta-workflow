---
id: 4
type: story
title: "Implement local media adapters for assets, narration, subtitles, and music"
parent: "epic-ai-reel-studio"
covers: ["AR-REQ-10", "AR-REQ-11", "AR-REQ-12"]
okrs: []
invariants: ["INV-2", "INV-5"]
context: ["docs/reels-video-setup.md", "video-renderer/AGENTS.md"]
after: [2]
refined: true
hitl: false
risk: high
---

# Implement local media adapters for assets, narration, subtitles, and music

## Description

Implement cataloged local assets and media. MVP supports silent/bundled narration, bundled/local subtitle presets, and silent/bundled licensed/local music; TTS is unsupported until an authoritative implementation exists.

## Requirements

- **AR-REQ-10 — Asset fallback:** WHEN an asset fixture is unavailable, the system shall follow supported image, deterministic background, then HTML scene precedence.
- **AR-REQ-11 — Narration:** WHERE narration is enabled, the system shall support silent and bundled prerecorded narration and shall expose local TTS only when an authoritative deterministic implementation is configured.
- **AR-REQ-12 — Subtitles/music:** WHERE supported, the system shall apply bundled/local subtitle presets and silent/bundled licensed/local music tracks.
- **INV-5 — Secret isolation:** IF media/provider metadata is persisted, THEN the system shall not persist credentials or raw provider secrets.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
|---|---|---|---|
| Asset fallback | Missing image, valid lower fallback | Selected source and fallback reason | Adapter test |
| Exhausted fallback | No valid source | Structured stage failure | Adapter test |
| Narration | Silent/bundled/unsupported TTS | Silent/bundled succeeds; TTS unavailable unless configured | Adapter test |
| Subtitle/music | Supported preset/license metadata | Applied preset/track | Adapter test |

Verify: run local media adapter tests and renderer payload checks with silent and bundled narration.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-ai-reel-studio/epic-ai-reel-studio.md, section Requirements`
- Reel setup — `docs/reels-video-setup.md`
- renderer — `video-renderer/AGENTS.md`

## Notes

- Music provenance and TTS implementation remain open contract decisions.
