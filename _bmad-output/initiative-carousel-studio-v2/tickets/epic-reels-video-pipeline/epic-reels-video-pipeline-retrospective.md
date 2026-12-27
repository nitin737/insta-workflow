---
epic: epic-reels-video-pipeline
date: 2026-12-27
verdict: accepted-with-open-items
criteria: declared
headless: false
---

# E04 — Reels Video Pipeline: Retrospective

## Epic Summary

All 3 stories on `feat/e04-reels-video-pipeline` are `built` (`state: review`, `0` `pending_tickets`):

| Story | Title | Status | Review | Key Commit(s) |
| --- | --- | --- | --- | --- |
| `4.1` | Build decoupled `video-renderer` sidecar with FFmpeg, ffprobe, audio fallback, and setup doc | `built` | `high` (xfade offset, scene bounds, loopback binding fixed) | `4767d47`, `aa48116`, `bc4d5fd`, `fcdef62` |
| `4.2` | Add Flyway `V4`, streaming video storage, Reel generation/repurpose/upload APIs, and `REELS` Meta publishing | `built` | `medium` (6 findings fixed: blank-frame wrapper mismatch, heap buffering, JPEG pre-read size, IAE cleanup, counters, `503` mapping) | `537eb48`, `1c8eef9`, `2565a04` |
| `4.3` | Add Studio `REEL` controls, HTML5 video scrubbing, Repurpose to Reel UI, and close E04 spec | `built` | `medium` (6 findings fixed: Enter form submit, stale audio ID, numeric draft, Reel option reset, calendar lineage, copy) | `b78bb05` |

**Sources checked:** `tickets.py status`, `epic-reels-video-pipeline.md`, `epic-reels-video-pipeline-result.md`, all 3 story result files (`*-result.md`), `git log --oneline -n 12`, `d43a9a2`, `AGENTS.md`, `insta-api/AGENTS.md`, `renderer/AGENTS.md`, `REVIEW.md`, `.github/workflows/ci.yml`, `.github/workflows/deploy-render.yml`.

## Environment Improvements (Ranked, Proposed)

1. **[Automated check — Add] Wire `video-renderer` into `.github/workflows/ci.yml`**
   - *Source:* `.github/workflows/ci.yml:1-66` (covers `insta-api`, `carousel-maker-ui`, `renderer`, omits `video-renderer/**`).
   - *Action:* Add `video-renderer/**` to push/PR `paths` and a `video-renderer` job running `npm ci && npm test`.
2. **[Automated check — Add] Nested `.slide-wrapper > .slide-inner#slide-N` isolation test in `video-renderer`**
   - *Source:* Commit `1c8eef9`, Story `4.2` review Finding #1, `SlideWrapper.tsx:27-35`, `video-renderer/src/render.js:102-125`.
   - *Action:* Add a `video-renderer/test/service.test.js` regression asserting that targeting an inner `#slide-N` keeps its enclosing `.slide-wrapper` visible (`display: flex !important`).
3. **[`AGENTS.md` — Tighten / Add] Document `video-renderer`, `REVIEW.md`, and Spring Framework 7 streaming pitfall**
   - *Source:* `AGENTS.md`, `insta-api/AGENTS.md` (updated in `d43a9a2`), `Test-Path video-renderer/AGENTS.md` (`False`), commit `1c8eef9`.
   - *Action:* Update root `AGENTS.md` with `video-renderer` (`:3002`, loopback-only) and `REVIEW.md` pointers; add `docs/reels-video-setup.md` + `JdkClientHttpRequestFactory` (`SimpleClientHttpRequestFactory.setBufferRequestBody` removed in Spring Framework 7) + `@SpringBootTest` properties override note to `insta-api/AGENTS.md`; add a lean `video-renderer/AGENTS.md`.
4. **[`REVIEW.md` — Add] Distill E04 review catches into reviewer-only checks**
   - *Source:* Story `4.2` review Findings #2–#4; Story `4.3` review Findings #1–#3.
   - *Action:* Add `insta-api` checks (non-buffered outbound streaming via `JdkClientHttpRequestFactory`, `file.getSize()` before `getBytes()`, cleanup inside `IllegalArgumentException` catch) and `carousel-maker-ui` checks (mode-switched `<form>` `onSubmit`, persisted `<select>` value guarded against fetched catalog, clearable numeric string drafts).
5. **[Stale docs / Tooling — Note] Refresh `epic-reels-video-pipeline-result.md` during closeout**
   - *Source:* `epic-reels-video-pipeline-result.md:1-23` still reports `status: blocked` waiting on E02/E03 despite all 3 stories being `built`.
   - *Action:* Leave epic result/ticket closure to `bmad-agent-po` after live smoke verification.

## Optional Code Follow-ups (for `bmad-agent-dev`)

- `carousel-maker-ui/src/context/InstagramAccountsContext.tsx:127`: single `oxlint` `react(only-export-components)` warning (pre-existing).
- `video-renderer/assets/audio/`: add license-clean royalty-free tracks + attribution (`E04-OQ-1`; silent stereo AAC fallback keeps rendering runnable).

## Verdict

**`accepted-with-open-items`** — Zero `pending_tickets` (all 3 stories `built` and unit-tested: `insta-api` 176/176, `carousel-maker-ui` 203/203 + typecheck/lint/build, `renderer` 9/9, `video-renderer` 17/17; docs synced). Before marking `E04` `done`, run the live Docker Compose smoke test (`renderer` `:3001` → `video-renderer` `:3002` → `insta-api` `:8081` → `carousel-maker-ui` `:3000`), verify Flyway `V4` on PostgreSQL 16, and verify Studio `<video>` scrubbing / Cloudinary `resource_type: "video"` / Meta `REELS` dry-run or live publish.
