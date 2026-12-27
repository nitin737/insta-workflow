---
status: done
interactive: true
review: high
baseline_revision: "80785a564bf520233fadee875f363fdb9c91f8f7"
integration_branch: "feat/e04-reels-video-pipeline"
---

# Reels Video Pipeline

## Phase

- Story `4.1` (`story-video-renderer-sidecar-ffmpeg.md`): `done`.
- Story `4.2` (`story-reels-api-storage-publish.md`): `done`.
- Story `4.3` (`story-studio-reels-preview-spec-close.md`): `done`.
- Retrospective (`epic-reels-video-pipeline-retrospective.md`): `accepted-with-open-items` (all 4 approved environment improvements applied in `63dad6f`).
- Epic closed `done` on `2026-12-27` by user confirmation (`E03` remains open pending `bmad-retrospective`).

## Verification

- **Automated suites:**
  - `insta-api`: `.\insta-api\gradlew.bat -p insta-api test` — `176/176` passed at Story `4.2`; targeted post-live-fix run (`*ReelsApi*`, `*FormatAware*`, `*DynamicDeck*`) — `41/41` passed.
  - `carousel-maker-ui`: `test` (`203/203`), `typecheck` (exit `0`), `lint` (`0` errors, `1` pre-existing warning in `InstagramAccountsContext.tsx:127`), `build` (exit `0`).
  - `renderer`: `9/9` passed.
  - `video-renderer`: `18/18` passed (including nested `.slide-wrapper > .slide-inner#slide-N` isolation regression).
- **Live Docker Compose E2E (`postgres:16-alpine`, `renderer:3001`, `video-renderer:3002`, `insta-api:8081`, `carousel-maker-ui:3000`):**
  - Flyway `V1`–`V4` applied cleanly and passed Hibernate `ddl-auto=validate` on PostgreSQL `16.16`.
  - Repurposed real carousel `a3d12979-3947-4711-b304-37ec10be1d07` → Reel job `114a21ae-9395-460f-b913-350078be069e` (`COMPLETED`): `1080×1920`, `h264`/`aac`, `yuv420p`, `30.0 fps`, `18.0s`, `1,866,599` bytes (`1.78 MB`), `hasFastStart: true`, `renderDurationMs: 16583` (`16.6s`, `< 90s` `OKR-4` Excellent target).
  - Visually inspected cover JPEG (`full-bleed`, no tiling, no broken avatars, no `SWIPE →` chrome); verified Cloudinary MP4 `200` + `Accept-Ranges: bytes` and `/tmp/video-renderer` cleanup.
  - Live dry-run `REELS` publish check (`INV-5`): `114a21ae-9395-460f-b913-350078be069e` approved and run through `publish-now` with `dryRun=true`; stayed `APPROVED` (`containerId=null`, `mediaId=null`, `0` `media_publish` calls).
  - Fixed live-discovered Jackson `SlideBlock` `"type"` discriminator bug (`writerFor(SlideBlock.class)`) in `ReelRenderingService.java` and `RenderingService.java`, plus `.story-stage` `9:16` CSS overrides in `ReelRenderingService.java` (`40f72e8`).
- **Docs synced:** `docs/reels-video-setup.md` and `docs/specs/automation_spec.md` §3A–3C, §5.

## Open items (waived for closure)

- Fresh-prompt (non-repurposed) live Reel E2E run against Docker + Gemini.
- Live non-dry-run Meta Graph API `REELS` publish (`INSTAGRAM_DRY_RUN=false`, `OKR-4` Good `<= 10%` failure across `10` runs).
- Interactive browser `<video>` scrubbing and `/#/auto` `503` banner click-through.
- `E04-OQ-1`: bundled license-clean royalty-free audio tracks in `video-renderer/assets/audio/` (silent stereo AAC fallback works cleanly).
