# Resume API v2 Features & Changes

This document summarizes the high-level features, new endpoints, configuration properties, and security hardening added to `resume-api`.

## Summary of Changes

1. **Template Metadata & Fast HTML Preview**
   - Extended `TemplateInfo` with `thumbnailUrl`, `category`, `supportedEngines`, and `supportedThemeKeys`.
   - Added `GET /api/v1/templates/{id}` for single-template lookup.
   - Added `POST /api/v1/resumes/preview` (`text/html`) to render templates without PDF compilation.
   - Expanded `resume-schema.json` with optional `projects`, `languages`, `awards`, `publications`, `volunteer`, and `layout` fields.

2. **Saved-Resume CRUD, Versioning & Cloning**
   - Added `title`, `version`, `defaultTemplateId`, and `defaultTheme` columns to `ResumeData`.
   - Added `ResumeVersion` entity (`resume_versions` table) to snapshot previous payloads on every update/restore.
   - Added paginated listing (`GET /api/v1/resumes`), deletion (`DELETE /api/v1/resumes/{id}`), cloning (`POST /api/v1/resumes/{id}/clone`), version history (`GET /api/v1/resumes/{id}/versions`), and version restore (`POST /api/v1/resumes/{id}/versions/{version}/restore`).
   - Added HTTP `404` handling via `ResourceNotFoundException` when updating or deleting missing resumes.
   - Enabled optional `theme` overrides on `POST /api/v1/resumes/{id}/generate`.

3. **Tier-Aware Rate Limiting & Tenant API**
   - Consolidated duplicate rate limiting into `RateLimitFilter` with per-tier quotas (`free`, `pro`, `enterprise`).
   - Emits `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers and returns JSON `ErrorResponse` on HTTP `429`.
   - Removed redundant IP-based `RateLimitInterceptor` registration from `WebMvcConfig`.
   - Added `TenantController` with `GET /api/v1/tenant/me`, `POST /api/v1/tenant/api-key/rotate`, and `GET /api/v1/tenant/usage`.

4. **Persistent Async Jobs, Hardened Webhooks & Render Cache**
   - Added `GenerationJob` entity (`generation_jobs` table) with `PENDING → PROCESSING → COMPLETED/FAILED` lifecycle tracking and duration recording.
   - `POST /api/v1/resumes/generate-async` now returns `202 Accepted` with `{ jobId, status }`.
   - Added `JobController` (`GET /api/v1/jobs`, `GET /api/v1/jobs/{jobId}`).
   - Added `WebhookSecurityUtils` for SSRF validation (blocks loopback/private/link-local IPs by default) and HMAC-SHA256 payload signing (`X-Webhook-Signature: sha256=<hex>`).
   - Added bounded exponential-backoff webhook retries in `AsyncGenerationService`.
   - Added bounded LRU SHA-256 `RenderCacheService` integrated into `ResumeService.generatePdfSync`.

5. **Multi-Format Export & Deterministic ATS/JD Analysis**
   - Added `ResumeExportService` supporting `markdown`, `text` (ATS-friendly), and `jsonresume` formats via `POST /api/v1/resumes/export` and `GET /api/v1/resumes/{id}/export`.
   - Added `ResumeAnalysisService` providing ATS readiness scoring (`POST /api/v1/resumes/analyze/ats`, `GET /api/v1/resumes/{id}/analyze/ats`) and job-description keyword matching (`POST /api/v1/resumes/analyze/match`, `POST /api/v1/resumes/{id}/analyze/match`).

## Configuration Properties

Added to `resume-api/src/main/resources/application.yml`:

```yaml
resume:
  rate-limit:
    free: 10
    pro: 60
    enterprise: 300
  cache:
    max-entries: 100
  webhook:
    secret: ${WEBHOOK_SECRET:}
    max-retries: 3
    allow-private-addresses: false
```

## Automated Tests

Added unit tests under `resume-api/src/test/java/com/instaworkflow/resumeapi/`:
- `RateLimitFilterTest`
- `WebhookSecurityUtilsTest`
- `RenderCacheServiceTest`
- `ResumeExportServiceTest`
- `ResumeAnalysisServiceTest`
- `ResumeServiceTest`
