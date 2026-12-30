---
type: archived-decision
id: "E04-OQ-1"
title: "Bundled royalty-free audio tracks"
status: archived
archived: "2026-12-30"
---

# Archived: Bundled royalty-free audio tracks (`E04-OQ-1`)

## Summary

Deferred and archived by user request on `2026-12-30`. We are not bundling `3–5` royalty-free audio tracks into `video-renderer/assets/audio/` as part of active hardening or backlog work.

## What remains active

- `video-renderer` continues to run with **silent 48 kHz stereo AAC fallback (`anullsrc`)** when no track is selected or `video-renderer/assets/audio/` is empty (`INV-3`).
- Optional local audio track loading (`GET /audio-tracks` + `tracks.json` + fade-in/fade-out mixing) remains documented in [video-renderer/assets/audio/README.md](../../../video-renderer/assets/audio/README.md) and [docs/reels-video-setup.md](../../../docs/reels-video-setup.md) if tracks are ever added manually later.

## Former references

- [_bmad-output/epic-visual-audio-quality/epic-visual-audio-quality.md](../../epic-visual-audio-quality/epic-visual-audio-quality.md) — removed from active scope, OKR-2, Done when, and open questions.
- [_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline.md](../../initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline.md) — closed v2 epic (`E04`); updated with archive note.
- [_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md](../../initiative-carousel-studio-v2/initiative-carousel-studio-v2.md) — closed v2 initiative; updated with archive note.
