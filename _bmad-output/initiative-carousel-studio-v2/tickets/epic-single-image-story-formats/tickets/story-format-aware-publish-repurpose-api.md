---
id: 2
type: story
title: "Format-aware Meta publishing and carousel repurposing API"
parent: "epic-single-image-story-formats"
covers: ["E03-REQ-05", "E03-REQ-06", "E03-REQ-07", "E03-REQ-08"]
okrs: ["OKR-3"]
invariants: ["INV-2", "INV-4", "INV-5", "INV-6", "INV-7"]
context:
  - insta-api/src/main/java/com/instaworkflow/api/service/InstagramPublisherService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/PublisherScheduler.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/MediaFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/Job.java
after: [1]
refined: true
hitl: false
risk: medium
---

# Format-aware Meta publishing and carousel repurposing API

## Description

Wire `SINGLE_IMAGE` and `STORY` into Meta Graph API publishing and add carousel-to-static repurposing:

- **Format-aware publisher:** Dispatch `CAROUSEL` (unchanged), `SINGLE_IMAGE` (`image_url` + `caption`), and `STORY` (`media_type=STORIES`, JPEG-only, omitting `caption` and stickers per `OQ-3`) strictly through `E02`'s per-account credential resolver with dry-run pre-flight checks (`INV-4`, `INV-5`).
- **Repurpose endpoint:** Add `POST /api/v1/carousels/{jobId}/repurpose` to turn any slide of an existing carousel `Job` into a linked `SINGLE_IMAGE` or `STORY` job carrying `sourceJobId` (reused by `E04`).

## Requirements

- **E03-REQ-05 — `CAROUSEL` dispatch unchanged (`INV-6`):** WHEN `Job.mediaFormat` is null, blank, or `CAROUSEL`, `InstagramPublisherService` shall execute the existing item/parent carousel publish flow unchanged.
- **E03-REQ-05 — `SINGLE_IMAGE` Graph API publish:** WHEN `Job.mediaFormat` is `SINGLE_IMAGE`, `InstagramPublisherService` shall post `image_url` and `caption` to `/{ig-user-id}/media` (without `is_carousel_item` or `media_type=CAROUSEL`), poll container readiness, persist `instagramContainerId`, and call `/{ig-user-id}/media_publish`.
- **E03-REQ-05 — `STORY` Graph API publish (`OQ-3`):** WHEN `Job.mediaFormat` is `STORY`, `InstagramPublisherService` shall post `media_type=STORIES` and `image_url` to `/{ig-user-id}/media` (**omitting `caption` and any sticker parameters**), poll container readiness, persist `instagramContainerId`, and call `/{ig-user-id}/media_publish`.
- **E03-REQ-06 — Pre-flight HTTPS & JPEG checks (`OQ-3`, `INV-5`):** For `SINGLE_IMAGE` and `STORY`, `InstagramPublisherService` shall require exactly `1` public HTTPS image URL and JPEG format (rejecting non-JPEG `.png`/`.webp` URLs or non-`image/jpeg` content types when detectable).
- **E03-REQ-06 — Dry-run safety (`INV-5`):** WHILE `INSTAGRAM_DRY_RUN=true`, `InstagramPublisherService` shall validate the payload and log account, format, aspect ratio, URL, and size summary without calling Meta's `media_publish` endpoint.
- **E03-REQ-07 — Credential isolation & redaction (`INV-4`, `INV-2`):** `InstagramPublisherService` and `PublisherScheduler` shall resolve `SINGLE_IMAGE` and `STORY` credentials strictly via `InstagramCredentialResolver` (zero global fallback for linked jobs), preserve live `instagramMediaId` idempotent short-circuiting, and transition broken/missing credentials to `PUBLISH_FAILED` with redacted `errorMessage` (including under `dryRun=true`).
- **E03-REQ-08 — Repurpose endpoint (`OKR-3`, `INV-7`):** `GenerationController` shall expose `POST /api/v1/carousels/{jobId}/repurpose` accepting `{ targetFormat, aspectRatio?, slideIndex?, instagramAccountId?, brandKitId?, scheduledAt? }` (`slideIndex` defaulting to `1`, `1`-based).
- **E03-REQ-08 — Repurpose job creation & lineage:** On valid requests, `GenerationService` shall create a new `Job` with `sourceJobId = jobId`, `tenantId = source.tenantId`, `mediaFormat = targetFormat`, validated `aspectRatio` (`4:5` default for `SINGLE_IMAGE`, `9:16` for `STORY`), and inherited or validated overridden `brandKitId`/`instagramAccountId`, and render the selected slide as a single JPEG via `RenderingService`.
- **E03-REQ-08 — Repurpose validation errors:** IF `jobId` does not exist (`404`), the source job has no renderable carousel JSON/slides (`400`), `targetFormat` is not `SINGLE_IMAGE`/`STORY` (`400`), `slideIndex` is out of range (`400`), or `brandKitId`/`instagramAccountId` is nonexistent or mismatched (`400`), THEN `insta-api` shall return `{"error": "..."}` without inserting rows.

## Invariants & Boundaries

- Binding invariants: `INV-2` (secret redaction), `INV-4` (account-routed publishing), `INV-5` (dry-run safety across formats), `INV-6` (legacy carousel preservation), `INV-7` (future tenant readiness)
- Must not change: Existing `CAROUSEL` publish flow, `InstagramCredentialResolver` rules, or `PostInsight` collection for `CAROUSEL`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-05 | Live-mode MockRestServiceServer for `SINGLE_IMAGE` & `STORY` | `SINGLE_IMAGE` sends `image_url`+`caption` (no `is_carousel_item`); `STORY` sends `media_type=STORIES`+`image_url` with **no `caption`** and no stickers; both persist `instagramContainerId` + `instagramMediaId` | `insta-api` publisher tests |
| E03-REQ-06 | `SINGLE_IMAGE`/`STORY` with 2 URLs, `.png` URL, or `dryRun=true` | 2 URLs or `.png` URL rejected pre-flight; `dryRun=true` logs validated summary with `0` `media_publish` calls | `insta-api` publisher tests |
| E03-REQ-07 | Linked `STORY` job with disconnected/expired account (dry-run & live) | Transitions to `PUBLISH_FAILED` with redacted `errorMessage`; never falls back to global env account | `insta-api` isolation tests |
| E03-REQ-08 | `POST /api/v1/carousels/{jobId}/repurpose` happy, missing job, `REEL`, bad `slideIndex`, missing source JSON | Happy returns `201` with `sourceJobId`, `mediaFormat`, `aspectRatio`, `tenantId`, JPEG URL; invalid cases return `404`/`400 {"error": ...}` with no row created | `insta-api` controller/service tests |

Verify: Run `.\insta-api\gradlew.bat -p insta-api test`; confirm zero regressions on existing `E01`/`E02` tests and exit `0`.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/epic-single-image-story-formats.md`, section Requirements
- spec — `docs/specs/automation_spec.md`, section 3C
- meta-docs — https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/content-publishing/

## Notes

- Decision: 2026-12-27 — `POST /api/v1/carousels/{jobId}/repurpose` returns `201 Created` carrying the created `CarouselResponse` with `sourceJobId` so both `E03` UI and `E04` Reels can reuse the same repurposing contract.
- Assumption: `PublisherScheduler` invokes the format-dispatching `InstagramPublisherService.publish(Job)` method while keeping `publishCarousel(Job)` as a delegating method for existing callers and tests.
