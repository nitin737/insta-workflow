---
goal: Resume API v2 Feature Expansion Implementation Plan
version: 2.0
date_created: 2026-12-23
last_updated: 2026-12-23
owner: Antigravity
status: 'Completed'
tags: feature, architecture, api, security, analytics
---

# Introduction

![Status: Completed](https://img.shields.io/badge/status-Completed-brightgreen)

This plan implements the full set of recommended `resume-api` enhancements across six phases: template metadata and HTML preview, complete saved-resume CRUD with versioning and cloning, tier-aware rate limiting with tenant key rotation, persistent async job tracking with hardened webhooks and render caching, multi-format export plus ATS/JD analysis, and comprehensive automated tests and documentation.

## 1. Requirements & Constraints

- **REQ-001**: `GET /api/v1/templates` and `GET /api/v1/templates/{id}` must return template metadata including `thumbnailUrl`, `supportedEngines`, `supportedThemeKeys`, and `category`.
- **REQ-002**: `POST /api/v1/resumes/preview` must return fast rendered HTML (`text/html`) without invoking PDF compilation.
- **REQ-003**: `resume-schema.json` must support optional `projects`, `languages`, `awards`, `publications`, `volunteer`, and `layout` fields without breaking existing payloads.
- **REQ-004**: Saved resumes must support paginated listing (`GET /api/v1/resumes`), deletion (`DELETE /api/v1/resumes/{id}`), cloning (`POST /api/v1/resumes/{id}/clone`), version history (`GET /api/v1/resumes/{id}/versions`), version restore (`POST /api/v1/resumes/{id}/versions/{version}/restore`), and HTTP `404` when updating or deleting a nonexistent/unauthorized resume.
- **REQ-005**: `POST /api/v1/resumes/{id}/generate` must accept optional `theme` overrides instead of forcing an empty map.
- **REQ-006**: `RateLimitFilter` must enforce per-tier limits based on `Tenant.tier` (`free`, `pro`, `enterprise`), emit `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers, and return a JSON `ErrorResponse` on HTTP `429`.
- **REQ-007**: Tenant endpoints under `/api/v1/tenant` must allow retrieving tenant info (`GET /me`), rotating API keys (`POST /api-key/rotate`), and viewing usage stats (`GET /usage`).
- **REQ-008**: `POST /api/v1/resumes/generate-async` must persist a `GenerationJob`, return `202 Accepted` with `{ jobId, status }`, expose `GET /api/v1/jobs` and `GET /api/v1/jobs/{jobId}`, and dispatch webhooks with bounded retry and HMAC-SHA256 signing.
- **REQ-009**: `RenderCacheService` must cache generated PDF bytes keyed by SHA-256 of `(templateId, engine, theme, data)`.
- **REQ-010**: Export endpoints must convert resume JSON to `markdown`, `text` (ATS-friendly), and `jsonresume` formats.
- **REQ-011**: Analysis endpoints must compute deterministic ATS readiness scores and job-description keyword match reports without requiring external AI API keys.
- **SEC-001**: Async webhook dispatch must validate `webhookUrl` to allow only `http`/`https` schemes and block loopback, private, and link-local IP addresses by default (configurable for test environments).
- **SEC-002**: Webhook payloads must include an `X-Webhook-Signature` header (`sha256=<hex>`) when a webhook signing secret is configured.
- **SEC-003**: Raw API keys must never be stored; only SHA-256 hashes are persisted, and rotated keys are returned exactly once.
- **CON-001**: Maintain Java 21, Spring Boot 3.3.0, and existing Gradle dependencies without adding paid or external SaaS requirements.
- **CON-002**: Keep all new entity fields nullable or defaulted for backward compatibility with existing PostgreSQL rows.
- **GUD-001**: Follow existing package structure under `com.instaworkflow.resumeapi` and return `ErrorResponse` from `GlobalExceptionHandler`.
- **PAT-001**: Use constructor injection, Java records for DTOs, and strategy/service separation matching `ResumeRendererStrategy`.

## 2. Implementation Steps

### Implementation Phase 1: Template Metadata, Schema Enrichment & HTML Preview

- GOAL-001: Enrich template discovery, expand the optional JSON schema, and expose fast HTML preview rendering.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-001 | Extend `TemplateInfo` record with `thumbnailUrl`, `supportedEngines`, `supportedThemeKeys`, and `category` (with backward-compatible constructor) and update `corporate/metadata.json` and `modern/metadata.json` | ✅ | 2026-12-23 |
| TASK-002 | Add `getTemplate(String templateId)` and `exists(String templateId)` to `TemplateProvider` and `ClasspathTemplateProvider`, plus `GET /api/v1/templates/{id}` in `TemplateController` | ✅ | 2026-12-23 |
| TASK-003 | Extend `resume-schema.json` with optional `projects`, `languages`, `awards`, `publications`, `volunteer`, and `layout` properties | ✅ | 2026-12-23 |
| TASK-004 | Add `renderHtml(String templateId, JsonNode data, Map<String, String> theme)` to `ResumeRendererStrategy`, implement in `HtmlRendererStrategy` and `LatexRendererStrategy`, add `ResumeService.renderHtmlPreview`, and expose `POST /api/v1/resumes/preview` in `ResumeController` | ✅ | 2026-12-23 |

### Implementation Phase 2: Saved-Resume CRUD, Versioning & Cloning

- GOAL-002: Complete the saved-resume lifecycle with pagination, deletion, version snapshots, cloning, theme overrides, and proper 404 handling.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-005 | Add `title`, `version`, `defaultTemplateId`, and `defaultTheme` to `ResumeData`, create `ResumeVersion` entity and `ResumeVersionRepository`, and add paginated/delete queries to `ResumeDataRepository` | ✅ | 2026-12-23 |
| TASK-006 | Add `ResourceNotFoundException` mapped to HTTP `404` in `GlobalExceptionHandler` and DTOs `ResumeSummary`, `ResumeVersionInfo`, `SaveResumeRequest`, and `GenerateFromSavedRequest` | ✅ | 2026-12-23 |
| TASK-007 | Update `ResumeService` with `listResumes`, `deleteResumeData`, `cloneResume`, `listVersions`, `restoreVersion`, version snapshotting on update, and `404` on missing update/delete | ✅ | 2026-12-23 |
| TASK-008 | Update `ResumeController` with `GET /api/v1/resumes`, `DELETE /api/v1/resumes/{id}`, `POST /api/v1/resumes/{id}/clone`, `GET /api/v1/resumes/{id}/versions`, `POST /api/v1/resumes/{id}/versions/{version}/restore`, and optional `theme` overrides on `POST /api/v1/resumes/{id}/generate` | ✅ | 2026-12-23 |

### Implementation Phase 3: Tier-Aware Rate Limiting, Tenant Key Rotation & Usage API

- GOAL-003: Consolidate rate limiting into tier-aware tenant enforcement and expose tenant self-service endpoints.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-009 | Consolidate rate limiting in `RateLimitFilter` with configurable per-tier quotas (`free`, `pro`, `enterprise`), `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers, and JSON `ErrorResponse` on HTTP `429`; disable duplicate IP interceptor registration in `WebMvcConfig` | ✅ | 2026-12-23 |
| TASK-010 | Update `SecurityConfig` to allow public `GET /api/v1/templates/**` and require authentication for `/api/v1/tenant/**` and `/api/v1/jobs/**` | ✅ | 2026-12-23 |
| TASK-011 | Create `TenantService` and `TenantController` with `GET /api/v1/tenant/me`, `POST /api/v1/tenant/api-key/rotate`, and `GET /api/v1/tenant/usage` | ✅ | 2026-12-23 |

### Implementation Phase 4: Async Job Tracking, Webhook Hardening & Render Caching

- GOAL-004: Replace fire-and-forget async processing with persistent jobs, SSRF-safe signed webhooks, retries, and content-addressable PDF caching.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-012 | Create `GenerationJobStatus` enum, `GenerationJob` entity, `GenerationJobRepository`, and `AsyncJobResponse` / `JobStatusResponse` DTOs | ✅ | 2026-12-23 |
| TASK-013 | Create `WebhookSecurityUtils` for SSRF URL validation and HMAC-SHA256 signing | ✅ | 2026-12-23 |
| TASK-014 | Refactor `AsyncGenerationService` to persist job state transitions, record duration/errors, sign webhooks, retry with exponential backoff, and return `jobId` from `POST /api/v1/resumes/generate-async`; add `JobController` (`GET /api/v1/jobs`, `GET /api/v1/jobs/{jobId}`) | ✅ | 2026-12-23 |
| TASK-015 | Create `RenderCacheService` (bounded LRU SHA-256 cache) and integrate it into `ResumeService.generatePdf` | ✅ | 2026-12-23 |

### Implementation Phase 5: Multi-Format Export, ATS Analyzer & JD Keyword Matcher

- GOAL-005: Provide value-add resume export formats and deterministic ATS/JD analysis without external API dependencies.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-016 | Create `ResumeExportService` supporting `markdown`, `text` (ATS plain text), and `jsonresume` formats, and expose `POST /api/v1/resumes/export` and `GET /api/v1/resumes/{id}/export` | ✅ | 2026-12-23 |
| TASK-017 | Create `ResumeAnalysisService` with deterministic ATS readiness scoring and JD keyword matching, plus DTOs and endpoints under `/api/v1/resumes/analyze/**` and `/api/v1/resumes/{id}/analyze/**` | ✅ | 2026-12-23 |

### Implementation Phase 6: Tests, Documentation & Verification

- GOAL-006: Verify all new services, filters, and controllers with automated tests and document the feature set.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-018 | Add unit tests: `RateLimitFilterTest`, `WebhookSecurityUtilsTest`, `RenderCacheServiceTest`, `ResumeExportServiceTest`, `ResumeAnalysisServiceTest`, and `ResumeServiceTest` | ✅ | 2026-12-23 |
| TASK-019 | Run `./gradlew test` in `resume-api` and resolve any compile or test failures | ✅ | 2026-12-23 |
| TASK-020 | Create `docs/resume-api-v2-features.md` documenting all new endpoints, configuration properties, and high-level changes, and update this plan's status to `Completed` | ✅ | 2026-12-23 |

## 3. Alternatives

- **ALT-001**: External LLM calls for ATS scoring and JD keyword matching. Rejected for this phase because deterministic scoring works offline without API keys, avoids latency/cost, and can later be augmented with Gemini.
- **ALT-002**: Redis-backed Bucket4j and render cache. Deferred in favor of bounded in-memory caches to keep local/single-node deployments dependency-free; interfaces allow swapping to Redis later.
- **ALT-003**: External S3/Cloudinary storage for async PDFs. Deferred until object storage credentials are wired into `resume-api`.

## 4. Dependencies

- **DEP-001**: Java 21 toolchain (installed).
- **DEP-002**: Spring Boot 3.3.0 (`web`, `data-jpa`, `security`, `webflux`, `thymeleaf`, `validation`, `test`).
- **DEP-003**: Bucket4j `8.10.1` for rate limiting (already in `resume-api/build.gradle`).
- **DEP-004**: Everit JSON Schema `1.14.4` for payload validation (already in `resume-api/build.gradle`).

## 5. Files

- **FILE-001**: `resume-api/src/main/resources/resume-schema.json`
- **FILE-002**: `resume-api/src/main/resources/templates/corporate/metadata.json`
- **FILE-003**: `resume-api/src/main/resources/templates/modern/metadata.json`
- **FILE-004**: `resume-api/src/main/java/com/instaworkflow/resumeapi/model/TemplateInfo.java`
- **FILE-005**: `resume-api/src/main/java/com/instaworkflow/resumeapi/template/TemplateProvider.java`
- **FILE-006**: `resume-api/src/main/java/com/instaworkflow/resumeapi/template/ClasspathTemplateProvider.java`
- **FILE-007**: `resume-api/src/main/java/com/instaworkflow/resumeapi/controller/TemplateController.java`
- **FILE-008**: `resume-api/src/main/java/com/instaworkflow/resumeapi/controller/ResumeController.java`
- **FILE-009**: `resume-api/src/main/java/com/instaworkflow/resumeapi/controller/TenantController.java`
- **FILE-010**: `resume-api/src/main/java/com/instaworkflow/resumeapi/controller/JobController.java`
- **FILE-011**: `resume-api/src/main/java/com/instaworkflow/resumeapi/controller/GlobalExceptionHandler.java`
- **FILE-012**: `resume-api/src/main/java/com/instaworkflow/resumeapi/service/ResumeService.java`
- **FILE-013**: `resume-api/src/main/java/com/instaworkflow/resumeapi/service/AsyncGenerationService.java`
- **FILE-014**: `resume-api/src/main/java/com/instaworkflow/resumeapi/service/TenantService.java`
- **FILE-015**: `resume-api/src/main/java/com/instaworkflow/resumeapi/service/RenderCacheService.java`
- **FILE-016**: `resume-api/src/main/java/com/instaworkflow/resumeapi/service/ResumeExportService.java`
- **FILE-017**: `resume-api/src/main/java/com/instaworkflow/resumeapi/service/ResumeAnalysisService.java`
- **FILE-018**: `resume-api/src/main/java/com/instaworkflow/resumeapi/security/RateLimitFilter.java`
- **FILE-019**: `resume-api/src/main/java/com/instaworkflow/resumeapi/security/WebhookSecurityUtils.java`
- **FILE-020**: `resume-api/src/main/java/com/instaworkflow/resumeapi/config/SecurityConfig.java`
- **FILE-021**: `resume-api/src/main/java/com/instaworkflow/resumeapi/config/WebMvcConfig.java`
- **FILE-022**: `resume-api/src/main/java/com/instaworkflow/resumeapi/model/ResumeData.java`
- **FILE-023**: `resume-api/src/main/java/com/instaworkflow/resumeapi/model/ResumeVersion.java`
- **FILE-024**: `resume-api/src/main/java/com/instaworkflow/resumeapi/model/GenerationJob.java`
- **FILE-025**: `resume-api/src/main/resources/application.yml`
- **FILE-026**: `docs/resume-api-v2-features.md`

## 6. Testing

- **TEST-001**: `RateLimitFilterTest` verifies per-tier limits, rate-limit headers, and HTTP `429` JSON response.
- **TEST-002**: `WebhookSecurityUtilsTest` verifies SSRF blocking for loopback/private IPs and HMAC-SHA256 signature correctness.
- **TEST-003**: `RenderCacheServiceTest` verifies cache hit/miss, key determinism across map key order, and eviction.
- **TEST-004**: `ResumeExportServiceTest` verifies Markdown, plain text, and JSON Resume conversions.
- **TEST-005**: `ResumeAnalysisServiceTest` verifies ATS readiness scoring and JD keyword matching.
- **TEST-006**: `ResumeServiceTest` verifies CRUD, 404 on missing update/delete, version snapshotting, cloning, theme pass-through, and HTML preview.

## 7. Risks & Assumptions

- **RISK-001**: `pdflatex` may not be installed in all dev/CI environments. Mitigation: Unit tests mock `ResumeRendererStrategy` / `PdfRenderer` and verify service orchestration without invoking `pdflatex`.
- **RISK-002**: In-memory rate limit buckets and render cache do not synchronize across multiple replicas. Mitigation: Keep cache/limiter encapsulated in dedicated beans for future Redis swap.
- **ASSUMPTION-001**: Existing PostgreSQL tables use `spring.jpa.hibernate.ddl-auto=update`, so adding nullable/defaulted columns and new tables (`resume_versions`, `generation_jobs`) applies seamlessly.

## 8. Related Specifications / Further Reading

- [resume_api_mvp_plan.md](file:///home/antigravity/nitin737/insta-workflow/docs/specs/resume_api_mvp_plan.md)
- [feature-resume-api-mvp-1.md](file:///home/antigravity/nitin737/insta-workflow/docs/plan/feature-resume-api-mvp-1.md)
