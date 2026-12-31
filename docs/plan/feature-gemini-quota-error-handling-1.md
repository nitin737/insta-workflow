---
goal: Gracefully handle Gemini API 429 quota/rate-limit errors in insta-api and display structured error details (message, limit, model, retry-in) in carousel-maker-ui
version: "1.0"
date_created: 2026-12-31
last_updated: 2026-12-31
owner: insta-workflow
status: Completed
tags: [feature, error-handling, gemini, insta-api, carousel-maker-ui]
---

# Introduction

![Status: Completed](https://img.shields.io/badge/status-Completed-brightgreen)

Currently, when Google GenAI (`com.google.genai.errors.ClientException` HTTP `429`) rejects a request due to an exhausted quota or rate limit, `insta-api` either lets the exception bubble up as an unhandled `500 Internal Server Error` (`GET /api/v1/carousels/json`, `POST /api/v1/carousels?sync=true`), wraps it as `502 Bad Gateway` (`SlideAiController`), wraps it as `400 Bad Request` (`ReelStoryboardService`), or stores the raw multi-line Google error message in `Job.errorMessage`. This plan introduces a centralized `GeminiErrorParser` and `AiQuotaExceededException` in `insta-api` to return a structured `429 Too Many Requests` response (with `Retry-After` header, `model`, `limit`, `retryIn`, and `retryAfterSeconds`), and updates `carousel-maker-ui` to parse and display those details cleanly (including an optional countdown) across Auto-Generator, Slide AI, Caption Variants, and Queue views.

## 1. Requirements & Constraints

- **REQ-001**: `insta-api` shall detect `com.google.genai.errors.ApiException` / `ClientException` with status `429` (anywhere in the `Throwable` cause chain, or matching Spring AI / GenAI `429` / `RESOURCE_EXHAUSTED` quota messages) at every `ChatModel.call(...)` boundary (`GenerationService`, `SlideAiService`, `ReelStoryboardService`, and `VisionQaService`).
- **REQ-002**: `insta-api` shall extract `model`, `limit`, `metric`, and `retryIn` (from `Please retry in <duration>.`, e.g. `4m11.999381181s` → `4m 12s` and `retryAfterSeconds = 252`) into a structured `AiQuotaExceededException` with a concise, redacted user-facing message.
- **REQ-003**: Synchronous AI endpoints (`GET /api/v1/carousels/json`, `POST /api/v1/carousels?sync=true`, `POST /api/v1/carousels/slide-revisions`, `POST /api/v1/carousels/caption-variants`) shall return HTTP `429 Too Many Requests`, a `Retry-After` header (in integer seconds when available), and a JSON body:
  ```json
  {
    "error": "Gemini API quota exceeded for model gemini-3.6-flash (limit: 20). Please retry in 4m 12s.",
    "code": "AI_QUOTA_EXCEEDED",
    "model": "gemini-3.6-flash",
    "limit": 20,
    "retryIn": "4m 12s",
    "retryAfterSeconds": 252
  }
  ```
- **REQ-004**: Asynchronous job pipelines (`POST /api/v1/carousels` with `sync=false`) shall persist the clean formatted quota message (including model, limit, and retry-in) on `Job.errorMessage`, transition the job to `JobStatus.FAILED`, and publish the message via `JobEventService` SSE and `NotificationService`.
- **REQ-005**: `VisionQaService` shall remain non-fatal on `429` errors, logging a concise warning and recording the formatted quota summary in `QaReport.notes` (`UNSCORED`).
- **REQ-006**: `carousel-maker-ui/src/services/instaApi.ts` shall preserve structured `code` and `quotaDetails` (`model`, `limit`, `retryIn`, `retryAfterSeconds`) on `InstaApiError` when receiving HTTP `429` (`AI_QUOTA_EXCEEDED` or `Retry-After` header).
- **REQ-007**: `carousel-maker-ui` (`AutoGeneratorPage.tsx`, `TabbedSlideEditor.tsx`, `EditorPanel.tsx`, and Queue views) shall display the error message along with `limit`, `model`, and `retryIn` (with a live retry countdown in `AutoGeneratorPage.tsx` when `retryAfterSeconds` is present).
- **SEC-001**: All extracted and formatted error messages must pass through `SecretRedactor.redact(...)` before logging, persisting to `Job.errorMessage`, or returning in HTTP responses.
- **CON-001**: Preserve backwards compatibility with existing `{"error": "..."}` error envelopes in `insta-api` and `extractErrorMessage` in `carousel-maker-ui` so non-quota errors behave identically.
- **CON-002**: Do not alter `docs/specs/automation_spec.md` contracts outside of documenting the new `429` error response behavior for AI endpoints.
- **GUD-001**: Follow `insta-api/AGENTS.md` conventions (Java 21, Spring Boot 4.1.0, `.\gradlew.bat fastTest --offline` / `test --offline`).
- **GUD-002**: Follow `carousel-maker-ui/AGENTS.md` and `carousel-maker-ui/DESIGN.md` tokens/styles for alert banners (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`).
- **PAT-001**: Centralize exception parsing and `@ExceptionHandler` mapping rather than duplicating regex/cause-chain logic across controllers and services.

## 2. Implementation Steps

### Implementation Phase 1: Backend Quota Error Parser & Exception Contract (`insta-api`)

- GOAL-001: Centralize Gemini `429` detection, metadata extraction (`model`, `limit`, `retryIn`, `retryAfterSeconds`), and `AiQuotaExceededException` in `insta-api`.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-001 | Create `insta-api/src/main/java/com/instaworkflow/api/service/AiQuotaExceededException.java` extending `RuntimeException` with fields `model` (`String`), `limit` (`Integer`), `metric` (`String`), `retryIn` (`String`), and `retryAfterSeconds` (`Long`), plus a builder/constructor and `toResponseBody()` returning an immutable `Map<String, Object>` (`error`, `code: "AI_QUOTA_EXCEEDED"`, and non-null `model`, `limit`, `retryIn`, `retryAfterSeconds`). Satisfies REQ-002, REQ-003, SEC-001. | ✅ | 2026-12-31 |
| TASK-002 | Create `insta-api/src/main/java/com/instaworkflow/api/service/GeminiErrorParser.java` with `Optional<AiQuotaExceededException> parseQuotaExceeded(Throwable ex)` that walks `ex` and its `getCause()` chain (max depth 10) for `com.google.genai.errors.ApiException` (`code() == 429`) or `429`/`RESOURCE_EXHAUSTED`/`exceeded your current quota` messages. Extract `limit: (\d+)`, `model: ([^\s,]+)`, `metric: ([^\s,]+)`, and `Please retry in ([0-9]+h)?([0-9]+m)?([0-9]+(?:\.[0-9]+)?s)`, rounding fractional seconds up (`Math.ceil`) for `retryAfterSeconds` and formatting `retryIn` (e.g. `4m 12s`). Redact all strings via `SecretRedactor.redact`. Satisfies REQ-001, REQ-002, SEC-001, PAT-001. | ✅ | 2026-12-31 |
| TASK-003 | Add unit tests in `insta-api/src/test/java/com/instaworkflow/api/service/GeminiErrorParserTests.java` covering: (a) exact `ClientException` stack-trace message from `gemini-3.6-flash` (`limit: 20`, `4m11.999381181s` → `4m 12s`, `252s`), (b) wrapped `RuntimeException` cause chain, (c) sub-minute (`59.1s` → `1m 0s` or `60s`) and hour-scale (`1h2m3.4s`) durations, (d) missing optional fields (`model`/`limit`/`retryIn` absent), and (e) non-429 exceptions returning `Optional.empty()`. Satisfies REQ-001, REQ-002. | ✅ | 2026-12-31 |

### Implementation Phase 2: Backend AI Service & Controller Integration (`insta-api`)

- GOAL-002: Wire `GeminiErrorParser` into all AI call sites and return structured HTTP `429` responses with `Retry-After` headers.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-004 | Update `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationControllerAdvice.java` to handle `GenerationController.class` and `SlideAiController.class` (or add `@ExceptionHandler(AiQuotaExceededException.class)` to both / a shared advice) returning `ResponseEntity` with `HttpStatus.TOO_MANY_REQUESTS` (`429`), `Retry-After` header when `retryAfterSeconds != null`, and `ex.toResponseBody()`. Satisfies REQ-003, PAT-001. | ✅ | 2026-12-31 |
| TASK-005 | Update `GenerationService.java` (`generateLegacyCarouselJSON`, `generateDynamicDeckJSON`) to catch `RuntimeException` around `chatModel.call(prompt)` and rethrow `GeminiErrorParser.parseQuotaExceeded(ex)` if present. In `executeJobPipeline` and `executeFreshReelPipeline`, detect `AiQuotaExceededException` in the catch block, set `job.setErrorMessage(quotaEx.getMessage())`, publish `JobStatus.FAILED` + `notificationService.notifyJobFailed(job)`, and rethrow `AiQuotaExceededException` directly (instead of wrapping in generic `RuntimeException`) so `?sync=true` returns HTTP `429`. Satisfies REQ-001, REQ-003, REQ-004. | ✅ | 2026-12-31 |
| TASK-006 | Update `SlideAiService.java` (`callChatModelText`) to check `GeminiErrorParser.parseQuotaExceeded(ex)` before throwing `SlideAiUpstreamException`, and update `ReelStoryboardService.java` (`generateFreshStoryboard`) to rethrow `AiQuotaExceededException` before wrapping in `IllegalArgumentException`. Update `VisionQaService.java` (`inspectSlide`) to use `GeminiErrorParser.parseQuotaExceeded(e)` for a clean `QaReport(UNSCORED, ...)` note without failing the render job. Satisfies REQ-001, REQ-003, REQ-005. | ✅ | 2026-12-31 |
| TASK-007 | Add WebMvc/integration tests in `insta-api/src/test/java/com/instaworkflow/api/controller/QuotaErrorHandlingTests.java` verifying HTTP `429`, `Retry-After` header, and JSON fields (`error`, `code`, `model`, `limit`, `retryIn`, `retryAfterSeconds`) for `GET /api/v1/carousels/json`, `POST /api/v1/carousels?sync=true`, `POST /api/v1/carousels/slide-revisions`, and `POST /api/v1/carousels/caption-variants`, plus async `POST /api/v1/carousels` persisting the clean `errorMessage` on `JobStatus.FAILED`. Run `.\gradlew.bat fastTest --offline` in `insta-api/`. Satisfies REQ-003, REQ-004. | ✅ | 2026-12-31 |

### Implementation Phase 3: Frontend Error Parsing & UI Display (`carousel-maker-ui`)

- GOAL-003: Parse structured `429` quota metadata in `instaApi.ts` and render `error`, `model`, `limit`, and `retryIn` (with live countdown) in `carousel-maker-ui`.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-008 | Extend `InstaApiError` in `carousel-maker-ui/src/services/instaApi.ts` with `readonly errorCode?: string` and `readonly quotaDetails?: { model?: string; limit?: number; retryIn?: string; retryAfterSeconds?: number }`. Replace `extractErrorMessage` with `extractErrorDetails(response)` that parses JSON `{ error, code, model, limit, retryIn, retryAfterSeconds }` and falls back to the `Retry-After` HTTP header when `response.status === 429`. Propagate these fields in all `fetch` helpers (`fetchGeneratedCarouselJson`, `submitCarouselJob`, `reviseSlideWithAi`, `generateCaptionVariantsWithAi`). Satisfies REQ-006, CON-001. | ✅ | 2026-12-31 |
| TASK-009 | Update `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx` (and `carousel-maker-ui/src/styles/auto-generator.css`) so when `rawMutationError` has `quotaDetails` or `status === 429`, the error banner (`role="alert"`) displays the main message alongside structured chips/metadata for **Model**, **Limit**, and **Retry in** with a live 1-second countdown (`retryAfterSeconds` ticking down to `0s` / "Ready to retry"). Satisfies REQ-007, GUD-002. | ✅ | 2026-12-31 |
| TASK-010 | Verify `TabbedSlideEditor.tsx`, `EditorPanel.tsx`, `QueuePage.tsx`, and `QueueJobDrawer.tsx` display the formatted `InstaApiError.message` / `job.errorMessage` cleanly (including model, limit, and retry-in) without truncation or layout overflow. Add unit tests in `carousel-maker-ui/tests/` for `extractErrorDetails` / `InstaApiError` `429` parsing and run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` in `carousel-maker-ui/`. Satisfies REQ-006, REQ-007, GUD-002. | ✅ | 2026-12-31 |

### Implementation Phase 4: Spec Sync & Verification

- GOAL-004: Keep project documentation in sync with the implemented API contract.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-011 | Update `docs/specs/automation_spec.md` to document the `429 Too Many Requests` (`AI_QUOTA_EXCEEDED`, `Retry-After`, `model`, `limit`, `retryIn`, `retryAfterSeconds`) contract for AI endpoints, and mark this plan `Completed` once verified. Satisfies CON-002. | ✅ | 2026-12-31 |

## 3. Alternatives

- **ALT-001**: Parse the raw Google GenAI error string solely in `carousel-maker-ui`. Not chosen because `insta-api` would still return HTTP `500`/`502`/`400` and persist raw multi-line Google URLs in `Job.errorMessage`, and `SecretRedactor` must run server-side.
- **ALT-002**: Automatically retry `429` requests on the backend for several minutes (e.g., `4m 12s`). Not chosen because synchronous HTTP requests (`?sync=true`, `/json`, `/slide-revisions`) would time out (90s frontend timeout) and daily Free Tier quotas (`limit: 20` requests/day) cannot be resolved by short backoff.
