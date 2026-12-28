---
title: "Persist AI Reel projects, snapshots, jobs, stages, and authorization"
ticket: 1
status: built
baseline_revision: "52c9bc442e94badf74fe5385e1b8b5109205ff5d"
interactive: true
review: "medium"
---

## Summary

Added dedicated AI Reel project, approval snapshot, job, and stage persistence for `insta-api`, tenant 1, and existing account/Brand Kit records. Added project create/read/update, snapshots, account-bound queue/export job creation, stage records, stale-write conflicts, and credential-field persistence guards.

Ruling: tenant ownership remains the repository convention: tenant 1 only, with no per-user ownership.

## Verification & AC Proof

| ID | Implementation | Executed Test / Command | Observed Result |
|---|---|---|---|
| AR-REQ-13 Restore | `AiReelController`, `AiReelProjectEntity`, V5 migration | `.\gradlew.bat fastTest --offline`; `AiReelPersistenceControllerTests` | Project save/restore and stale-write behavior passed. |
| AR-REQ-18 Account/Brand Kit | Tenant 1 account and Brand Kit validation in `AiReelController` | `AiReelPersistenceControllerTests.queueHandoffRequiresValidTenantAccountAndPreviewNeedsNoAccount` | Preview needs no account; invalid queue account is rejected and a valid tenant account succeeds. |
| AR-REQ-19 Queue binding | Account-bound job endpoint in `AiReelController` | Focused AI Reel persistence test | Queue/export job requires a valid tenant account; preview project GET remains account-independent. |
| AR-REQ-24 Concurrency | JPA `@Version` and application stale-version conflict response | `AiReelPersistenceControllerTests.savesRestoresAndRejectsStaleProjectWrites` | Sequential stale write returns 409. |
| INV-4 Isolation | Tenant 1 repository lookups and tenant/account/Brand Kit checks | Focused AI Reel persistence test | Unauthorized tenant/account cases are denied or rejected under the repository's tenant 1 convention. |
| INV-5 Secret isolation | Normalized credential-key guard in `AiReelController` | `AiReelPersistenceControllerTests.rejectsPersistedCredentialsAndCreatesApprovalSnapshot` | API-key and access-token variants are rejected. |
| Live boundary | `insta-api` boot | `.\gradlew.bat bootRun --offline` | NOT VERIFIED: local PostgreSQL on localhost:5432 was unavailable; application startup failed before the HTTP boundary. |

## Review

Executed medium independent code review. Confirmed and fixed normalized secret-field variants and changed V5 to strict Flyway `CREATE TABLE` definitions. Remaining review note: the authorization boundary is intentionally tenant 1 with no per-user ownership per the selected repository convention. Real simultaneous JPA lock races are not exercised; focused stale-version behavior is covered, but concurrent transaction testing remains a follow-up test improvement.
