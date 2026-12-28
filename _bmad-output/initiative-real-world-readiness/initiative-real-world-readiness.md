---
type: initiative
title: "Real-World Readiness & Polish"
okrs: ["OKR-1", "OKR-2", "OKR-3"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-dynamic-ai-deck-formats/epic-dynamic-ai-deck-formats-retrospective.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/epic-multi-account-publishing-retrospective.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/epic-single-image-story-formats-retrospective.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline-retrospective.md
companions:
  - docs/specs/automation_spec.md
  - carousel-maker-ui/DESIGN.md
risk: medium
---

# Real-World Readiness & Polish

## Description

Close the gap between passing unit tests and using Carousel Studio as a real daily-driver content studio. Builds directly on completed `initiative-carousel-studio-v2` (`11/11` stories done) across three pillars: a one-command local Docker Compose stack with known bug/lint fixes and repeatable browser smoke checks (`E01`), real-world visual/audio output quality including format-aware Vision QA and bundled royalty-free Reel music (`E02`), and format-aware alerting, safe publish-recovery, and live Meta verification (`E03`).

## Outcome

A solo operator brings up the full local stack with one command, generates genuinely publishable carousels, single images, `9:16` Stories, and Reels with music, and trusts unattended scheduling, failure/expiry alerts, and live Meta publishing in daily use.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Local daily-driver reliability & baseline | `renderer` commented out in Compose; `2` `Instant.parse` bugs; `1` `oxlint` warning; interactive browser checks unverified | `docker compose up` starts healthy `renderer`, `video-renderer`, `insta-api`, `carousel-maker-ui`, and `postgres`; offset ISO-8601 sync bugs fixed; `0` `oxlint` warnings | Repeatable browser smoke check passes on `/#/auto` export, `9:16` JPEG export, `/queue` `<video>` scrubbing + `503` silent-Reel notice, storage boundary, and mobile `<= 640px` | Fresh clone starts and passes full automated + browser smoke suite with zero manual container tweaks | Compose health checks, service tests, `oxlint --deny-warnings`, and browser smoke report at `E01` close | `E01` (`epic-local-stack-bug-fixes-baseline`) |
| OKR-2 | Publishable visual & audio output quality | `VisionQaService` hardcoded to `1080×1080` PNG (`VISION_QA_ENABLED=false`); `video-renderer/assets/audio/` empty (silent Reels only); live non-repo/fresh-Reel quality unverified | `VisionQaService` supports `1:1`, `4:5`, `9:16` safe-zone & JPEG inputs; `3–5` license-clean royalty-free tracks bundled with attribution (`E04-OQ-1`) | All `4` non-repo deck formats pass live Gemini schema + Vision QA/DOM overflow check (`>= 80%` with `QA >= 80`); `>= 1` fresh-prompt live Reel rendered end-to-end with music | Tuned prompt spacing/copy yields crisp, chrome-free, music-backed output with zero manual edits on daily briefs | Live batch prompt report, `ffprobe` audio-track check, and visual inspection of rendered frames/Reels at `E02` close | `E02` (`epic-visual-audio-quality`) |
| OKR-3 | Unattended publishing, alerting & recovery confidence | `NotificationService` sends carousel-only ready alerts (no failures/expiry); `JobRecoveryService` resets `PUBLISHING` blindly; live Meta v25.0 checks across `4` formats / `2` accounts unverified | Format-aware ready alerts plus `FAILED`/`PUBLISH_FAILED` and `EXPIRING_SOON`/`EXPIRED` webhook alerts; `JobRecoveryService` preserves `instagramContainerId` context on interrupted publishes | Live dry-run + opt-in live Meta v25.0 check verified across all `4` formats and `2` Brand-Kit-linked accounts with `0` cross-account misroutes and `0` blind double-posts | `<= 10%` terminal `PUBLISH_FAILED` across `10` consecutive real runs with actionable redacted webhook alerts | Automated notification/recovery tests + live Meta dry-run/publish log evidence at `E03` close | `E03` (`epic-publishing-alerting-recovery`) |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | One-command local Compose stack, offset-timestamp & lint fixes, and repeatable browser smoke baseline | `E01` (`epic-local-stack-bug-fixes-baseline`) | `OKR-1` |
| CAP-2 | Format-aware Vision QA (`1:1`/`4:5`/`9:16`/JPEG), bundled royalty-free Reel audio tracks, and live visual/prompt tuning | `E02` (`epic-visual-audio-quality`) | `OKR-2` |
| CAP-3 | Format-aware failure/expiry webhook alerting, container-safe publish recovery, and live multi-format/multi-account Meta verification | `E03` (`epic-publishing-alerting-recovery`) | `OKR-3` |

## Invariants

- **INV-1 — Safe dry-run default:** WHILE `INSTAGRAM_DRY_RUN=true`, `InstagramPublisherService` shall validate media URLs, format dimensions, codecs, durations, and container payloads without calling Meta's `media_publish` endpoint for any format (`CAROUSEL`, `SINGLE_IMAGE`, `STORY`, `REEL`).
- **INV-2 — Zero secret leaks:** `insta-api` shall redact raw Instagram access tokens from every API response, log entry, SSE event, job error message, and webhook notification, and `carousel-maker-ui` shall never persist tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, `sessionStorage`, or client bundles.
- **INV-3 — Legacy backwards compatibility:** `insta-api`, `renderer`, and `carousel-maker-ui` shall preserve existing 5-slide `CAROUSEL` generation, PNG/ZIP/PDF exports, and silent stereo AAC Reel fallback when optional fields or audio tracks are omitted.
- **INV-4 — No premature auth or cloud coupling:** `insta-api` startup, local Docker Compose workflows, and browser smoke checks shall remain runnable without enforcing JWT login, CORS lockdown, VPS hosting, or cloud-only infrastructure.

## Done when

- One-command `docker compose up` starts healthy `renderer`, `video-renderer`, `insta-api`, `carousel-maker-ui`, and `postgres`; offset ISO-8601 Brand Kit/Draft sync bugs and the last `oxlint` warning are fixed; and the repeatable browser smoke suite passes (`OKR-1`, `INV-3`, `INV-4`).
- `VisionQaService` inspects `1:1`/`4:5`/`9:16` safe zones and JPEG bytes; `3–5` license-clean audio tracks play in rendered Reels with attribution; and live non-repo decks plus a fresh-prompt live Reel pass quality checks (`OKR-2`, `INV-3`).
- `NotificationService` alerts cleanly on all 4 formats, `FAILED`/`PUBLISH_FAILED`, and `EXPIRING_SOON`/`EXPIRED` tokens with full redaction; `JobRecoveryService` preserves container context on interrupted publishes; and live Meta v25.0 checks pass across formats and linked accounts (`OKR-3`, `INV-1`, `INV-2`).
- `docs/specs/automation_spec.md` stays in sync with any updated API, notification, audio, or QA contracts.

## Boundaries

- Non-goal: User authentication, JWT resource-server wiring, RBAC, or CORS lockdown (user explicitly deferred on `2026-12-27`).
- Non-goal: Cloud PaaS / VPS deployment pipelines, reverse proxies, or managed-hosting setup (user explicitly deferred on `2026-12-27`).
- Non-goal: Cross-platform publishing (LinkedIn, X/Twitter, YouTube Shorts, TikTok), AI voiceovers, paid ad boosting, or DM/comment automation.
- Touch point: `auth-service` (`:8083`) — leave as-is in Compose; do not couple `insta-api` endpoints to it.
- Touch point: `docs/specs/automation_spec.md` — update sections touched by `E02` (`VisionQaService`, audio catalog) and `E03` (webhook alerts, recovery states).

## References

- source — `_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md`
- source — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-dynamic-ai-deck-formats/epic-dynamic-ai-deck-formats-retrospective.md`
- source — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/epic-multi-account-publishing-retrospective.md`
- source — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/epic-single-image-story-formats-retrospective.md`
- source — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-reels-video-pipeline/epic-reels-video-pipeline-retrospective.md`
- companion — `docs/specs/automation_spec.md`
- companion — `carousel-maker-ui/DESIGN.md`

## Notes

- Decision: 2026-12-27 — User scoped this initiative purely to making existing features close to real-life daily use; explicitly excluded auth/JWT/CORS lockdown and cloud/VPS deployment.
- Decision: 2026-12-27 — Approved 3-epic split (`E01` → `E02` → `E03`) with `E01` refined next.
