---
id: 1
type: story
title: "Harden Instagram publisher with env wiring, container polling, idempotent retry, and dry-run mode"
parent: "epic-instagram-publishing"
covers: ["REQ-01", "REQ-02", "REQ-03", "REQ-04", "REQ-05", "REQ-06", "REQ-17", "REQ-18"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context:
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java
  - insta-api/src/main/resources/application.properties
  - docker-compose.yml
  - .env.example
  - docs/cloudinary-setup.md
  - docs/specs/automation_spec.md
after: []
refined: true
hitl: false
risk: medium
---

# Harden Instagram publisher with env wiring, container polling, idempotent retry, and dry-run mode

## Description

Make `insta-api`'s Instagram publisher safe and configurable before any live post runs, handing off hardened container-ID persistence, polling, and `instagram.dry-run` safety to Story 2 (`publish-now`, `retry`, and live unattended proof). Also adds `docs/instagram-publishing-setup.md` and syncs `docs/specs/automation_spec.md` §3C.

## Requirements

- **REQ-01 — Env-var wiring:** Expose `SCHEDULING_ENABLED`, `USE_CLOUDINARY`, `INSTAGRAM_API_URL`, and `INSTAGRAM_DRY_RUN` with safe defaults (`false`, `false`, configurable Graph API base URL, `true`) across properties, Compose, and `.env.example`.
- **REQ-02 — HTTPS pre-flight guard:** IF any `job.imageUrls` entry is null, blank, or non-HTTPS, THEN `InstagramPublisherService` shall fail the job before creating any Meta container.
- **REQ-03 — Child and parent container polling:** WHEN item and parent carousel containers are created, `InstagramPublisherService` shall poll `status_code` for each child and the parent until `FINISHED` or `PUBLISHED`.
- **REQ-17 — Container polling failure handling:** IF any child or parent container returns `ERROR`/`EXPIRED`, times out, or throws during polling, THEN `InstagramPublisherService` shall abort without calling `media_publish`.
- **REQ-04 — Idempotent container retry:** Persist `instagramContainerId` immediately after carousel container creation (before polling/publishing); IF retried with `instagramContainerId` already stored, THEN `InstagramPublisherService` shall resume polling and publishing from that ID.
- **REQ-05 — Dry-run mode:** WHEN `instagram.dry-run` is `true`, `InstagramPublisherService` shall validate URLs and build the caption without calling `media_publish` or marking the job `PUBLISHED`.
- **REQ-18 — Token-expiry warning:** WHEN Meta returns an OAuth or token-expiry error, `InstagramPublisherService` shall log an explicit actionable warning.
- **REQ-06 — Setup and spec documentation:** Write `docs/instagram-publishing-setup.md` (no real secrets) and sync `docs/specs/automation_spec.md` §3C to match the hardened polling behavior.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Dry-run safety), `INV-2` (Public HTTPS media only), `INV-3` (Credential hygiene), `INV-4` (Non-goal boundaries).
- Must not change: `auth-service` integration (no JWT/RBAC wiring) and `renderer` remains disabled in `docker-compose.yml`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-01 | Config inspection + Spring context test | All 4 env vars present with safe defaults (`instagram.dry-run=true`, `scheduling=false`, `use-cloudinary=false`) | Unit test + `docker compose config` |
| REQ-02 | Local path `./output/slide1.png` or `http://` URL | Fails naming invalid URL; zero Meta HTTP calls | Unit test (`./gradlew.bat test`) |
| REQ-03 / REQ-17 | Child returns `ERROR` or parent polling throws/times out | Aborts with descriptive exception; `media_publish` never called | Unit test (`./gradlew.bat test`) |
| REQ-04 | `instagramContainerId="carousel-123"` persisted before retry | Skips recreating item/parent containers; polls and publishes `"carousel-123"` | Unit test (`./gradlew.bat test`) |
| REQ-05 / REQ-18 | `instagram.dry-run=true` with HTTPS URLs; mocked OAuth `190` error | Never calls `media_publish` and never sets `PUBLISHED`; OAuth error logs token-expiry warning | Unit test (`./gradlew.bat test`) |
| REQ-06 | Inspect `docs/instagram-publishing-setup.md` and `automation_spec.md` §3C | Env vars, Graph API guidance, Cloudinary, dry-run, live steps documented with zero secrets | Doc review |

Verify: Run `.\gradlew.bat test` inside `insta-api/` and confirm all publisher hardening tests exit `0`, then run `docker compose config` to verify env var resolution against `.env.example`.

## References

- parent — `_bmad-output/epic-instagram-publishing/epic-instagram-publishing.md`, section Requirements
- setup — `docs/cloudinary-setup.md`
- spec — `docs/specs/automation_spec.md`, section 3C
- code — `insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/config/InstagramProperties.java`

## Notes

- Decision: 2026-12-25 — `INSTAGRAM_API_URL` is env-configurable; confirm and set the latest supported Meta Graph API version from Meta's developer portal during S1 (replacing aging `v19.0`).
- Decision: 2026-12-25 — Dry-run uses `instagram.dry-run` (matching `InstagramProperties`'s `instagram.*` prefix), leaves the job in `APPROVED` (no new `JobStatus` enum), and mirrors the global flag in `CarouselResponse.dryRun`.
