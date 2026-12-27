---
type: epic
title: "Multi-Account Publishing & Brand Kit Routing"
parent: initiative-carousel-studio-v2
covers: ["CAP-2"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5", "INV-6", "INV-7"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
companions:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/ux-epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/EXPERIENCE.md
  - docs/specs/automation_spec.md
after: []
status: done
refined: true
risk: medium
---

# Multi-Account Publishing & Brand Kit Routing

## Description

Replace the single global `InstagramProperties` account binding with an `InstagramAccount` registry so each Brand Kit routes publishing, scheduling, retries, and insights to its own Instagram account with AES-GCM encrypted credential storage, strict redaction, and zero cross-account misroutes. Introduces Flyway migrations (`V1`/`V2`) and exposes `Job.mediaFormat` (`CAROUSEL` only in `E02`) consumed by `E03` and `E04`.

## Outcome

A solo operator binds `>= 2` Brand Kits to distinct Instagram accounts and schedules, publishes, and inspects isolated metrics per account with explicit token-expiry alerts and zero raw secret leaks.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Multi-account publish isolation | `1` global env account (`InstagramProperties`) | `>= 2` Brand Kits routed to distinct IG accounts (dry-run or live) with `0` cross-account misroutes | Per-account schedule filtering in `/queue` and per-account breakdown in `/insights` with automatic token-expiry alert | Add or rotate a new IG account connection from Studio with zero server restart | Automated isolation tests + live 2-account dry-run/publish check at `E02` close | `1`, `2`, `3` |

## Invariants

Inherited from [initiative-carousel-studio-mvp.md](../../initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md#invariants): `MVP INV-1` (backwards compatibility), `MVP INV-2` (chrome-free exports), and `MVP INV-5` (graceful backend degradation preserving local drafts and Brand Kits).

- **INV-1 — Secret storage:** `insta-api` shall store Instagram account access tokens encrypted at rest or resolved from named server environment variables.
- **INV-2 — Secret redaction:** `insta-api` shall omit raw Instagram access tokens from every API response, error payload, and log entry.
- **INV-3 — Browser credential boundary:** `carousel-maker-ui` shall never persist Instagram access tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, or client bundles.
- **INV-4 — Account-routed publishing:** IF a `Job` references a `BrandKit` or `InstagramAccount`, THEN `InstagramPublisherService` shall execute publishing and insight fetches solely with that account's credentials, recording `PUBLISH_FAILED` when credentials are unavailable instead of falling back to a global account.
- **INV-5 — Dry-run safety across formats:** WHILE `INSTAGRAM_DRY_RUN=true`, `InstagramPublisherService` shall validate media URLs, format dimensions, codecs, and container payloads without calling Meta's `media_publish` endpoint for any format.
- **INV-6 — Legacy carousel preservation:** WHEN a request omits `mediaFormat` or `deckFormat`, `insta-api` shall default to `CAROUSEL` and legacy 5-slide compatible behavior.
- **INV-7 — Future tenant readiness:** `insta-api` shall persist `tenant_id` on every new v2 entity (`instagram_accounts` and extended `jobs` rows).

## Requirements

- **E02-REQ-01 — Flyway schema baseline & V2 multi-account schema (`INV-6`, `INV-7`):** `insta-api` shall execute Flyway (`spring-boot-starter-flyway` + `flyway-database-postgresql`, `baseline-on-migrate=true`, `baseline-version=1`, `ddl-auto=validate`, H2 `MODE=PostgreSQL` in tests) to create `V1` baseline tables and apply additive `V2` schema (`instagram_accounts` with `tenant_id`, `brand_kits.instagram_account_id`, `jobs.brand_kit_id`/`instagram_account_id`/`media_format` default `'CAROUSEL'`, and `post_insights.instagram_account_id`).
- **E02-REQ-02 — Versioned AES-GCM token encryption & fail-closed key (`INV-1`, `MVP INV-5`):** `InstagramTokenCryptoService` shall encrypt and decrypt stored access tokens with `AES/GCM/NoPadding` using a Base64 32-byte key (`INSTAGRAM_TOKEN_ENCRYPTION_KEY`), `keyVersion` (default `"1"`), 12-byte random IV, 128-bit GCM tag, and AAD `{tenantId}:{accountId}`. `insta-api` shall boot normally when the key is unset and return `503 Service Unavailable` on token create or rotate when the key is missing or invalid.
- **E02-REQ-03 — Instagram account registry CRUD & derived token health (`OKR-2`):** `insta-api` shall expose `GET`/`POST`/`PATCH`/`DELETE /api/v1/instagram-accounts` (`DEFAULT_TENANT_ID = 1L`, `@CrossOrigin(origins = "*")`), derive `ACTIVE`/`EXPIRING_SOON` (`now <= tokenExpiresAt <= now + 7d`)/`EXPIRED` (`tokenExpiresAt < now`)/`DISCONNECTED` on read, distinguish omitted vs. explicit `null` via `JsonNode` on `PATCH`, and enforce all disconnect and reactivation rules in [contract.yaml](arch-epic-multi-account-publishing/contract.yaml).
- **E02-REQ-04 — Account uniqueness & referential delete guard:** IF `POST /api/v1/instagram-accounts` duplicates `(tenant_id, ig_user_id)` OR `DELETE /api/v1/instagram-accounts/{id}` targets an account referenced by any `BrandKit` or any `Job` (terminal or non-terminal, matching `ON DELETE RESTRICT`), THEN `insta-api` shall return `409 Conflict` with `{"error": "..."}` without mutating rows.
- **E02-REQ-05 — Secret redaction & integration setup docs (`INV-2`):** `insta-api` shall omit raw tokens and any `tokenHint` from `InstagramAccountResponse`, exclude `encryptedAccessToken` from entity `toString()`, and scrub `access_token=[^&\s"']+` to `access_token=[REDACTED]` via `SecretRedactor` across logs, `job.errorMessage`, SSE events, and API errors (verified by a Logback appender test). This delivery shall include `docs/multi-account-setup.md` and document new env vars in `.env.example`.
- **E02-REQ-06 — Brand Kit account binding API (`INV-4`, `INV-6`):** `BrandKitController` shall expose `instagramAccountId` (`UUID | null`) on `GET`/`PUT /api/v1/brand-kits/{id}` and parse `PUT` via `JsonNode` so an omitted `instagramAccountId` preserves the existing binding, explicit `null` clears it, and a nonexistent UUID returns `400 Bad Request` `{"error": "..."}`.
- **E02-REQ-07 — Job account snapshotting, `mediaFormat` guard & queue filter (`INV-6`, `INV-7`, `OKR-2`):** `GenerationController`/`GenerationService` shall accept optional `brandKitId`, `instagramAccountId`, and `mediaFormat` (`CAROUSEL` only in `E02`; reject `SINGLE_IMAGE`, `STORY`, `REEL`, or unknown values with `400`) on `POST /api/v1/carousels` and `POST /api/v1/carousels/upload`, reject nonexistent or mismatched `brandKitId`/`instagramAccountId` with `400`, snapshot `job.instagramAccountId` at creation/upload (valid unlinked `brandKitId` persists with `null` account), expose all three fields on `CarouselResponse`, and filter `GET /api/v1/carousels?instagramAccountId=<uuid>` (combinable with `from`/`to`; `400` on malformed UUID).
- **E02-REQ-08 — Account-routed credential resolution & legacy preservation (`INV-4`, `INV-5`, `INV-6`, `OKR-2`):** `InstagramCredentialResolver` shall resolve `job.instagramAccountId` first, then `job.brandKitId`, and fall back to global `InstagramProperties` solely when both are null. IF a linked job's account or kit is missing, unlinked, `DISCONNECTED`, `EXPIRED`, lacks a token, or fails decryption, THEN `InstagramCredentialResolver` shall throw `AccountCredentialException` (subclass of `RuntimeException`, not `IllegalStateException`) even under `dryRun=true`, while unlinked legacy jobs continue allowing blank global credentials under `dryRun=true` (`req05`).
- **E02-REQ-09 — Isolated publishing, scheduler failure handling & redacted warnings (`INV-2`, `INV-4`, `INV-5`):** `InstagramPublisherService` shall publish using solely the resolved account credentials and redact `access_token=` in all errors and warnings (tailoring token-expiry warnings to account handle vs. `INSTAGRAM_ACCESS_TOKEN`). `PublisherScheduler` shall catch `AccountCredentialException` before the `IllegalStateException` conflict branch, save the redacted `job.errorMessage`, transition the job to `PUBLISH_FAILED` (including during `dryRun=true` for broken linked accounts), and emit an SSE event.
- **E02-REQ-10 — Per-account analytics isolation & DTO contract (`INV-2`, `INV-4`, `OKR-2`):** `AnalyticsService.collectInsightsForPublishedJobs()` shall resolve credentials per job inside a per-job `try/catch` (logging a redacted warning on failure without halting other accounts) and copy `job.instagramAccountId` onto new `PostInsight` rows. `POST /api/v1/analytics/insights` shall accept `CreatePostInsightRequest` DTO (returning `400` when supplied `jobId` and `instagramAccountId` disagree and copying `job.instagramAccountId` when omitted), and `GET /api/v1/analytics/summary?instagramAccountId=<uuid>` shall scope `totalSamples`, pillar/tone maps, and `recommendedPillar` while preserving the existing 1-arg `recommendNextPillar(candidates)` overload for `GET /api/v1/analytics/recommended-pillar`.
- **E02-REQ-11 — Studio Instagram account manager & browser credential boundary (`INV-3`, `OKR-2`):** `carousel-maker-ui` shall provide an account management UI (`GET`/`POST`/`PATCH`/`DELETE /api/v1/instagram-accounts`) supporting zero-restart add, token rotation, disconnect, and inline-confirmed delete (surfacing `409`/`503` inline errors), display derived status badges (`ACTIVE`, `EXPIRING_SOON`, `EXPIRED`, `DISCONNECTED`), and never persist access tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, or client bundles.
- **E02-REQ-12 — Brand Kit account binding & publish/job routing (`INV-3`, `INV-4`, `MVP INV-5`):** `BrandKitBar` and `workspaceSync.ts` shall let operators link or unlink an `instagramAccountId` UUID on each Brand Kit while keeping offline-first `IndexedDB` sync intact. `PublishToInstagramAction` (`/` and `/#/auto`) and `/queue`'s New Generation Job form shall send optional `brandKitId`, `instagramAccountId`, and `mediaFormat: 'CAROUSEL'` without discarding local state on errors.
- **E02-REQ-13 — Scoped `/queue` & `/insights` filters with expiry alerts (`OKR-2`):** `/queue` shall provide an account filter (`All` + connected accounts via `GET /api/v1/carousels?instagramAccountId=<uuid>`), display account handle and format badges (plus `Legacy global` for unlinked jobs) and redacted `PUBLISH_FAILED` errors. `/insights` shall provide an account filter (`GET /api/v1/analytics/summary?instagramAccountId=<uuid>`) and display alert banners whenever any connected account is `EXPIRING_SOON` (`<= 7d`) or `EXPIRED`.
- **E02-REQ-14 (`OKR-2`) — Multi-account isolation verification & spec sync:** Automated tests shall verify `>= 2` Brand Kits routed to distinct accounts (`0` cross-account misroutes and `0` leaked tokens across responses, logs, and browser storage), all affected service checks shall exit `0`, and `docs/specs/automation_spec.md` §3A/§3C/§3D shall be updated for `E02` contracts at epic close.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **1** (`2.1`) | Flyway schema baseline (`V1`/`V2`), AES-GCM encrypted account registry & `SecretRedactor` | `E02-REQ-01`, `E02-REQ-02`, `E02-REQ-03`, `E02-REQ-04`, `E02-REQ-05` | `INV-1`, `INV-2`, `INV-6`, `INV-7` (`MVP INV-5`) | `OKR-2` |
| **2** (`2.2`) | Account-routed publishing, Brand Kit binding, `Job.mediaFormat` snapshotting & per-account analytics | `E02-REQ-06`, `E02-REQ-07`, `E02-REQ-08`, `E02-REQ-09`, `E02-REQ-10` | `INV-2`, `INV-4`, `INV-5`, `INV-6`, `INV-7` (`MVP INV-1`) | `OKR-2` |
| **3** (`2.3`) | Studio account manager, Brand Kit linking, scoped `/queue` & `/insights` UI, spec close | `E02-REQ-11`, `E02-REQ-12`, `E02-REQ-13`, `E02-REQ-14` | `INV-2`, `INV-3`, `INV-4` (`MVP INV-1`, `MVP INV-5`) | `OKR-2` |

## Done when

- Two Brand Kits linked to separate Instagram accounts publish, schedule, fail independently, and display isolated `/insights` metrics with `0` cross-account misroutes (`OKR-2`, `INV-4`).
- Token redaction and credential boundary checks confirm zero raw tokens or `tokenHint` values in API responses, logs, SSE events, `job.errorMessage`, or browser storage (`INV-1`, `INV-2`, `INV-3`).
- `instagram_accounts` and extended `jobs` rows persist `tenant_id` (`INV-7`), Flyway `V1`/`V2` validate cleanly on H2 `MODE=PostgreSQL` and Postgres, and `Job.mediaFormat` is exposed for `E03`/`E04` (`INV-6`).
- `docs/multi-account-setup.md`, `.env.example`, and `docs/specs/automation_spec.md` §3A/§3C/§3D are updated, and all affected checks pass (`insta-api` `.\gradlew.bat test`; `carousel-maker-ui` `node --test`, `tsc --noEmit`, `oxlint`, `vite build`).

## Boundaries

- Non-goal: Multi-tenant login/RBAC or `auth-service` JWT wiring (deferred; keep `tenant_id` ready).
- Non-goal: Single-image, Story, or Reel rendering/publishing flows (`E03`, `E04`; reserve enum values and reject with `400` in `E02`).
- Non-goal: Multi-key rotation / KMS integration (single active key in `E02`).
- Touch point: `useInstaApiStatus` health probe — keep clean if CORS/actuator health is touched (carried from MVP `E02`).

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md`, section Capabilities (`CAP-2`)
- prd — `_bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md`, sections OKRs (`OKR-2`), Journeys (`UJ-2`), Epic map (`E02`)
- architecture — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md` (`AD-1`–`AD-7`)
- contract — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml`
- ux — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/ux-epic-multi-account-publishing.md`, `EXPERIENCE.md`
- mockup — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/mockups/multi-account-publishing-prototype.html`
- spec — `docs/specs/automation_spec.md`, sections 3A, 3C, 3D

## Notes

- Decision: 2026-12-26 — **OQ-1 resolved (Option A):** Store per-account Instagram access tokens in an **AES-GCM encrypted DB column** with a server master key supplied via environment variable (`INSTAGRAM_TOKEN_ENCRYPTION_KEY`) for zero-restart add/rotate from Studio (`OKR-2` Excellent).
- Decision: 2026-12-26 — **Missing/wrong master key:** Fail closed on token save/rotate (`503`/clear config error) and mark linked publish jobs `PUBLISH_FAILED`; app still boots when key is unset; never fall back to plaintext or global env creds (`INV-1`, `INV-4`).
- Decision: 2026-12-26 — **Legacy global env account (`InstagramProperties`):** Retained solely for unlinked legacy jobs (`brandKitId` and `instagramAccountId` both null); any linked job strictly uses its account's credentials (`INV-4`, `INV-6`).
- Decision: 2026-12-26 — **`EXPIRING_SOON` threshold (`OKR-2` Good):** Flag accounts at `now <= tokenExpiresAt <= now + 7d` (for Meta's 60-day long-lived tokens), derived on read.
- Decision: 2026-12-27 — **Slice into 3 vertical stories (`1 → 2 → 3`):** `1` = Flyway `V1`/`V2` + AES-GCM crypto + `/api/v1/instagram-accounts` + `SecretRedactor` + setup docs; `2` = Brand Kit binding + Job snapshotting (`mediaFormat`) + `InstagramCredentialResolver` + publisher/scheduler/analytics isolation; `3` = Studio account manager, Brand Kit link, `/queue` & `/insights` filters/alerts + `automation_spec.md` close.
- Decision: 2026-12-27 — **UX companion requested:** User chose to run Sally (`bmad-agent-ux-designer`, `ux-epic`) for `E02` UI surfaces. Story `1` and Story `2` (pure backend) are refined (`refined: true`) and unblocked; Epic and Story `3` stay `refined: false` until Sally's `ux-epic-multi-account-publishing/` artifacts land and are linked into Story `3`.
- Decision: 2026-12-27 — **Story `1` risk & HITL:** Keep `risk: high` and `hitl: false`, carrying the pre-deploy live Postgres/Supabase schema inspection in Story `1` Notes.
- Decision: 2026-12-27 — **UX companion finalized & adopted:** `ux-epic-multi-account-publishing/` (`status: final`) settled all three UX decisions (persistent `route-nav` `Accounts` button opening a shared modal, client-side `Legacy global*` chip on `/queue`, and `503` ephemeral token input retention until success/cancel/close/unmount). Linked into Story `3`; Story `3` and Epic `E02` flipped to `refined: true`.
- Parked: Keep `useInstaApiStatus` health probe clean if backend CORS/actuator health is revisited (carried from MVP `E02`).
- Closure: 2026-12-27 — Closed `done` by user confirmation (`accepted-with-open-items` per `epic-multi-account-publishing-retrospective.md`); stories `2.1`, `2.2`, and `2.3` marked `done`. Flyway `V1`–`V4` validated cleanly on local Docker Postgres 16. Remaining live checks noted open: production/Supabase schema parity inspection (`pg_dump --schema-only`), live Meta Graph API v25.0 2-account check, and live browser DevTools storage + mobile (`<= 640px`) check.
