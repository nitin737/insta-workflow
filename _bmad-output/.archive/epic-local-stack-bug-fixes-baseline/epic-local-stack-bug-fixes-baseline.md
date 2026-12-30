---
type: epic
title: "Local Stack, Bug Fixes & Quality Baseline"
parent: ""
covers: ["CAP-1"]
okrs: ["OKR-1"]
invariants: ["INV-2", "INV-3", "INV-4"]
sources: []
companions:
  - docs/specs/automation_spec.md
  - carousel-maker-ui/DESIGN.md
after: []
refined: true
status: dropped
risk: low
---

# Local Stack, Bug Fixes & Quality Baseline

## Description

Make the full local stack start reliably with a single `docker compose up`, fix the remaining known bugs and lint warning carried out of v2 (`Instant.parse` in Brand Kit/Draft sync and `oxlint` warning in `InstagramAccountsContext`), and establish a repeatable browser smoke check covering the real Studio workflows that were previously only unit-tested.

## Outcome

A solo operator runs `docker compose up` once to get every Studio service healthy, syncs timezone-offset timestamps without silent failures, keeps strict lint green, and verifies real browser exports, `<video>` scrubbing, storage boundaries, and mobile layout repeatably.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Local daily-driver reliability & baseline | `renderer` commented out in Compose; `2` `Instant.parse` bugs; `1` `oxlint` warning; interactive browser checks unverified | `docker compose up` starts healthy `renderer`, `video-renderer`, `insta-api`, `carousel-maker-ui`, and `postgres`; offset ISO-8601 sync bugs fixed; `0` `oxlint` warnings | Repeatable browser smoke check passes on `/#/auto` export, `9:16` JPEG export, `/queue` `<video>` scrubbing + `503` silent-Reel notice, storage boundary, and mobile `<= 640px` | Fresh clone starts and passes full automated + browser smoke suite with zero manual container tweaks | Compose health checks, service tests, `oxlint --deny-warnings`, and browser smoke report at `E01` close | `1`, `2` |

## Invariants

- **INV-2 — Zero secret leaks:** `carousel-maker-ui` shall never persist tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, `sessionStorage`, or client bundles.
- **INV-3 — Legacy backwards compatibility:** `insta-api`, `renderer`, and `carousel-maker-ui` shall preserve existing 5-slide `CAROUSEL` generation, PNG/ZIP/PDF exports, and silent stereo AAC Reel fallback.
- **INV-4 — No premature auth or cloud coupling:** `insta-api` startup, local Docker Compose workflows, and browser smoke checks shall remain runnable without enforcing JWT login, CORS lockdown, VPS hosting, or cloud-only infrastructure.

## Requirements

