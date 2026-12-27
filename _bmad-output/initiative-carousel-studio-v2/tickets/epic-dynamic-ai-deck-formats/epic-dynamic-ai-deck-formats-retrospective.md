---
epic: epic-dynamic-ai-deck-formats
date: 2026-12-27
verdict: accepted-with-open-items
criteria: declared
headless: false
---

# Retrospective — E01: Dynamic AI Deck Formats

## Epic summary

- **Tickets (from `tickets.py status`):**
  - Story `1` (`story-generate-validate-dynamic-decks-api.md`): `status: built`, `state: review` (`E01-REQ-01`..`06`, `INV-6`, `INV-7`).
  - Story `2` (`story-auto-deck-picker-slidestrip.md`): `status: built`, `state: review` (`E01-REQ-07`..`10`, `INV-6`).
- **Pending tickets:** none (both stories are `status: built`; ticket states remain `review` until `bmad-agent-po` closes the epic).
- **Automated verification recorded in result files:**
  - `insta-api`: `.\insta-api\gradlew.bat -p insta-api test --rerun-tasks` — 11 suites, 96 tests, 0 failures.
  - `renderer`: `npm --prefix renderer test` (4/4) and `build:css` (292ms).
  - `carousel-maker-ui`: `node --test tests/*.test.ts` (182/182), `npx tsc --noEmit` (0), `npx oxlint` (0), `vite build` (601ms).
  - `docs/specs/automation_spec.md` §3A (plus §2/§3B notes) updated at Story `2`.
- **Open `NOT VERIFIED` items against `Done when` / `OKR-1`:**
  - Live HTTP + Gemini schema adherence for `DynamicDeckPayload` / polymorphic `SlideBlock`.
  - Live `/#/auto` browser interaction and PNG/ZIP chrome-free export inspection (`MVP INV-2`).
  - Live `VISION_QA_ENABLED=true` / explicit DOM overflow batch gate (`OKR-1` Good tier).
- **Primary sources checked:**
  - `epic-dynamic-ai-deck-formats.md`, `.memlog.md`, `tickets/tickets.toml`
  - `story-generate-validate-dynamic-decks-api-result.md`, `story-auto-deck-picker-slidestrip-result.md`
  - `AGENTS.md`, `insta-api/AGENTS.md`, `carousel-maker-ui/AGENTS.md`, `renderer/AGENTS.md`, `docker-compose.yml`, `carousel-maker-ui/package.json`, `.github/workflows/deploy-render.yml`, `docs/tech-debt/dynamic-schema-generation.md`

## Environment improvements

All approved items below were applied in the working tree (uncommitted):

1. **Automated checks (`carousel-maker-ui/package.json`) — applied:** Added `"test": "node --test tests/*.test.ts"` and `"typecheck": "tsc --noEmit"` so the 17 test files (189 tests post-E02) and typecheck are first-class scripts.
2. **CI workflow (`.github/workflows/ci.yml`) — applied:** Added path-filtered CI jobs for `insta-api` (`./gradlew test`), `carousel-maker-ui` (`test`, `typecheck`, `lint`, `build`), and `renderer` (`build:css`, `test`); previously only `resume-api` had a workflow (`deploy-render.yml`, `-x test`).
3. **Stale `renderer` guidance (`AGENTS.md`) — applied:** Noted that `renderer` `3001:3001` is commented out in `docker-compose.yml` (`lines 29-34, 77-78`) and must be run separately when testing variable-length `slides[]` decks (critical since Story `1` made `RenderingService` fail loudly when unreachable).
4. **Navigation & verification commands (`carousel-maker-ui/AGENTS.md`) — applied:** Added `npm run typecheck` and `npm test` and bumped verified header to `2026-12-27 against 335d5be`.
5. **Superseded tech-debt doc (`docs/tech-debt/dynamic-schema-generation.md`) — applied:** Added a superseded banner pointing to `CarouselData.slides` (`SlideBlock[]`) and `DeckFormat`, matching E01 Boundaries.
6. **Reviewer checklist (`REVIEW.md`) — applied:** Added repo-wide review checklist capturing recurring findings across E01/E02.

## Optional code follow-ups (for `bmad-agent-dev`)

- Run a live `VISION_QA_ENABLED=true` / DOM overflow batch check + `/#/auto` browser export smoke test before claiming `OKR-1` Good tier.

## Verdict

`accepted-with-open-items` — All declared automated `Done when` criteria and spec updates are satisfied across Stories `1` and `2` with zero `pending_tickets`, while live Gemini/SSR/browser/Vision-QA checks remain `NOT VERIFIED`. (Ticket states are intentionally left untouched for `bmad-agent-po`.)
