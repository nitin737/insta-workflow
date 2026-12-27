---
epic: epic-multi-account-publishing
date: 2026-12-27
verdict: accepted-with-open-items
criteria: declared
headless: false
---

# Retrospective — E02: Multi-Account Publishing & Brand Kit Routing

## Epic summary

- **Tickets (from `tickets.py status`):**
  - Story `1` (`story-flyway-encrypted-account-registry.md`): `status: built`, `state: review`, `risk: high` (`E02-REQ-01`..`05`, `INV-1`, `INV-2`, `INV-6`, `INV-7`).
  - Story `2` (`story-account-routed-publish-analytics.md`): `status: built`, `state: review`, `risk: medium` (`E02-REQ-06`..`10`, `INV-2`, `INV-4`..`7`).
  - Story `3` (`story-studio-account-manager-scoped-ui.md`): `status: built`, `state: review`, `risk: low` (`E02-REQ-11`..`14`, `INV-2`, `INV-3`, `INV-4`).
- **Pending tickets:** none (all 3 stories are `status: built`; ticket states remain `review` until `bmad-agent-po` closes the epic).
- **Automated verification recorded in result files:**
  - `insta-api`: `.\insta-api\gradlew.bat -p insta-api test` — 143 tests, 0 failures, 0 errors, 0 skipped (Flyway `V1`/`V2` + `ddl-auto=validate` on H2 `MODE=PostgreSQL`, AES-GCM crypto, `409`/`503` guards, 2-account isolation, Logback + `SseEmitter` redaction).
  - `carousel-maker-ui`: `node --test tests/*.test.ts` (189/189), `npx tsc --noEmit` (0), `npx oxlint` (0 errors, 1 warning: `react(only-export-components)` on `useInstagramAccounts`), `vite build` (785ms), bundle/source secret scan clean.
  - `docs/multi-account-setup.md`, `.env.example`, `docker-compose.yml` env forwarding, and `docs/specs/automation_spec.md` §3A/§3C/§3D updated.
- **Open `NOT VERIFIED` items against `Done when` / `OKR-2`:**
  - Pre-deploy live PostgreSQL/Supabase schema inspection (`pg_dump --schema-only` or `\dt+`) before running Flyway `V1`/`V2` with `baseline-on-migrate=true` (Story `1` high-risk open item / Arch Open Question #1).
  - Live Meta Graph API v25.0 2-account dry-run/publish check.
  - Live browser DevTools storage inspection after adding/rotating 2 accounts and rendered mobile (`<= 640px` / `390px`) layout check.
- **Primary sources checked:**
  - `epic-multi-account-publishing.md`, `.memlog.md`, `tickets/tickets.toml`, `arch-epic-multi-account-publishing.md`
  - `story-flyway-encrypted-account-registry-result.md`, `story-account-routed-publish-analytics-result.md`, `story-studio-account-manager-scoped-ui-result.md`
  - `insta-api/build.gradle`, `insta-api/src/test/resources/application.properties`, `V1__baseline_existing_schema.sql`, `V2__multi_account_publishing.sql`, `BrandKitController.java`, `DraftController.java`, `InstagramAccountController.java`, `InstagramAccountsContext.tsx`, `docker-compose.yml`, `carousel-maker-ui/package.json`, `carousel-maker-ui/.oxlintrc.json`, `.github/workflows/deploy-render.yml`, commit `1664489`

## Environment improvements

All approved items below were applied in the working tree (uncommitted):

1. **Automated checks (`carousel-maker-ui/package.json`) — applied:** Added `"test": "node --test tests/*.test.ts"` and `"typecheck": "tsc --noEmit"`.
2. **CI workflow (`.github/workflows/ci.yml`) — applied:** Added path-filtered CI jobs for `insta-api`, `carousel-maker-ui`, and `renderer`.
3. **Reviewer checklist (`REVIEW.md`) — applied:** Captured recurring E02 + `1664489` findings: offset ISO-8601 parsing (`OffsetDateTime.parse(...).toInstant()`), Jackson 2 `FAIL_ON_TRAILING_TOKENS` + full-WAC Jackson 3 tests, `docker-compose.yml` env forwarding, `@PrePersist`+`@PreUpdate` defaults, `SseEmitter` + Logback redaction proofs, idempotency check before credential resolution, capture-phase modal key handling, and filter/cache reset on delete or prepend.
4. **Service docs (`insta-api/AGENTS.md`) — applied:** Added `docs/multi-account-setup.md` pointer, Flyway/H2 `TIMESTAMP WITH TIME ZONE` (`HY004`) pitfall, and Jackson 2 vs. Spring Boot `4.1.0` Jackson 3 MVC converter note; bumped verified header to `2026-12-27 against 335d5be`.
5. **Service docs (`carousel-maker-ui/AGENTS.md`, `AGENTS.md`) — applied:** Added `typecheck`/`test` commands and noted `renderer` is commented out in `docker-compose.yml`.

## Optional code follow-ups (for `bmad-agent-dev`)

- `BrandKitController.java:326` and `DraftController.java:170` still call `Instant.parse(raw.trim())`, which rejects offset ISO-8601 timestamps like `+05:30` (same bug fixed in `InstagramAccountService` during Story `1`).
- Split `useInstagramAccounts` out of `carousel-maker-ui/src/context/InstagramAccountsContext.tsx:127` (or relax `.oxlintrc.json`) to clear the single `react(only-export-components)` warning, then consider `--deny-warnings` in `lint`.
- Inspect live PostgreSQL/Supabase schema (`pg_dump --schema-only` or `\dt+`) before deploying Flyway `V1`/`V2` with `baseline-on-migrate=true`.

## Verdict

`accepted-with-open-items` — All declared automated `Done when` criteria, redaction proofs, docs, and spec updates are satisfied across Stories `1`–`3` with zero `pending_tickets`, while live Postgres/Supabase schema parity, live Meta Graph API v25.0 2-account checks, and live browser DevTools/mobile smoke checks remain `NOT VERIFIED`. (Ticket states are intentionally left untouched for `bmad-agent-po`.)