- **E01-REQ-01 — Full local Compose stack (`INV-4`):** `docker-compose.yml` shall enable the `renderer` service (`:3001`, `GET /health`) and wire `insta-api` `depends_on` so one `docker compose up` brings up `postgres`, `renderer`, `video-renderer`, `insta-api`, and `carousel-maker-ui` without manual container commands.
- **E01-REQ-02 — Container healthchecks & startup readiness (`OKR-1`):** `docker-compose.yml` shall define working `healthcheck:` probes for `renderer` (`/health`), `insta-api` (`/actuator/health`), and `carousel-maker-ui` (`/`), alongside existing `postgres` and `video-renderer` healthchecks. IF a dependent service fails its healthcheck, THEN Compose shall report it unhealthy instead of silently treating it as ready.
- **E01-REQ-03 — Docs sync for Compose stack:** `AGENTS.md` and `insta-api/AGENTS.md` shall drop obsolete notes saying `renderer` `3001:3001` is commented out once enabled in `docker-compose.yml`.
- **E01-REQ-04 — Offset ISO-8601 timestamp parsing (`INV-3`):** `BrandKitController.parseInstantOrFallback` and `DraftController.parseInstantOrFallback` shall accept timezone-offset ISO-8601 strings (e.g., `+05:30`, `-04:00`, `Z`) using `OffsetDateTime.parse(...).toInstant()`, falling back cleanly to the provided `fallback` on blank or malformed input.
- **E01-REQ-05 — Strict zero-warning UI linting (`OKR-1`):** `carousel-maker-ui` shall resolve the `react(only-export-components)` warning in `InstagramAccountsContext.tsx` without changing provider/hook behavior and update `package.json` `"lint"` to `"oxlint --deny-warnings"`.
- **E01-REQ-06 (OKR-1) — Repeatable browser smoke verification (`INV-2`, `INV-3`, `INV-4`):** A repeatable browser smoke check (Playwright script or documented test run) against the running local stack shall verify: (a) `/#/auto` chrome-free carousel export, (b) `9:16` `html2canvas` JPEG export with zero safe-zone overlay bleed (`<= 8 MB`), (c) `/queue` HTML5 `<video>` scrubbing plus `503` silent-Reel inline notice handling, (d) zero tokens/secrets in `localStorage`/`sessionStorage`/`IndexedDB` (`INV-2`), and (e) clean mobile (`<= 640px` / `390px`) layout with zero horizontal overflow.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **1** (`1.1`) | One-command local Compose stack with `renderer:3001` enabled, service healthchecks, and `AGENTS.md` sync | `E01-REQ-01`, `E01-REQ-02`, `E01-REQ-03` | `INV-3`, `INV-4` | `OKR-1` |
| **2** (`1.2`) | Offset ISO-8601 Brand Kit/Draft sync fixes, zero-warning `oxlint --deny-warnings`, and repeatable browser smoke suite | `E01-REQ-04`, `E01-REQ-05`, `E01-REQ-06` | `INV-2`, `INV-3`, `INV-4` | `OKR-1` |

## Done when

- `docker compose config --quiet` and `docker compose up -d` bring `postgres`, `renderer`, `video-renderer`, `insta-api`, and `carousel-maker-ui` to `healthy` with no manual container start commands (`OKR-1`, `INV-4`).
- `BrandKitController` and `DraftController` accept offset ISO-8601 timestamps (e.g., `+05:30`) with regression tests, and `npm --prefix carousel-maker-ui run lint` passes with `oxlint --deny-warnings` (`0` warnings, `0` errors) (`OKR-1`).
- The repeatable browser smoke check passes across `/#/auto` export, `9:16` JPEG export, `/queue` `<video>` scrubbing + `503` silent-Reel notice, browser storage inspection (`INV-2`), and mobile (`<= 640px`) layout (`OKR-1`).

## Boundaries

- Non-goal: Auth/JWT/RBAC enforcement, CORS lockdown, cloud deployment pipelines, or VPS hosting (`INV-4`).
- Non-goal: `VisionQaService` upgrades, Reel audio tracks, or prompt tuning (`E02`).
- Non-goal: Webhook alerting, `JobRecoveryService` changes, or live Meta publishing (`E03`).
- Touch point: `docker-compose.yml` — uncomment `renderer` (`:3001`), wire `depends_on`, and add healthchecks without altering external port contracts.

## References

- parent — deleted (`initiative-real-world-readiness` removed on `2026-12-30`; previously `CAP-1`)
- code — `docker-compose.yml`
- code — `renderer/src/server.ts`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/DraftController.java`
- code — `carousel-maker-ui/src/context/InstagramAccountsContext.tsx`
- code — `carousel-maker-ui/package.json`
- design — `carousel-maker-ui/DESIGN.md`

## Notes

- Decision: 2026-12-27 — No separate `prd-epic`, `ux-epic`, or `arch-epic` needed for `E01`: scope is purely bug fixes, Compose wiring, strict lint, and live smoke checks against existing contracts.
- Decision: 2026-12-27 — Sliced into 2 sequential stories (`1 → 2`): Story `2`'s browser smoke check runs directly against the healthy Compose stack enabled by Story `1`.
- Dropped: 2026-12-30 — Archived by user request to `_bmad-output/.archive/epic-local-stack-bug-fixes-baseline/`. Story `1` (`story-compose-stack-healthchecks.md`) was already built and merged (PR `#49`); Story `2` (`story-timestamp-lint-browser-smoke.md`) was unbuilt at archive time.
