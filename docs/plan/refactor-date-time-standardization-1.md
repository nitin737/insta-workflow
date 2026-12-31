---
goal: Standardize date, time, and timezone formats across all services, databases, APIs, and UI
version: "1.0"
date_created: 2026-12-31
last_updated: 2026-12-31
owner: insta-workflow
status: Planned
tags: [refactor, architecture, migration, timezone, date-format]
---

# Introduction

![Status: Planned](https://img.shields.io/badge/status-Planned-blue)

Eliminate mixed date/time representations (`LocalDateTime` vs. `Instant`, `TIMESTAMP` vs. `TIMESTAMPTZ`, UTC vs. local `datetime-local` inputs, `DD-MM-YYYY` export names, and inconsistent parse/error handling) across `insta-api`, `auth-service`, `resume-api`, `carousel-maker-ui`, and Docker Compose by establishing one canonical contract: **UTC ISO-8601 (`Instant`, `...Z`) on the wire and `TIMESTAMPTZ` in PostgreSQL, browser-local wall-clock time at every UI input/display boundary, and `YYYY-MM-DD` for date-only keys and export filenames**.

## 1. Requirements & Constraints

- **REQ-001**: All persisted machine timestamps across `insta-api` (`jobs`, `post_insights`, `brand_kits`, `carousel_drafts`, `instagram_accounts`), `auth-service` (`tenants`, `api_keys`), and `resume-api` (`generation_jobs`, `resume_data`, `resume_versions`) shall use PostgreSQL `TIMESTAMP WITH TIME ZONE` (`TIMESTAMPTZ`) and Java `java.time.Instant`.
- **REQ-002**: All JSON API timestamp outputs across all Java services shall serialize as ISO-8601 UTC strings ending in `Z` (e.g., `2026-12-31T06:09:24Z` or millisecond/microsecond precision via Jackson `Instant` ISO serialization; `WRITE_DATES_AS_TIMESTAMPS` disabled).
- **REQ-003**: All JSON API timestamp inputs (`scheduledAt`, `targetDate`, `tokenExpiresAt`, `createdAt`, `updatedAt`) shall be parsed through a single shared helper accepting ISO-8601 strings with explicit offset (`Z` or `±HH:mm`) via `OffsetDateTime.parse(...).toInstant()`, returning `400 Bad Request` (`{"error": "..."}`) for malformed or offset-less strings.
- **REQ-004**: `GET /api/v1/carousels?from=&to=` shall accept either ISO-8601 instants/offsets (`Z` or `±HH:mm`) OR ISO date-only strings (`YYYY-MM-DD`) paired with an optional `tz` IANA zone query parameter (defaulting to `UTC`) to convert date-only boundaries into exact `[fromInstant, toInstant)` UTC ranges.
- **REQ-005**: Every `<input type="datetime-local">` in `carousel-maker-ui` (Publish modal, Queue reschedule/drawer, and Instagram Accounts add/edit/rotate modals) shall uniformly interpret user input in the **browser's local timezone**, converting to UTC ISO-8601 (`...Z`) on write and back to local `YYYY-MM-DDTHH:mm` on read.
- **REQ-006**: All user-facing timestamp displays in `carousel-maker-ui` shall render in the browser's local timezone with explicit timezone visibility where scheduling or expiry precision matters (no raw `.slice(0, 10)` on UTC strings and no offset-stripping regexes).
- **REQ-007**: Export filenames produced by `carousel-maker-ui/src/utils/exportCarousel.ts` (`getFormattedDate`) shall use sortable ISO date format `YYYY-MM-DD` (replacing `DD-MM-YYYY`).
- **REQ-008**: All scheduled tasks and container runtimes in `docker-compose.yml` shall explicitly set `TZ: UTC`, and time-dependent Java services shall inject `java.time.Clock` (`Clock.systemUTC()` bean) for deterministic testing.
- **CON-001**: Free-form human date fields inside `resume-api/src/main/resources/resume-schema.json` (`date`, `releaseDate` such as `"2020 - 2024"` or `"Jan 2023 – Present"`) are display text and are explicitly excluded from ISO-8601 conversion.
- **CON-002**: `video-renderer/src/app.js:302` (`Date.now()` TTL check) and client ID generators (`Date.now().toString(36)` in `brandKitStore.ts`, `draftStore.ts`, `slideBlockAdapter.ts`) use epoch milliseconds internally and require no wire-format changes.
- **CON-003**: `renderer` contains no date/time formatting and requires no code changes.
- **CON-004**: Existing PostgreSQL `TIMESTAMP` (without time zone) rows in `jobs`, `post_insights`, and `tenants` must be migrated without losing values, assuming UTC (matching the default Docker container timezone unless operator overrides during rollout).
- **CON-005**: `docs/specs/automation_spec.md` and `carousel-maker-ui/DESIGN.md` must be updated in sync with the implemented API and UI contracts before closing the refactor.
- **GUD-001**: Centralize parsing/formatting helpers—one `TimestampParser` in `insta-api` and one `src/utils/dateTime.ts` in `carousel-maker-ui`—so no controller, component, or store re-implements regex date parsing.
- **GUD-002**: Keep `resume-api` deployment caveat in mind: `.github/workflows/deploy-render.yml` runs `./gradlew build -x test`, so `resume-api` tests must be executed locally.
- **PAT-001**: Follow existing `insta-api` Flyway naming (`V5__...sql`) and `Clock.systemUTC()` injection pattern already used by `InstagramAccountService`, `InstagramCredentialResolver`, and `AccountExpiryMonitor`.

## 2. Implementation Steps

### Implementation Phase 1: Runtime Baseline & Database Migrations

- GOAL-001: Ensure all containers run in UTC and all PostgreSQL timestamp columns use `TIMESTAMPTZ`.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-001 | Add `TZ: UTC` to `insta-api`, `auth-service`, `resume-api`, and `postgres` services in `docker-compose.yml` (and document optional note in `.env.example` if needed; do not commit `.env`). Satisfies REQ-008. | | |
| TASK-002 | Add a `@Bean public Clock systemClock() { return Clock.systemUTC(); }` configuration class in `insta-api/src/main/java/com/instaworkflow/api/config/TimeConfig.java` (and verify `spring.jackson.serialization.write-dates-as-timestamps=false` or Spring Boot 4 / Jackson 3 equivalent in `application.yml`). Satisfies REQ-002, REQ-008. | | |
| TASK-003 | Create Flyway migration `insta-api/src/main/resources/db/migration/V5__standardize_timestamps_to_timestamptz.sql` converting `jobs.scheduled_at`, `jobs.created_at`, `jobs.updated_at`, and `post_insights.captured_at` via `ALTER TABLE ... ALTER COLUMN ... TYPE TIMESTAMPTZ USING <col> AT TIME ZONE 'UTC'`. Satisfies REQ-001, CON-004. | | |
| TASK-004 | Update `auth-service/src/main/resources/db/migration/migrate_legacy_tenants.sql` (or add idempotent alteration script `migrate_timestamps_to_timestamptz.sql`) so `tenants.updated_at` (and `created_at` / `api_keys` columns if non-`TIMESTAMPTZ`) use `TIMESTAMP WITH TIME ZONE`. Satisfies REQ-001, CON-004. | | |

### Implementation Phase 2: `insta-api` Backend Standardization

- GOAL-002: Replace all `LocalDateTime` entity/DTO/query usages in `insta-api` with `Instant` and centralize strict ISO-8601 parsing.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-005 | Create `insta-api/src/main/java/com/instaworkflow/api/util/TimestampParser.java` providing `parseOptionalInstant(String raw, String fieldName)`, `parseRequiredInstant(String raw, String fieldName)`, and `parseRangeBound(String raw, String fieldName, ZoneId dateZone)` (for `from`/`to` allowing `LocalDate` converted via `dateZone.atStartOfDay()` → `Instant`, or `OffsetDateTime` → `Instant`). Throw `IllegalArgumentException` with field name and accepted format examples on invalid/naive strings. Satisfies REQ-003, REQ-004, GUD-001. | | |
| TASK-006 | Convert `scheduledAt`, `createdAt`, and `updatedAt` in `insta-api/src/main/java/com/instaworkflow/api/entity/Job.java` and `capturedAt` in `insta-api/src/main/java/com/instaworkflow/api/entity/PostInsight.java` from `LocalDateTime` to `Instant`. Satisfies REQ-001. | | |
| TASK-007 | Update `insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java` queries (`findReadyToPublish` and all four `find*InRange` methods) to accept `Instant` parameters instead of `LocalDateTime`. Satisfies REQ-001, REQ-004. | | |
| TASK-008 | Inject `Clock` into `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java` and replace `LocalDateTime.now()` with `Instant.now(clock)` when calling `findReadyToPublish`. Satisfies REQ-008, PAT-001. | | |
| TASK-009 | Update `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`: accept optional `tz` query param (default `"UTC"`, validate via `ZoneId.of`, return `400` on invalid zone) on `GET /api/v1/carousels`, delegate `from`/`to` to `TimestampParser.parseRangeBound`, change `ApprovalRequest.scheduledAt`, `CarouselResponse.scheduledAt`, and `CarouselResponse.createdAt` to `Instant` (with `ApprovalRequest` parsed/validated via `TimestampParser` or Jackson `OffsetDateTime`/`Instant` returning `400` on naive strings). Satisfies REQ-002, REQ-003, REQ-004. | | |
| TASK-010 | Update `insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java`: replace `LocalDateTime` with `Instant` in `listJobsInRange` and `approveJob`; replace `parseStrictScheduledAt` and `parseTargetDate` with `TimestampParser.parseOptionalInstant` so `/carousels`, `/upload`, `/approve`, and `/repurpose` all enforce the same offset-required ISO-8601 contract (no silent `null` swallowing on bad `targetDate`). Satisfies REQ-003, GUD-001. | | |
| TASK-011 | Refactor `BrandKitController.java`, `DraftController.java`, and `InstagramAccountService.java` to call `TimestampParser.parseOptionalInstant` / `parseRequiredInstant`. Preserve blank/omitted fallback to `existing`/`Instant.now(clock)` in `BrandKitController` and `DraftController`, but return `400 Bad Request` on non-blank unparseable/naive timestamps. Update `GitHubMetadataService.java` lines 131 and 165 to `LocalDate.now(clock).minusDays(14).toString()`. Satisfies REQ-003, REQ-008, GUD-001. | | |

### Implementation Phase 3: `auth-service` & `resume-api` Alignment

- GOAL-003: Align `resume-api` metadata timestamps with `auth-service` and `insta-api` on `Instant`.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-012 | Add `TZ`-safe UTC `Clock` (or `Instant.now()`) and convert `createdAt`, `updatedAt`, and `completedAt` from `LocalDateTime` to `Instant` across `resume-api/src/main/java/com/instaworkflow/resumeapi/model/` (`GenerationJob.java`, `ResumeData.java`, `ResumeVersion.java`, `JobStatusResponse.java`, `ResumeSummary.java`, `ResumeVersionInfo.java`) and `resume-api/src/main/java/com/instaworkflow/resumeapi/service/AsyncGenerationService.java`. Add an idempotent SQL note/script in `resume-api/src/main/resources/` if deploying against an existing database. Leave `resume-schema.json` human-readable `date`/`releaseDate` strings untouched per CON-001. Satisfies REQ-001, REQ-002. | | |
| TASK-013 | Verify `auth-service` entities (`ApiKey`, `Tenant`), controllers (`AdminTenantController`, `TenantSelfServiceController`, `GlobalExceptionHandler`), and `TokenService` serialize `Instant` as ISO-8601 `...Z` strings (no changes expected beyond `TASK-004` SQL fix unless Jackson config overrides defaults). Satisfies REQ-001, REQ-002. | | |

### Implementation Phase 4: `carousel-maker-ui` Standardization

- GOAL-004: Unify all browser-local `datetime-local` conversions, human displays, calendar ranges, and export filenames via one utility module.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-014 | Create `carousel-maker-ui/src/utils/dateTime.ts` with pure, timezone-safe helpers: `isoToDatetimeLocal(iso)` (converts UTC ISO → browser-local `YYYY-MM-DDTHH:mm`), `datetimeLocalToUtcIso(raw)` (validates calendar date and converts browser-local `YYYY-MM-DDTHH:mm[:ss]` → UTC `...Z`), `formatLocalDateTime(iso, opts)` (local display with optional short timezone name), `formatLocalDate(iso)`, `getBrowserTimeZone()` (`Intl.DateTimeFormat().resolvedOptions().timeZone`), and `toIsoDateKey(date)` (`YYYY-MM-DD` local date). Satisfies REQ-005, REQ-006, GUD-001. | | |
| TASK-015 | Refactor `carousel-maker-ui/src/utils/queueHelpers.ts`: delegate `normalizeScheduledAtInput` → `datetimeLocalToUtcIso`, `toDatetimeLocalValue` → `isoToDatetimeLocal`, `formatScheduledAt` → `formatLocalDateTime` (with local timezone label or tooltip), `extractJobDateKey` → parse instant and convert to browser-local `YYYY-MM-DD` (avoiding raw UTC prefix mismatch for dates near midnight), and `extractJobTimeLabel` → handle offset/UTC strings cleanly. Delete duplicate `DISPLAY_LOCAL_DATETIME_RE` / `DISPLAY_OFFSET_DATETIME_RE` logic. Satisfies REQ-005, REQ-006. | | |
| TASK-016 | Refactor `carousel-maker-ui/src/utils/instagramAccountHelpers.ts` (`toIsoDatetimeInput` → `isoToDatetimeLocal`, `parseDatetimeInputToIso` → `datetimeLocalToUtcIso` removing the `'Z'` append on naive `datetime-local` values) and update `carousel-maker-ui/src/components/InstagramAccountsModal.tsx:773-775` to display `formatLocalDateTime` / `formatLocalDate` instead of `.slice(0, 10)`, labeling `datetime-local` fields with local timezone hint from `getBrowserTimeZone()`. Satisfies REQ-005, REQ-006. | | |
| TASK-017 | Update `carousel-maker-ui/src/services/instaApi.ts` to pass `&tz=${encodeURIComponent(getBrowserTimeZone())}` on `GET /api/v1/carousels?from=&to=` range requests and send UTC ISO-8601 `...Z` strings for `scheduledAt` / `targetDate` / `tokenExpiresAt`. Update `DraftLibraryBar.tsx` to reuse `formatLocalDateTime` from `dateTime.ts`, and update `PublishToInstagramAction.tsx` / `QueueJobDrawer.tsx` / `QueuePage.tsx` labels to show the active browser timezone beside `datetime-local` inputs. Satisfies REQ-004, REQ-005, REQ-006. | | |
| TASK-018 | Update `getFormattedDate` in `carousel-maker-ui/src/utils/exportCarousel.ts:28-33` to return `${year}-${month}-${day}` (`YYYY-MM-DD`) instead of `${day}-${month}-${year}`. Satisfies REQ-007. | | |

### Implementation Phase 5: Tests, Spec Sync & Verification

- GOAL-005: Update all affected tests, synchronize specifications, and verify every service builds and passes cleanly offline.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-019 | Update `insta-api` unit/MockMvc tests for `Instant` / UTC ISO-8601 and strict `400` validation: `GenerationCalendarRangeTests.java`, `GenerationPublishEndpointsTests.java`, `GenerationUploadEndpointTests.java`, `FormatAwarePublishAndRepurposeTests.java`, `PublishingAndUploadBoundaryE2eTests.java`, `ReelsApiStorageAndPublishTests.java`, `MultiAccountRoutingTests.java`, `MultiAccountPublishingIsolationTests.java`, `PipelineFeatureTests.java`, `InstagramAccountControllerTests.java`, `InstagramPublisherServiceTests.java`, and `WorkspaceSyncControllerTests.java` (lines 321-355 now asserting `400` on `"not-a-date"`). Add explicit DST/offset boundary cases (e.g., `+05:30` and `-04:00`). Satisfies REQ-001..REQ-004. | | |
| TASK-020 | Update `carousel-maker-ui` tests (`calendarQueue.test.ts`, `queueHelpers.test.ts`, `multiAccount.test.ts`, `staticFormatsRepurpose.test.ts`, `uploadCarousel.test.ts`, `reelsStudio.test.ts`, `jobPipelineSse.test.ts`, plus `exportCarousel` test if present) and add `tests/dateTime.test.ts` covering UTC↔local round-trips, midnight date-key rollover, invalid calendar dates (e.g. Feb 30), and `YYYY-MM-DD` export filenames. Satisfies REQ-005..REQ-007. | | |
| TASK-021 | Update `resume-api` tests if any assert `LocalDateTime` types/formats and verify `auth-service` tests pass. Run local verification across all changed services: `insta-api` `.\gradlew.bat fastTest --offline`, `auth-service` `.\gradlew.bat test --offline`, `resume-api` `.\gradlew.bat test --offline`, `carousel-maker-ui` `npm test && npm run lint && npm run typecheck && npm run build`. Satisfies GUD-002. | | |
| TASK-022 | Update `docs/specs/automation_spec.md` (lines 72, 75, 76, 78, 167, 179) and `carousel-maker-ui/DESIGN.md` to document UTC ISO-8601 (`Instant` / `TIMESTAMPTZ`) wire contracts, `tz` query parameter on `GET /api/v1/carousels`, browser-local `datetime-local` semantics, and `YYYY-MM-DD` export filenames. Satisfies CON-005. | | |

## 3. Alternatives

- **ALT-001**: Keep `LocalDateTime` for `scheduledAt` and only set `TZ=Asia/Kolkata` in Docker Compose. Rejected because it breaks multi-region users/browsers, hides DST transitions, and leaves `insta-api` split between `LocalDateTime` and `Instant`.
- **ALT-002**: Keep `BrandKitController` and `DraftController` silently falling back to `Instant.now()` on invalid strings. Rejected because silent coercion masks client serialization bugs and diverges from `InstagramAccountService` and `GenerationController`.
- **ALT-003**: Introduce a third-party date library (`date-fns`, `dayjs`, or `luxon`). Rejected because native `Date`, `Intl.DateTimeFormat`, and `java.time` cover every required conversion with zero extra bundle or dependency overhead.
- **ALT-004**: Force UTC input in all `datetime-local` pickers (the current `InstagramAccountsModal` behavior). Rejected because native `<input type="datetime-local">` has no timezone suffix and users expect wall-clock local time when scheduling posts or reading expiry dates.

## 4. Dependencies

- **DEP-001**: Coordinated deployment of `insta-api` (`V5` migration + Phase 2 API) and `carousel-maker-ui` (Phase 4 UI) together, because `scheduledAt` switches from offset-less strings to explicit ISO-8601 UTC (`...Z`).
- **DEP-002**: JDK 21 installed locally for Gradle builds/tests across `insta-api`, `auth-service`, and `resume-api`.
- **DEP-003**: Node.js matching `carousel-maker-ui` toolchain for `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`.
- **DEP-004**: Database backup or verification of assumed timezone for existing `jobs.scheduled_at` / `created_at` rows prior to executing `V5__standardize_timestamps_to_timestamptz.sql` in production.

## 5. Files

- **FILE-001**: `docker-compose.yml` — add `TZ: UTC` across Java services and `postgres`.
- **FILE-002**: `insta-api/src/main/java/com/instaworkflow/api/config/TimeConfig.java` (new) — `Clock.systemUTC()` bean.
- **FILE-003**: `insta-api/src/main/java/com/instaworkflow/api/util/TimestampParser.java` (new) — shared strict ISO-8601 instant and range-bound parser.
- **FILE-004**: `insta-api/src/main/resources/db/migration/V5__standardize_timestamps_to_timestamptz.sql` (new) — convert `jobs` and `post_insights` columns to `TIMESTAMPTZ`.
- **FILE-005**: `insta-api/src/main/java/com/instaworkflow/api/entity/Job.java` & `PostInsight.java` — `LocalDateTime` → `Instant`.
- **FILE-006**: `insta-api/src/main/java/com/instaworkflow/api/repository/JobRepository.java` — `Instant` range and readiness query params.
- **FILE-007**: `insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java`, `GenerationService.java`, `GitHubMetadataService.java`, `InstagramAccountService.java`.
- **FILE-008**: `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`, `BrandKitController.java`, `DraftController.java`.
- **FILE-009**: `auth-service/src/main/resources/db/migration/migrate_legacy_tenants.sql` — `TIMESTAMP` → `TIMESTAMP WITH TIME ZONE`.
- **FILE-010**: `resume-api/src/main/java/com/instaworkflow/resumeapi/model/` (`GenerationJob.java`, `ResumeData.java`, `ResumeVersion.java`, `JobStatusResponse.java`, `ResumeSummary.java`, `ResumeVersionInfo.java`) & `service/AsyncGenerationService.java`.
- **FILE-011**: `carousel-maker-ui/src/utils/dateTime.ts` (new) — centralized browser-local ↔ UTC ISO-8601 helpers.
- **FILE-012**: `carousel-maker-ui/src/utils/queueHelpers.ts`, `instagramAccountHelpers.ts`, `exportCarousel.ts`, `src/services/instaApi.ts`, `src/components/DraftLibraryBar.tsx`, `InstagramAccountsModal.tsx`, `PublishToInstagramAction.tsx`, `QueueJobDrawer.tsx`, `src/pages/QueuePage.tsx`.
- **FILE-013**: `docs/specs/automation_spec.md` & `carousel-maker-ui/DESIGN.md`.

## 6. Testing

- **TEST-001**: `insta-api` unit & full-`WebApplicationContext` MockMvc tests verifying `POST /carousels`, `/upload`, `/approve`, and `/repurpose` accept `Z` and `±HH:mm`, serialize `...Z`, and reject naive/malformed timestamps with `400 {"error": "..."}`.
- **TEST-002**: `GenerationCalendarRangeTests` verifying `GET /api/v1/carousels?from=2026-12-31&to=2027-01-01&tz=Asia/Kolkata` resolves the exact UTC window `[2026-12-30T18:30:00Z, 2026-12-31T18:30:00Z)` and returns `400` on invalid `tz`.
- **TEST-003**: `BrandKitController` and `DraftController` (`WorkspaceSyncControllerTests`) verifying omitted/blank timestamps preserve existing/now fallback while malformed non-blank strings return `400`.
- **TEST-004**: `PublisherScheduler` test with injected fixed `Clock` proving UTC comparison matches `scheduledAt` stored from a `+05:30` client offset.
- **TEST-005**: `carousel-maker-ui/tests/dateTime.test.ts` verifying `datetimeLocalToUtcIso` ↔ `isoToDatetimeLocal` round-trip, invalid calendar date rejection, and `formatLocalDateTime` timezone output.
- **TEST-006**: Updated `queueHelpers.test.ts`, `calendarQueue.test.ts`, and `multiAccount.test.ts` verifying consistent local semantics across both Queue and Instagram Accounts modals, plus `YYYY-MM-DD` output from `exportCarousel.getFormattedDate`.
- **TEST-007**: `resume-api` and `auth-service` test suites passing locally with `Instant` ISO-8601 JSON serialization verified.
- **TEST-008**: Manual/live smoke check (optional after Phase 4): schedule a post in `carousel-maker-ui`, confirm `insta-api` stores UTC `Z` matching browser wall-clock time, confirm Queue calendar places the job on the browser-local day, and verify token expiry displays identically in local time.

## 7. Risks & Assumptions

- **RISK-001**: Existing production/local rows in `jobs.scheduled_at` entered from a non-UTC browser before this fix were saved as naive wall-clock values without offset; converting them `AT TIME ZONE 'UTC'` preserves existing container runtime behavior (which also ran in UTC) but could shift records if a host JVM previously ran in another zone. Mitigation: verify active DB/JVM timezone before running `V5` migration.
- **RISK-002**: Breaking API change for external scripts/clients sending offset-less `scheduledAt` strings to `insta-api` after Phase 2. Mitigation: return clear `400` error messages citing ISO-8601 offset example (`2026-12-31T09:00:00+05:30` or `2026-12-31T03:30:00Z`) and deploy UI + API together.
- **RISK-003**: Spring Boot `4.1.0` (`insta-api`) uses Jackson 3, which differs in configuration keys/defaults from Spring Boot `3.3.0` (`auth-service`, `resume-api`). Mitigation: verify serialized JSON format via full-`WebApplicationContext` MockMvc tests in both Spring Boot versions.
- **ASSUMPTION-001**: No external consumers rely on `exportCarousel.ts` filenames using `DD-MM-YYYY`.
- **ASSUMPTION-002**: `carousel-maker-ui` users want all `datetime-local` inputs interpreted in their browser's local timezone rather than raw UTC.
- **ASSUMPTION-003**: `resume-api` database deployments are currently managed with Hibernate `ddl-auto: update`; verify existing column types before switching `GenerationJob`/`ResumeData`/`ResumeVersion` to `Instant` in production.

## 8. Related Specifications / Further Reading

- [automation_spec.md](file:///C:/Users/nitin/Desktop/dev/insta-workflow/docs/specs/automation_spec.md)
- [V1__baseline_existing_schema.sql](file:///C:/Users/nitin/Desktop/dev/insta-workflow/insta-api/src/main/resources/db/migration/V1__baseline_existing_schema.sql)
- [migrate_legacy_tenants.sql](file:///C:/Users/nitin/Desktop/dev/insta-workflow/auth-service/src/main/resources/db/migration/migrate_legacy_tenants.sql)
- [queueHelpers.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/utils/queueHelpers.ts)
- [instagramAccountHelpers.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/utils/instagramAccountHelpers.ts)
- [exportCarousel.ts](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/src/utils/exportCarousel.ts)
- [DESIGN.md](file:///C:/Users/nitin/Desktop/dev/insta-workflow/carousel-maker-ui/DESIGN.md)
