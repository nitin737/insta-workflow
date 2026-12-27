---
epic: epic-single-image-story-formats
date: 2026-12-27
verdict: accepted-with-open-items
criteria: declared
headless: false
---

# Retrospective — E03: Single-Image & Story Export/Publish

## Epic summary

- **Tickets (from `tickets.py status epic-single-image-story-formats`):**
  - Story `3.1` (`story-v3-schema-jpeg-story-frames.md`): `status: built`, `state: review`, `risk: medium` (`E03-REQ-01`..`04`, `INV-6`, `INV-7`).
  - Story `3.2` (`story-format-aware-publish-repurpose-api.md`): `status: built`, `state: review`, `risk: medium` (`E03-REQ-05`..`08`, `INV-2`, `INV-4`..`7`).
  - Story `3.3` (`story-studio-static-formats-repurpose-ui.md`): `status: built`, `state: review`, `risk: low` (`E03-REQ-09`..`12`, `INV-4`..`6`, `MVP INV-1`, `INV-2`, `INV-5`).
- **Pending tickets:** none (all 3 stories are `status: built`; ticket states remain `review` until `bmad-agent-po` closes the epic).
- **Key commits:** `4e02035` (`3.1`), `7fd25a4` (`3.2`), `090cd2b` (`3.3`).
- **Automated verification recorded in result files:**
  - `renderer`: `npm --prefix renderer test` — `9/9` pass (includes `PAIN_CURE`/`DEEP_DIVE_GRID` single-frame `#slide-1` without `Swipe →`, `260px` Story safe-zone padding, and `carousel`+`4:5` `400`).
  - `insta-api`: `.\insta-api\gradlew.bat -p insta-api test` — `155/155` at Story `3.1`, `166/166` at Story `3.2` (`176/176` at E04 Story `4.2`); Flyway `V1`–`V3` (plus `V4`) subsequently validated cleanly on local Docker PostgreSQL `16.16`.
  - `carousel-maker-ui`: `test` (`197/197` at Story `3.3`, `203/203` at E04 Story `4.3`), `typecheck` exit `0`, `oxlint` `0` errors (`1` pre-existing warning in `InstagramAccountsContext.tsx:127`), `vite build` exit `0`.
  - `docs/specs/automation_spec.md` §3A, §3B, and §3C updated at Story `3.3`.
- **Open `NOT VERIFIED` items against `Done when` / `OKR-3`:**
  - Live non-dry-run Meta Graph API `SINGLE_IMAGE` / `STORY` publish (`INSTAGRAM_DRY_RUN=false`, `OKR-3` Good tier: `>= 1` live post per format).
  - Live browser `html2canvas` `9:16` JPEG pixel capture/export check (no safe-zone overlay bleed, sRGB, `<= 8 MB`).
  - Live `/#/auto` and `/#/queue` smoke check for `SINGLE_IMAGE`/`STORY` creation and batch repurpose against running `insta-api` + `renderer`.
- **Primary sources checked:**
  - `epic-single-image-story-formats.md`, `tickets/tickets.toml`, `tickets.py status epic-single-image-story-formats`
  - `story-v3-schema-jpeg-story-frames-result.md`, `story-format-aware-publish-repurpose-api-result.md`, `story-studio-static-formats-repurpose-ui-result.md`
  - Commits `4e02035`, `7fd25a4`, `090cd2b`, `40f72e8`
  - `REVIEW.md`, `AGENTS.md`, `renderer/AGENTS.md`, `insta-api/AGENTS.md`, `carousel-maker-ui/AGENTS.md`, `.github/workflows/ci.yml`, `renderer/src/server.test.ts`, `GenerationService.java:332`, `InstagramPublisherService.java:82,175,196,417,574`

## Environment improvements (ranked, applied)

1. **[`REVIEW.md` — Tighten / Add — applied] Update stale scope line and distill E03 review catches**
   - *Source:* `REVIEW.md:3` (lists only `(E01, E02)` despite E04 bullets already present); Story `3.1` Findings #1–#3 (`4e02035`); Story `3.2` Findings #1–#2 (`7fd25a4`, `GenerationService.java:332`); Story `3.3` Findings #3–#4 (`090cd2b`).
   - *Action:* Update intro line to `(E01–E04)` and add concise reviewer bullets for:
     - `insta-api`: tenant isolation (`Objects.equals(source.getTenantId(), effectiveTenantId)` → `404` on mismatch, including `null`) and caller-field-specific parser errors (`targetFormat` vs. `mediaFormat`) on derived-job endpoints.
     - `insta-api`: reject unsupported `aspectRatio` values on `CAROUSEL`/non-static formats instead of silently ignoring them.
     - `carousel-maker-ui`: reset per-item batch `statuses` on option changes, render `[OK]` rows from persisted response fields (`createdJob.aspectRatio`), and ensure `?jobId=...` deep links open drawers even when outside the loaded list.
     - `renderer`: verify single-frame slide templates forward `slideNumber`, `totalSlides`, and `footerAction` instead of hardcoding carousel positions or `"Swipe →"`.
2. **[`renderer/AGENTS.md` — Tighten — applied] Refresh stale verified header and document single-frame / CSS-tiling pitfalls**
   - *Source:* `renderer/AGENTS.md:1` (`Verified 2026-12-25 against c9977aa.`); commit `4e02035` (`renderTemplate.tsx`, `Slide2.tsx`, `Slide4.tsx`); live E04 cover inspection fix `40f72e8` (`renderer/src/templates/slide1/styles.css:76` `background-size: 40px 40px`).
   - *Action:* Bump header to `2026-12-27 against 1882a14` and add 2 brief bullets covering the `single`/`story` `1:1`/`4:5`/`9:16` (`260px` safe zone) prop-forwarding contract and the `slide1/styles.css` `background-size: 40px 40px` override pitfall.

*Already covered (no new action proposed):* `renderer/src/server.test.ts:314,333-371` already asserts `PAIN_CURE`/`DEEP_DIVE_GRID` `#slide-1` without `Swipe →` and `carousel`+`4:5` `400`; `.github/workflows/ci.yml` already runs all 4 services (`insta-api`, `carousel-maker-ui`, `renderer`, `video-renderer`).

## Optional code follow-ups (for `bmad-agent-dev`)

- Run a live `html2canvas` `9:16` JPEG export check, `/#/auto` + `/#/queue` static-format smoke test, and optional live Meta `SINGLE_IMAGE`/`STORY` publish (`dryRun=false`) before claiming `OKR-3` Good tier.
- Clear the single pre-existing `oxlint` warning in `carousel-maker-ui/src/context/InstagramAccountsContext.tsx:127`.

## Verdict

`accepted-with-open-items` — All declared automated `Done when` checks and `automation_spec.md` §3A–3C updates pass across Stories `3.1`–`3.3` with zero `pending_tickets`, and Flyway `V3` validated cleanly on local Docker PostgreSQL `16.16`; live Meta `SINGLE_IMAGE`/`STORY` publish and interactive browser `html2canvas` / UI smoke checks remain `NOT VERIFIED`. (Ticket states are intentionally left untouched for `bmad-agent-po`.)
