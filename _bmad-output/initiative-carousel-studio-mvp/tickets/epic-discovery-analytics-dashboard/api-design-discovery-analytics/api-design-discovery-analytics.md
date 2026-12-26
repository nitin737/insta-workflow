---
title: "API Contract: Discovery Preview & Extended Analytics Summary"
template: api-design
version: 1.0.0
category: decisions
status: final
created: "2026-12-26"
updated: "2026-12-26"
sources:
  - _bmad-output/initiative-carousel-studio-mvp/initiative-carousel-studio-mvp.md
  - _bmad-output/initiative-carousel-studio-mvp/tickets/epic-discovery-analytics-dashboard/epic-discovery-analytics-dashboard.md
  - docs/specs/automation_spec.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/DiscoveryController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/AnalyticsController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/AnalyticsService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubDiscoveryService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java
  - insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java
  - insta-api/src/main/resources/application.properties
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
---

# API Contract: Discovery Preview & Extended Analytics Summary

## Table of Contents

- [Consumers and use cases](#consumers-and-use-cases)
- [Auth, tenancy and rate limits](#auth-tenancy-and-rate-limits)
- [Resources, endpoints and events](#resources-endpoints-and-events)
- [Errors and edge cases](#errors-and-edge-cases)
- [Versioning and lifecycle](#versioning-and-lifecycle)
- [Contract testing and sandbox](#contract-testing-and-sandbox)
- [Open questions](#open-questions)

## Consumers and use cases

The sole consumer for this MVP is the internal React SPA `carousel-maker-ui` (the upcoming `/insights` route, handing off to `/auto` and `/queue`), calling `insta-api` directly over HTTP/JSON (`VITE_INSTA_API_URL`, default `http://localhost:8081` in [instaApi.ts](../../../../../carousel-maker-ui/src/services/instaApi.ts)). No external B2B partners or third-party developers consume `/api/v1/discovery` or `/api/v1/analytics`; internal compatibility stakes apply.

| Consumer | Operation | Mode | Purpose | Parent Trace |
| --- | --- | --- | --- | --- |
| `carousel-maker-ui` (`/insights`) | `GET /api/v1/analytics/summary` | Sync REST | Display `totalSamples`, `avgEngagementByPillar`, `avgEngagementByTone`, and `recommendedPillar` | `OKR-6`, `E06-REQ-02`, `E06-REQ-04` |
| `carousel-maker-ui` (`/insights`) | `GET /api/v1/discovery/preview` | Sync REST | List GitHub candidate repos with `alreadyCovered` state without queueing generation jobs | `OKR-6`, `E06-REQ-03`, `E06-REQ-06` |
| `carousel-maker-ui` (`/insights`) | `POST /api/v1/discovery/trigger` (existing) | Async queue (`202 Accepted`) | Queue uncovered candidate repos as `Job` rows and navigate to `/queue` | `OKR-6`, `E06-REQ-07` |
| `carousel-maker-ui` (`/auto`) | Handoff from `/insights` | Client navigation | Pre-fill `recommendedPillar` or a selected candidate repo (`fullName`, `pillar`, `tone`) without discarding unsaved drafts | `E06-REQ-05`, `E06-REQ-06`, `INV-5` |

Traffic profile: interactive, human-triggered reads and refreshes from a single creator workspace — low concurrency, bursty only on manual refresh or preview clicks.

## Auth, tenancy and rate limits

- **Authentication & tenancy (current state):** `insta-api` has no Spring Security or OAuth2 Resource Server wiring yet (see [automation_spec.md](../../../../../docs/specs/automation_spec.md#authentication--authorization-auth-service)). Endpoints on `AnalyticsController`, `DiscoveryController`, and `GenerationController` accept unauthenticated requests and operate without tenant filtering (parent credential and tenant boundary, `INV-4`).
- **CORS:** `AnalyticsController` and `DiscoveryController` currently lack `@CrossOrigin` annotations in live code, blocking browser requests from `carousel-maker-ui` (`localhost:3000` / `localhost:5173`). Per `E06-REQ-01`, both controllers add `@CrossOrigin(origins = "*")` matching [GenerationController.java](../../../../../insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java).
- **Secrets:** `GITHUB_TOKEN` (optional Bearer token for GitHub REST search) remains server-side in `insta-api` (`app.github.token`); `carousel-maker-ui` never stores GitHub, Meta, Cloudinary, or Gemini credentials (`INV-4`).
- **Upstream GitHub rate limits:** [GitHubMetadataService.java](../../../../../insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java) calls `GET /search/repositories` with a 3s connect timeout, 5s read timeout, and `per_page <= 10`. Unauthenticated GitHub Search API requests are rate-limited upstream (~10 req/min); setting `GITHUB_TOKEN` raises the upstream quota.
- **Inbound rate limiting:** No inbound rate-limit headers (`Retry-After`, `X-RateLimit-*`) or server-side throttling are added to `insta-api` for this internal MVP. Upstream GitHub throttling and failures are surfaced cleanly via HTTP `502 Bad Gateway` on preview (see [Errors and edge cases](#errors-and-edge-cases)).

## Resources, endpoints and events

Base URL: `VITE_INSTA_API_URL` (default `http://localhost:8081`). All paths use lowercase nouns, no trailing slash, and `Content-Type: application/json`.

### Endpoint Summary

| Method | Path | Change | Status Codes | Idempotency | Notes |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/v1/discovery/preview` | **New** | `200`, `400`, `502`, `503` | Safe / read-only | Never creates `Job` rows; zero per-repo GitHub API calls |
| `POST` | `/api/v1/discovery/trigger` | Existing (+ CORS) | `202` | Non-idempotent (dedups via `existsByTopicIgnoreCase`) | Keeps silent `List.of()` fallback on GitHub failures; returns `List<CarouselResponse>` |
| `GET` | `/api/v1/analytics/summary` | **Extended** (+ CORS) | `200` | Safe / read-only | Adds `avgEngagementByTone`; existing fields preserved (`INV-1`) |
| `GET` | `/api/v1/analytics/recommended-pillar` | Existing (+ CORS) | `200` | Safe / read-only (non-deterministic 20% explore) | Unchanged payload `{"recommendedPillar": "..."}` |
| `POST` | `/api/v1/analytics/insights` | Existing (+ CORS) | `200` | Non-idempotent | Unchanged manual `PostInsight` capture |

### `GET /api/v1/discovery/preview`

Searches trending GitHub repositories pushed within the last 14 days with `stars:>500`, annotates each candidate with `JobRepository.existsByTopicIgnoreCase(fullName)`, and returns a bare JSON array **without** calling `generationService.submitGenerationAsync(...)` or issuing per-repo GitHub metadata calls.

To avoid altering `POST /api/v1/discovery/trigger` fallback behavior, `GitHubMetadataService` exposes a dedicated failing lookup for preview (rather than swallowing exceptions into `List.of()`), while existing `searchTrendingRepos(...)` remains unchanged for `trigger` and scheduled discovery.

**Query Parameters**

| Parameter | Type | Required | Default | Constraints & Behavior |
| --- | --- | --- | --- | --- |
| `pillar` | `string` | No | `"Go Bites"` | Mapped to GitHub search language via `GitHubDiscoveryService.mapPillarToLanguage`: contains `"rust"` → `Rust`; contains `"ai"` or `"python"` → `Python`; contains `"java"` → `Java`; otherwise → `Go`. Blank values fall back to `"Go Bites"` → `Go`. |
| `tone` | `string` | No | `"educational"` | Accepted for parity with `POST /api/v1/discovery/trigger` and `/auto` handoff; does not alter the GitHub search query. |
| `limit` | `integer` | No | `5` | Maximum candidates returned. Valid range: `1..10` inclusive (matches `GitHubMetadataService`'s `per_page <= 10` cap). Out-of-range values return `400 Bad Request`. |

**Response Payload (`200 OK`)**

Returns a bare JSON array matching `GET /api/v1/carousels` and `POST /api/v1/discovery/trigger`:

```json
[
  {
    "fullName": "spf13/cobra",
    "sourceUrl": "https://github.com/spf13/cobra",
    "language": "Go",
    "alreadyCovered": true
  },
  {
    "fullName": "gin-gonic/gin",
    "sourceUrl": "https://github.com/gin-gonic/gin",
    "language": "Go",
    "alreadyCovered": false
  }
]
```

| Field | Type | Nullable | Source / Rule |
| --- | --- | --- | --- |
| `fullName` | `string` | No | Raw GitHub `full_name` (`owner/repo`) |
| `sourceUrl` | `string` | No | `"https://github.com/" + fullName` |
| `language` | `string` | No | Mapped search language (`Go`, `Rust`, `Python`, or `Java`) |
| `alreadyCovered` | `boolean` | No | `jobRepository.existsByTopicIgnoreCase(fullName)` |

> **Pagination:** None. GitHub Search `per_page` is capped at `10`, matching the preview use case.
> **Parity note:** `GitHubDiscoveryService.discoverAndQueue` requests `searchTrendingRepos(language, 500, limit * 2)` and skips covered repos until `queued.size() == limit`. Preview returns the first `limit` search hits without skipping so creators see which trending repos are already covered (`alreadyCovered: true`).

### `GET /api/v1/analytics/summary` (Extended)

Extends `AnalyticsService.AnalyticsSummary` additively (existing fields unchanged, `INV-1`):

```java
public record AnalyticsSummary(
        int totalSamples,
        Map<String, Double> avgEngagementByPillar,
        Map<String, Double> avgEngagementByTone,
        String recommendedPillar) {}
```

**Response Payload (`200 OK`)**

```json
{
  "totalSamples": 12,
  "avgEngagementByPillar": {
    "Go Bites": 14.25,
    "Rust Systems": 11.8
  },
  "avgEngagementByTone": {
    "educational": 15.1,
    "deep-dive": 10.4
  },
  "recommendedPillar": "Go Bites"
}
```

| Field | Type | Nullable | Source / Rule |
| --- | --- | --- | --- |
| `totalSamples` | `integer` | No | Total count of persisted `PostInsight` rows (`all.size()`), including rows with null/blank `pillar` or `tone`. |
| `avgEngagementByPillar` | `object` (`Record<string, number>`) | No | Mean `engagementScore` grouped by `PostInsight.pillar`, rounded to 2 decimal places (`Math.round(avg * 100.0) / 100.0`). Rows with `null` or blank (`isBlank()`) pillar are excluded. Empty object `{}` when no valid pillar rows exist. |
| `avgEngagementByTone` | `object` (`Record<string, number>`) | No | **New.** Mean `engagementScore` grouped by `PostInsight.tone`, rounded to 2 decimal places (`Math.round(avg * 100.0) / 100.0`). Rows with `null` or blank (`isBlank()`) tone are excluded (`E06-REQ-02`). Empty object `{}` when no valid tone rows exist. |
| `recommendedPillar` | `string` | No | Output of `recommendNextPillar(DEFAULT_PILLARS)` (80/20 epsilon-greedy over `Go Bites`, `Rust Systems`, `AI Systems`, `DevOps`). Returns a random default pillar on 20% exploration calls or when `totalSamples == 0`. |

> **Key casing:** Grouping keys preserve persisted `PostInsight.pillar` and `PostInsight.tone` string values verbatim (no case normalization).

### Discovery & Analytics Interaction Flow

```mermaid
sequenceDiagram
    participant UI as carousel-maker-ui (/insights)
    participant API as insta-api
    participant GH as GitHub Search API
    participant DB as PostgreSQL

    UI->>API: GET /api/v1/analytics/summary
    API->>DB: findAll() PostInsight
    DB-->>API: PostInsight[]
    API-->>UI: 200 AnalyticsSummary (+ avgEngagementByTone)

    UI->>API: GET /api/v1/discovery/preview?pillar=...&tone=...&limit=5
    alt app.github.grounding-enabled == false
        API-->>UI: 503 {"error": "GitHub discovery is disabled."}
    else GitHub search enabled
        API->>GH: GET /search/repositories (per_page <= 10, 3s/5s timeout)
        alt GitHub HTTP error / 403 / 429 / timeout / network failure
            GH-->>API: error / timeout
            API-->>UI: 502 {"error": "..."}
        else GitHub 200 OK
            GH-->>API: items[].full_name
            API->>DB: existsByTopicIgnoreCase(fullName) per candidate
            DB-->>API: boolean
            API-->>UI: 200 DiscoveryCandidate[] (no Job created)
        end
    end

    alt User clicks "Open in Auto-Generate"
        UI->>UI: Navigate /auto with repo/pillar/tone (preserves unsaved drafts)
    else User clicks "Queue discovery jobs"
        UI->>API: POST /api/v1/discovery/trigger?pillar=...&tone=...&limit=N
        API->>GH: GET /search/repositories (existing silent fallback)
        API->>DB: Save new Job rows (virtual thread async)
        API-->>UI: 202 CarouselResponse[]
        UI->>UI: Navigate to /queue
    end
```

## Errors and edge cases

`insta-api` has no global `@RestControllerAdvice`; controllers follow [GenerationController.java](../../../../../insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java) and return a flat JSON error envelope:

```json
{ "error": "Human-readable error description." }
```

| Condition | Endpoint | HTTP Status | Response Body & Behavior |
| --- | --- | --- | --- |
| `limit < 1` or `limit > 10` | `GET /api/v1/discovery/preview` | `400 Bad Request` | `{"error": "'limit' must be between 1 and 10."}` (never silently clamped). |
| Non-integer `limit` | `GET /api/v1/discovery/preview` | `400 Bad Request` | Spring MVC type-mismatch error (`extractErrorMessage` in `instaApi.ts` handles `error`/`message`/`detail`). |
| Upstream GitHub timeout, 403/429 rate limit, non-2xx, malformed payload, or network error | `GET /api/v1/discovery/preview` | `502 Bad Gateway` | `{"error": "GitHub discovery search failed: ..."}` so `/insights` shows an actionable inline error and retry (`INV-5`). |
| `app.github.grounding-enabled=false` | `GET /api/v1/discovery/preview` | `503 Service Unavailable` | `{"error": "GitHub discovery is disabled."}` so the UI distinguishes disabled config from zero matching repos. |
| Zero matching repos from GitHub (`items: []`) | `GET /api/v1/discovery/preview` | `200 OK` | `[]` (genuine empty state). |
| Already-covered repos | `GET /api/v1/discovery/preview` | `200 OK` | Included in array with `"alreadyCovered": true` (never filtered out). |
| `PostInsight` rows with `null` or blank `tone` | `GET /api/v1/analytics/summary` | `200 OK` | Excluded from `avgEngagementByTone`; still counted in `totalSamples`. |
| `PostInsight` rows with `null` or blank `pillar` | `GET /api/v1/analytics/summary` | `200 OK` | Excluded from `avgEngagementByPillar` (tightened from current `!= null` check); still counted in `totalSamples`. |
| Zero `PostInsight` rows | `GET /api/v1/analytics/summary` | `200 OK` | `{"totalSamples": 0, "avgEngagementByPillar": {}, "avgEngagementByTone": {}, "recommendedPillar": "<default>"}`. |
| Upstream GitHub failure on queue trigger | `POST /api/v1/discovery/trigger` | `202 Accepted` | Unchanged existing behavior: silent `List.of()` fallback returns `[]`. |
| `insta-api` unreachable / non-2xx | Any | Client error | `carousel-maker-ui` raises `InstaApiError` (`NETWORK`, `TIMEOUT`, `HTTP`, `INVALID_RESPONSE`), shows inline error + retry, and never modifies local drafts or brand kits (`INV-5`). |

## Versioning and lifecycle

- **Versioning scheme:** URL prefix `/api/v1` across all `insta-api` controllers.
- **Additive evolution rule:** Adding `avgEngagementByTone` to `AnalyticsSummary` and adding `GET /api/v1/discovery/preview` are strictly additive, non-breaking changes under `/api/v1` (`INV-1`). Existing fields (`totalSamples`, `avgEngagementByPillar`, `recommendedPillar`) retain their names and JSON types.
- **Breaking change definition:** Renaming or removing existing fields, changing `GET /api/v1/discovery/preview` from a bare JSON array to a wrapper object after `/insights` ships, or altering `POST /api/v1/discovery/trigger` defaults in incompatible ways.
- **Lifecycle & spec sync:** Internal contract changes ship together across `insta-api` and `carousel-maker-ui` inside `epic-discovery-analytics-dashboard`. When Stories S1/S2 land, update [docs/specs/automation_spec.md](../../../../../docs/specs/automation_spec.md) for the new preview endpoint, `avgEngagementByTone`, CORS enablement, and the pre-existing `?from=&to=` drift on `GET /api/v1/carousels`.

## Contract testing and sandbox

- **Backend tests (`insta-api`):** JUnit + Spring MockMvc matching existing tests (`GenerationCalendarRangeTests.java`, `PipelineFeatureTests.java`):
  - CORS header / preflight check (`@CrossOrigin(origins = "*")`) on `AnalyticsController` and `DiscoveryController`.
  - `AnalyticsService.getSummary()` verifying 2-decimal rounding, `null`/blank `tone` and `pillar` exclusion, preserved `totalSamples`, and empty-table behavior.
  - `GET /api/v1/discovery/preview` with mocked GitHub lookup and `JobRepository`: valid bare array with `fullName`/`sourceUrl`/`language`/`alreadyCovered`, `limit` default `5`, `400` for `limit=0` and `limit=11`, `502` on upstream GitHub failure, `503` when disabled, `200 []` on zero matches, and zero `submitGenerationAsync` calls.
  - Regression test confirming `POST /api/v1/discovery/trigger` still queues async jobs and keeps existing `searchTrendingRepos` fallback behavior.
- **Frontend tests (`carousel-maker-ui`):** `node --test` validator tests covering `AnalyticsSummary` (including `avgEngagementByTone`), `DiscoveryCandidate[]`, `limit` bounds, `{"error": "..."}` extraction (`400`/`502`/`503`), and non-destructive `/auto` handoff.
- **Local sandbox:** H2 in-memory DB for automated `insta-api` tests; Docker Compose (`carousel-maker-ui:3000` → `insta-api:8081`) for manual smoke checks.
- **Companion machine-readable spec:** None emitted (Markdown-only contract for this internal MVP).

## Open questions

- **Short-TTL caching for discovery preview** — If unauthenticated GitHub Search rate limits (~10 req/min) interfere with manual testing on `/insights`, add a 60–120s in-memory cache keyed by `(language, limit)` in `insta-api` (owner: developer; revisit only if `502` rate-limit errors appear during S2/live testing without `GITHUB_TOKEN`).
- **Auth/JWT enforcement** — `auth-service` RS256 resource-server wiring and tenant scoping remain explicitly deferred outside `epic-discovery-analytics-dashboard` (`INV-4`).
