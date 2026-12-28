---
id: 1
type: story
title: "Enable renderer and service healthchecks in local Docker Compose"
parent: epic-local-stack-bug-fixes-baseline
covers: ["E01-REQ-01", "E01-REQ-02", "E01-REQ-03"]
okrs: ["OKR-1"]
invariants: ["INV-3", "INV-4"]
context:
  - docker-compose.yml
  - renderer/Dockerfile
  - renderer/src/server.ts
  - insta-api/Dockerfile
  - carousel-maker-ui/Dockerfile
  - AGENTS.md
  - insta-api/AGENTS.md
after: []
refined: true
hitl: false
risk: low
---

# Enable renderer and service healthchecks in local Docker Compose

## Description

Right now `renderer` (`:3001`) is commented out in `docker-compose.yml`, so a fresh `docker compose up` leaves dynamic decks, `9:16` Stories, and Reels broken unless someone manually starts the container. This story re-enables `renderer`, adds real healthchecks for `renderer`, `insta-api`, and `carousel-maker-ui`, and updates the stale `AGENTS.md` note.

**Key changes:**
- **Compose topology:** uncomment `renderer` (`:3001`) and wire `insta-api` `depends_on` on healthy `postgres` and `renderer` (leaving `auth-service` untouched).
- **Healthchecks:** probe `renderer` `/health` via Node `fetch`, `insta-api` `/actuator/health` (using a binary present in `mcr.microsoft.com/playwright/java:v1.44.0-jammy`), and `carousel-maker-ui` `/` via `wget`.
- **Docs:** update `AGENTS.md` so it no longer warns that `renderer` is commented out.

## Requirements

- **E01-REQ-01 — Full local Compose stack (`INV-4`):** `docker-compose.yml` shall enable the `renderer` service (`${RENDERER_PORT:-3001}:3001`) and wire `insta-api` `depends_on` so one `docker compose up` brings up `postgres`, `renderer`, `video-renderer`, `insta-api`, and `carousel-maker-ui` without manual container commands.
- **E01-REQ-02 — Container healthchecks & startup readiness (`OKR-1`):** `docker-compose.yml` shall define working `healthcheck:` probes for `renderer` (`GET /health`), `insta-api` (`GET /actuator/health`), and `carousel-maker-ui` (`GET /`), alongside existing `postgres` and `video-renderer` healthchecks. IF a probed endpoint returns non-2xx or fails to respond, THEN Compose shall report that service unhealthy.
- **E01-REQ-03 — Docs sync for Compose stack:** `AGENTS.md` (and `insta-api/AGENTS.md` if referencing commented-out `renderer`) shall reflect that `renderer` `3001:3001` is active in `docker-compose.yml`.

## Invariants & Boundaries

- Binding invariants: `INV-3` (legacy backwards compatibility), `INV-4` (no premature auth or cloud coupling).
- Must not change: external host port mappings (`3000`, `3001`, `3002` loopback, `5432`, `8081`, `8082`, `8083`), `video-renderer` loopback-only binding, or `auth-service` coupling.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01 | `docker compose config --quiet` | Exit `0`; `renderer` service present with port `3001` | CLI check |
| E01-REQ-02 | `docker compose up -d` & `docker compose ps` | `postgres`, `renderer`, `video-renderer`, `insta-api`, and `carousel-maker-ui` all report `healthy` | Live Docker Compose check |
| E01-REQ-02 (neg) | Probe `renderer` `/health` returns `500` or unreachable | Healthcheck command exits non-zero | Probe inspection / unit check |
| E01-REQ-03 | Read `AGENTS.md` port mapping line | No stale "currently commented out" claim | File check |

Verify: From repo root, run `docker compose config --quiet` and `docker compose up -d`, then confirm `docker compose ps` reports `healthy` for `postgres`, `renderer`, `video-renderer`, `insta-api`, and `carousel-maker-ui`, and `http://127.0.0.1:3001/health` returns `200`.

## References

- parent — `_bmad-output/initiative-real-world-readiness/tickets/epic-local-stack-bug-fixes-baseline/epic-local-stack-bug-fixes-baseline.md`, section Requirements

## Notes

- Assumption: Confirm at build time whether `curl` or `python3` is installed inside `mcr.microsoft.com/playwright/java:v1.44.0-jammy` for `insta-api`'s `/actuator/health` probe.
