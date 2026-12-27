---
title: "Enable renderer and service healthchecks in local Docker Compose"
ticket: 1
status: built
interactive: true
review: medium
baseline_revision: "851554486c2c4fb6c8e01c7157ae19b94b04d1e1"
---

## Summary

Enabled the `renderer` service (`${RENDERER_PORT:-3001}:3001`) in `docker-compose.yml`, wired `insta-api` `depends_on` on healthy `postgres` and `renderer` (leaving `auth-service` and all port bindings untouched), added working container healthchecks for `renderer` (Node `fetch`), `insta-api` (`curl -sf`), and `carousel-maker-ui` (BusyBox `wget`), pinned `SPRING_BOOT_PORT=8081` on `insta-api`, and removed the stale commented-out `renderer` note from `AGENTS.md`.

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01 | `docker-compose.yml:28-34`, `docker-compose.yml:123-129` | `docker compose config --quiet` | Exit `0`; `renderer` enabled on `${RENDERER_PORT:-3001}:3001` and `insta-api` depends on `postgres: service_healthy`, `renderer: service_healthy`, `auth-service: service_started`. |
| E01-REQ-02 | `docker-compose.yml:35-44`, `docker-compose.yml:77-82`, `docker-compose.yml:94`, `docker-compose.yml:117-122` | `docker compose up -d --wait --wait-timeout 180` & `docker compose ps`; post-fix `docker compose up -d --no-build --wait --wait-timeout 120 insta-api` & host probes | Exit `0`; `postgres`, `renderer`, `video-renderer`, `insta-api`, `carousel-maker-ui`, and `gotenberg` all report `healthy`. Host HTTP probes return `renderer=200`, `insta-api=200` (`{"groups":["liveness","readiness"],"status":"UP"}`), `ui=200`. Resolved Compose config confirms `insta-api.environment.SPRING_BOOT_PORT=8081`. |
| E01-REQ-02 (neg) | `docker-compose.yml:40`, `docker-compose.yml:78`, `docker-compose.yml:118` | In-container negative probes: `renderer` `/nonexistent` & `:3999/health`; `insta-api` `curl -sf http://127.0.0.1:8081/nonexistent`; `carousel-maker-ui` `wget -q -O /dev/null http://127.0.0.1:3999/` | `renderer_404_rc=1`, `renderer_unreach_rc=1`, `insta_404_rc=22`, `ui_unreach_rc=1`. Note: `500` specifically not injected live; Node `fetch` probe checks `!r.ok` so any non-2xx exits `1`. |
| E01-REQ-03 | `AGENTS.md:29` | Inspect `AGENTS.md:29` and `insta-api/AGENTS.md:21` | `AGENTS.md:29` lists `renderer` `3001:3001` with no "commented out" claim; `insta-api/AGENTS.md:21` had no stale claim. |
| INV-3 | `docker-compose.yml:28-129` | `docker compose ps` & host probes | Preserved all existing service ports and `video-renderer` loopback-only binding (`127.0.0.1:3002:3002`); no renderer/API behavior changed. |
| INV-4 | `docker-compose.yml:123-129` | `docker compose config --quiet` & `docker compose up -d --wait` | `auth-service` remains uncoupled (`service_started` only, no JWT/CORS/cloud requirements added). |
| OKR-1 | `docker-compose.yml`, `AGENTS.md` | Full Compose startup & probe suite above | One `docker compose up -d` brings up healthy `postgres`, `renderer`, `video-renderer`, `insta-api`, and `carousel-maker-ui`. |

## Review

- **Level:** `medium` (fresh independent `research` subagent `00b919ae-756a-4764-89b9-f4c72eb1c091`; default host subagent fallback, no custom reviewer target configured).
- **Verdict:** No blocking defects. 1 Low finding fixed in-scope; 1 Info doc-drift note surfaced for user decision.
  - **Fixed (`Low`):** `docker-compose.yml:91-121` — `insta-api` healthcheck hardcoded port `8081` without pinning `SPRING_BOOT_PORT=8081` in `environment:`, which could break if `.env` changed `SPRING_BOOT_PORT`. Pinned `- SPRING_BOOT_PORT=8081` on `insta-api` (matching `auth-service` and `video-renderer` sibling patterns), re-ran `docker compose config --quiet`, `docker compose up -d --no-build --wait --wait-timeout 120 insta-api`, `docker compose ps`, and host probes (`200`).
  - **Deferred / Out-of-scope follow-up (`Info`):** Stale "commented out" notes remain in `docs/reels-video-setup.md:6-7` and `docs/instagram-publishing-setup.md:50` (outside `E01-REQ-03` which scoped `AGENTS.md` and `insta-api/AGENTS.md`). Left untouched for user follow-up.
- **Coverage gaps:** Negative HTTP `500` response was not synthetically injected against `renderer` `/health` (verified `404` -> exit `1`, unreachable -> exit `1`, and `!r.ok` code path).
- **Rulings:**
  - Ruling: Cut feature branch `feat/compose-stack-healthchecks` from `main` after user replied "yes" to the branch prompt - avoids editing `main` directly - cost if wrong: trivial (`git merge` back to `main`).
  - Ruling: Keep `insta-api` `depends_on` scoped to `postgres` (`service_healthy`), `renderer` (`service_healthy`), and `auth-service` (`service_started`) without adding `video-renderer` - matches Story `1.1` and preserves optional silent-Reel fallback when `video-renderer` is down - cost if wrong: `insta-api` may start slightly before `video-renderer` finishes booting.
