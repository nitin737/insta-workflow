---
title: "Threads insights and publishing quota visibility"
ticket: 4
status: built
interactive: true
review: medium
baseline_revision: "6fbe8b1d61917298834935c5042b815a459eed58"
---

# Result — Story 4: Threads insights and publishing quota visibility

## Delivered

- **Migration & entity (`insta-api`):**
  - `insta-api/src/main/resources/db/migration/V13__threads_insights.sql`: additive single-column `ALTER TABLE` statements compatible with PostgreSQL and H2 `MODE=PostgreSQL` (`platform VARCHAR(16) NOT NULL DEFAULT 'INSTAGRAM'`, `threads_account_id UUID`, `threads_media_id VARCHAR(128)`) plus indexes `idx_post_insights_platform` and `idx_post_insights_threads_account_id`.
  - `PostInsight.java`: added `platform`, `threadsAccountId`, `threadsMediaId`, matching `@Table` indexes, and `@PrePersist` / `@PreUpdate` `ensureDefaultPlatform()`.
  - `PostInsightRepository.java`: added `findByThreadsAccountId(UUID)`.
- **Threads insights collection & platform-scoped analytics (`REQ-14`):**
  - `AnalyticsService.java`: extended `collectInsights()` with `collectThreadsInsights()` fetching `/{threadsMediaId}/insights?metric=views,likes,replies,reposts,quotes,shares` on `graph.threads.net` (supports both `values[0].value` and `total_value.value`), isolating failures per job/account with `SecretRedactor.redact(...)`. Maps `impressions`/`reach = views`, `comments = replies`, `shares = reposts + quotes + shares`, `saved = 0`.
  - Platform-aware `postDedupeKey` (`job:<id>:THREADS` vs `job:<id>`) prevents cross-posted jobs from colliding.
  - Preserves backward compatibility: unscoped `/summary`, `/trends`, `/posts`, and `recommendNextPillar` default to `INSTAGRAM`; explicit `?platform=THREADS` or `?platform=ALL` (plus `?threadsAccountId=<uuid>`) exposes Threads and combined views; `formatMetrics` buckets Threads rows separately as `THREADS`; conflicting combinations (e.g. `instagramAccountId` + `platform=THREADS`) return `400 Bad Request`.
  - `AnalyticsController.java`: added optional `threadsAccountId` and `platform` query params on `/summary`, `/trends`, and `/posts`.
- **Publishing limit endpoint & quota badge (`REQ-15`, `OKR-4`):**
  - `ThreadsPublishingLimitService.java`: proxies `GET /{threadsUserId}/threads_publishing_limit?fields=quota_usage,config`, returning `{ quotaUsage, quotaTotal, durationSeconds }` (defaulting missing config fields to `250` / `86400`), `404` on unknown accounts, `503` when `THREADS_TOKEN_ENCRYPTION_KEY` is unavailable, and `502` with `SecretRedactor`-scrubbed errors on upstream/credential failures.
  - `ThreadsAccountController.java`: added `GET /api/v1/threads-accounts/{id}/publishing-limit` and `UpstreamThreadsException` -> `502` handler.
  - `carousel-maker-ui/src/services/threadsApi.ts`: added `ThreadsPublishingLimit` and `fetchThreadsPublishingLimit`.
  - `carousel-maker-ui/src/components/ThreadsAccountsSection.tsx`: added `ThreadsQuotaBadge` per active Threads account (scaled warning threshold `min(25, ceil(quotaTotal * 0.1))`, graceful `Quota unavailable` fallback, and cache invalidation on edit/rotate/disconnect/delete).
- **Docs:** synced `docs/specs/automation_spec.md` (§3.A analytics/quota endpoints, `V13__threads_insights.sql`, §3.D Threads insights store/metric mapping).
- **Tests:** `ThreadsInsightsAndQuotaTest.java`, `ThreadsPublishingLimitWebAppTests.java` (loopback `HttpServer` verifying real `200 OK` Jackson 3 serialization, redacted `502`, `404`, disconnected `502`, unscoped=IG, `platform=THREADS|ALL`, `trends`, `threadsAccountId`, and `400` conflict guards), and `carousel-maker-ui/tests/threadsApi.test.ts`.

## Verification & AC Proof

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| REQ-14 | `AnalyticsService.java`, `AnalyticsController.java`, `PostInsight.java`, `PostInsightRepository.java` | `ThreadsInsightsAndQuotaTest`, `ThreadsPublishingLimitWebAppTests`, full `fastTest --offline` | PASS — Threads metrics ingested (`platform = 'THREADS'`, `threadsAccountId`, `threadsMediaId`); per-account failure isolated; unscoped summaries & `recommended-pillar` stay `INSTAGRAM`-only. |
| REQ-15 | `ThreadsPublishingLimitService.java`, `ThreadsAccountController.java`, `threadsApi.ts`, `ThreadsAccountsSection.tsx` | `ThreadsInsightsAndQuotaTest`, `ThreadsPublishingLimitWebAppTests` (`200`, `404`, `502` redacted, disconnected `502`), `carousel-maker-ui` `npm test`/`typecheck`/`lint`/`build` | PASS — `200`/`404`/`502` verified end-to-end; live Meta API / Playwright UI check `NOT VERIFIED`. |
| INV-1 | `V13__threads_insights.sql`, `PostInsight.java` | Full `.\insta-api\gradlew.bat -p insta-api fastTest --offline` (Flyway on H2 `MODE=PostgreSQL`) | PASS — 289/289 passed (0 failures, 0 errors, 0 skipped); live PostgreSQL `NOT VERIFIED`. |
| INV-6 | `AnalyticsService.java`, `ThreadsPublishingLimitService.java`, `ThreadsAccountController.java` | `ThreadsInsightsAndQuotaTest` + `ThreadsPublishingLimitWebAppTests` (`access_token=` redacted in HTTP `502` JSON body) | PASS. |
| OKR-4 | All Story 4 files | `insta-api` `fastTest --offline` (289/289) + `carousel-maker-ui` `npm test` (331/331), `typecheck`, `oxlint` (0/0), `vite build` | PASS — live Meta Threads API & App Review `threads_manage_insights` `NOT VERIFIED`. |

## Review

- **Level:** `medium` (independent read-only `research` subagent, fallback to session model).
- **Verdict after fix pass:** Initial review returned `NEEDS FIXES` (0 HIGH, 3 MEDIUM, 4 LOW). All 7 findings were fixed in one pass and verified across both services (no rejected findings).
- **Separate observation (outside diff):** `SecretRedactor.java:16` `META_TOKEN_PREFIX_PATTERN` covers `EAA|IGQ|IGAA` but not Threads token prefixes (`THAA`/`THQ`) for bare unkeyed tokens. Query-param and JSON-key redaction already scrub `access_token=...`.
- **Unverified / live risks:** Live PostgreSQL execution of `V13`, live Meta Threads API responses (`values` vs `total_value`, `threads_publishing_limit`), `threads_manage_insights` App Review permission, and live browser UI check (`NOT VERIFIED`).
