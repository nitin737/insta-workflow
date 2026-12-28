---
title: "Add versioned provider capability catalog and deterministic fixtures"
ticket: 2
status: built
baseline_revision: "4c1375655c80653dc354824438eae67eea706e11"
interactive: true
review: "medium"
---

## Summary

Added a versioned local AI Reel capability catalog and deterministic Topic/Script storyboard fixture resolution to `insta-api`. Unsupported capability and fixture requests return structured errors. Asset resolution follows bundled image, deterministic background, then HTML scene precedence.

## Verification & AC Proof

| ID | Implementation | Executed Test / Command | Observed Result |
|---|---|---|---|
| AR-REQ-07 Catalog | `AiReelCapabilityCatalog`, `AiReelCapabilityController` | `AiReelCapabilityControllerTests.returnsVersionedCatalogAndDeterministicTopicFixture` | Versioned catalog and deterministic fixture response passed. |
| AR-REQ-08 Unsupported values | Catalog validation and structured 422 response | `AiReelCapabilityControllerTests.rejectsUnsupportedCapabilityAndMissingFixture` | Unsupported generation capability is rejected; missing fixture returns `FIXTURE_NOT_FOUND`. |
| AR-REQ-09 Fixtures | `AiReelFixtureService` | Same targeted tests plus repeat resolution | Topic fixture output was identical across repeated resolves; Script fixture is implemented. |
| AR-REQ-10 Asset fallback | `AiReelFixtureService.resolveAsset` | `AiReelCapabilityControllerTests.assetFallbackPrecedenceUsesCatalogSupportedSources` | Deterministic background and HTML scene fallbacks passed. |
| INV-2 Fidelity | Strict capability validation | Targeted unsupported capability test | Unsupported values are not silently substituted. |
| Full relevant suite | `insta-api` | `.\gradlew.bat fastTest --offline` | Passed. |
| Live boundary | `insta-api` HTTP server | Local app boot/HTTP flow | NOT VERIFIED: local PostgreSQL on localhost:5432 was unavailable in the prior baseline attempt. |

## Review

Executed medium independent code review. Fixed nested-null configuration handling and locale-independent fixture normalization; added a nested-null structured-error regression test. Remaining review note: Script fixture determinism should receive direct endpoint coverage in addition to implementation and Topic repeat coverage.
