---
id: 4
type: story
title: "Upload rendered Studio PNGs directly from carousel-maker-ui to Cloudinary and Instagram queue"
parent: "epic-instagram-publishing"
covers: ["REQ-14", "REQ-15", "REQ-16", "REQ-22"]
okrs: ["OKR-3"]
invariants: ["INV-2", "INV-3", "INV-4", "INV-5"]
context:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/utils/exportCarousel.ts
  - carousel-maker-ui/src/services/instaApi.ts
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/StorageService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/storage/CloudinaryStorageService.java
after: [3]
refined: true
hitl: false
risk: medium
---

# Upload rendered Studio PNGs directly from carousel-maker-ui to Cloudinary and Instagram queue

## Description

Close the loop between the upgraded `carousel-maker-ui` Studio (Form editor + `1:1`/`4:5` canvas) and Story 3's `/#/queue` without relying on `renderer` or Thymeleaf. Adds a multipart PNG upload endpoint on `insta-api` backed by `StorageService` and a shared **Publish / Schedule to Instagram** control across Classic Studio (`/`) and Auto-Generate (`/auto`).

## Requirements

- **REQ-14 — Multipart Studio upload endpoint:** WHEN `POST /api/v1/carousels/upload` receives 1–10 PNG files, `topic`, optional `caption`, `hashtags`, `scheduledAt`, and `approveImmediately`, `insta-api` shall store each PNG via `StorageService` and persist a `COMPLETED` or `APPROVED` `Job` returning `CarouselResponse`.
- **REQ-22 — Upload validation guard:** IF `POST /api/v1/carousels/upload` receives zero files, more than 10 files, or any non-PNG file, THEN `insta-api` shall return HTTP `400 Bad Request` without persisting a job.
- **REQ-15 — Direct Studio publish trigger:** WHEN a user clicks **Publish / Schedule to Instagram** in `/` or `/auto`, `carousel-maker-ui` shall capture `#slide-1`..`#slide-5` at the active aspect ratio (`1:1` `1080×1080` or `4:5` `1080×1350`), upload them with `caption`, `hashtags`, and optional `scheduledAt`, and link to the created job in `/#/queue`.
- **REQ-16 (OKR-3) — Upload failure handling:** IF any slide capture fails or the upload request returns an error, THEN `carousel-maker-ui` shall abort without creating a partial job, restore button state, and display the failing slide number or API error message inline.

## Invariants & Boundaries

- Binding invariants: `INV-2` (Public HTTPS media only), `INV-3` (Credential hygiene), `INV-4` (Non-goal boundaries), `INV-5` (Existing Studio & API contracts).
- Must not change: Existing PNG, `.zip`, and `PDF` downloads, `localStorage` keys, or `GET /api/v1/carousels/json`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-14 / REQ-22 | `POST /api/v1/carousels/upload` with 5 valid PNGs vs. 0 files, 11 files, or non-PNG | Valid request stores via `StorageService` and returns `CarouselResponse`; invalid returns HTTP `400` without persisting a job | Spring controller test (`./gradlew.bat test`) |
| REQ-15 | Click Publish / Schedule in `/` (`1:1`) and `/auto` (`4:5`) with `USE_CLOUDINARY=true` | Captures 5 exact PNG blobs (`1080×1080` / `1080×1350`), uploads `FormData`, stores HTTPS URLs, and links to `/#/queue` | Unit test + live browser check |
| REQ-16 | Slide 3 capture failure or HTTP `400`/`500` upload response | Aborts without partial job, restores button state, renders exact failing slide or server error inline | Unit test + negative browser check |

Verify: Run `.\gradlew.bat test` in `insta-api/` plus `node --test tests/*.test.ts`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` in `carousel-maker-ui/`, then upload a `4:5` carousel from `/` with `USE_CLOUDINARY=true` (required for HTTPS Instagram URLs) and confirm all 5 slides appear in `/#/queue`.

## References

- parent — `_bmad-output/epic-instagram-publishing/epic-instagram-publishing.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- code — `carousel-maker-ui/src/utils/exportCarousel.ts`
- code — `carousel-maker-ui/src/services/instaApi.ts`
- code — `carousel-maker-ui/src/App.tsx`
- code — `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`
- code — `insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/storage/StorageService.java`
- code — `insta-api/src/main/java/com/instaworkflow/api/service/storage/CloudinaryStorageService.java`

## Notes

- Assumption: Share one reusable modal/button component across Classic Studio and Auto-Generate (matching the pattern used by `ExportBundleButtons` and `AspectRatioToggle`).
- Assumption: Raise Spring's multipart upload limits so five `1080×1350` PNGs upload cleanly without hitting default `1MB` limits.
