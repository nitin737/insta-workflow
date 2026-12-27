# Review Checklist

Reviewer-facing checks distilled from recurring findings in `initiative-carousel-studio-v2` (E01–E04) and prior polish commits (`1664489`).

## `insta-api` (Java 21 / Spring Boot 4.1.0)

- **Offset ISO-8601 timestamps:** Accept timezone offsets (e.g., `+05:30`, `+00:00`) using `OffsetDateTime.parse(...).toInstant()` (or `.atZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime()` for `LocalDateTime` fields) rather than bare `Instant.parse(...)`.
- **Jackson 2 vs. Jackson 3:** Controllers/services parsing raw JSON via Jackson 2 `com.fasterxml.jackson.databind.ObjectMapper` should enable `DeserializationFeature.FAIL_ON_TRAILING_TOKENS`. Ensure new endpoints have at least one full-`WebApplicationContext` MockMvc test exercising Spring Boot `4.1.0`'s default Jackson 3 MVC converter pipeline, not only standalone setup.
- **JPA defaults on `NOT NULL` columns:** Guard entity default initializers with both `@PrePersist` and `@PreUpdate` (not `@PrePersist` alone).
- **Flyway & H2 parity:** Use standard SQL `TIMESTAMP WITH TIME ZONE` (never `TIMESTAMPTZ`, which H2 `MODE=PostgreSQL` rejects with `HY004`). Confirm additive columns preserve legacy defaults (`CAROUSEL`, `tenant_id`).
- **Docker env forwarding:** Any new variable added to `.env.example` for a containerized service must also be forwarded under that service's `environment:` block in `docker-compose.yml`.
- **Secret redaction proofs:** Verify redaction of `access_token=` on actual emitted artifacts — Logback `ListAppender` for logs **and** a capturing `SseEmitter` spy for SSE events — not only on log output.
- **Idempotency before credential resolution:** On publish retries, check persisted `instagramMediaId` short-circuit before resolving account credentials so already-published jobs do not flip to `PUBLISH_FAILED` when tokens expire.
- **Streaming uploads & pre-read size checks:** Outbound multipart video uploads must use `JdkClientHttpRequestFactory` (never `SimpleClientHttpRequestFactory` buffering 50 MB in heap); inbound upload handlers must check `file.getSize()` before calling `file.getBytes()`.
- **Partial-upload cleanup on all exceptions:** Best-effort storage cleanup (`deleteImage`/`deleteVideo`) must run in `IllegalArgumentException` catch blocks as well as `Exception`/5xx paths.
- **Tenant isolation & field-specific errors on derived jobs:** Endpoints loading a source `Job` (e.g., `/repurpose`) must check `Objects.equals(source.getTenantId(), effectiveTenantId)` and return `404` on mismatch (including `null` source tenant). Map shared-parser errors (e.g., `MediaFormat.parseOrDefault`) to the caller's field name (`targetFormat`, not `mediaFormat`).
- **Format/aspect rejection consistency:** Reject unsupported `aspectRatio` values on `CAROUSEL`/non-static formats instead of silently ignoring them.

## `carousel-maker-ui` (React 19 / Vite 8 / TypeScript 6)

- **Stacked modal keyboard handling:** Register `keydown` listeners in the capture phase (`true`) and call `event.stopPropagation()` on `Escape`/`Tab` so closing a child modal does not dismiss a parent modal underneath.
- **Account filter & optimistic cache hygiene:** Reset active `accountFilter` to `'ALL'` when the selected account disappears after load (e.g., after delete). Guard optimistic `setQueryData` prepends against active account filters (`backendAccountFilter` / `LEGACY`).
- **Browser credential boundary:** Never persist Instagram access tokens, app secrets, or encryption keys in `localStorage`, `sessionStorage`, `IndexedDB`, or Vite client bundles. Keep token fields ephemeral and clear on submit, cancel, close, and unmount.
- **Sub-minute timestamp diffing:** On `PATCH` forms, compare formatted inputs against the formatted original value so untouched sub-minute timestamps are omitted rather than rewritten.
- **Mode-switched `<form>` & persisted `<select>` values:** Bind `<form onSubmit>` to the active mode so pressing Enter triggers the right handler; guard `localStorage`-persisted `<select>` values against the fetched options list (`effectiveValue`); keep numeric inputs as clearable string drafts clamped on blur/submit.
- **Batch modal state & deep-link drawers:** Reset per-item `statuses` when request options change, render `[OK]` rows from persisted response fields (`createdJob.aspectRatio`) rather than live mutable controls, and ensure `?jobId=...` deep links open drawers even when the target falls outside the loaded list.

## `renderer` (React 18 / Tailwind 3 / `tsx`)

- **Single-frame template props:** Slide templates rendered in `'single'`/`'story'` mode must forward `slideNumber`, `totalSlides`, and `footerAction` instead of hardcoding carousel positions or `"Swipe →"`.
