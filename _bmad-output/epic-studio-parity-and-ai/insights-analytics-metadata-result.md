---
title: "Insights analytics metadata hardening"
ticket: ""
source: "User request: implement the architect solution for missing Insights pillar/tone metadata"
status: built
interactive: true
review: "medium"
baseline_revision: "1787653fb7cc04b02d336af8dae6bd92bd120d05"
---

## Verification & AC Proof

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| metadata-resolution | `AnalyticsService.java` resolves missing pillar/tone from `jobId` and rejects insights with no pillar | `.\gradlew.bat test --offline --tests "*AnalyticsSummaryTests"` | PASS |
| historical-backfill | `V10__backfill_post_insight_metadata.sql` backfills missing/blank metadata from linked jobs | Migration review and SQL diff check | PASS (schema migration not applied locally) |
| no-pillar-ui | Insights and auto-queue suppress performance-backed recommendations when the pillar map is empty | `npm run typecheck`; `npm test` | PASS, 313 tests / 80 suites |
| live-boundary | Real API/UI boundary | `.\gradlew.bat bootRun --offline` | NOT VERIFIED: local Flyway schema history rejects migration version 9 checksum mismatch |

## Review

Executed medium-depth independent review. Initial review found an empty-state recommendation leak and missing helper coverage. Both findings were fixed. The follow-up review found zero significant issues.

Ruling: preserve existing nonblank metadata during backfill - <why> the migration must repair only missing or blank fields - <cost if wrong> valid historical tone/pillar values could be overwritten.
