---
epic: epic-studio-parity-and-ai
date: 2026-12-31
verdict: accepted-with-open-items
criteria: declared
headless: false
---

# Retrospective — `epic-studio-parity-and-ai`

## Epic summary

- **Ticket statuses** (`tickets.py status epic-studio-parity-and-ai`, 4 total, `pending_tickets: []`):
  - **S1** (`story-pre-publish-linter-and-parity-overflow.md`): `built` (`state: review`, `5475351`, `1c90ddd`)
  - **S2** (`story-brand-kit-ssr-parity-and-preview.md`): `built` (`state: review`, `9c6784c`, `0cc3b17`, review fixes `9f98209`)
  - **S3** (`story-slideblock-v2-archetypes.md`): `built` (`state: review`, `8230499`, PR #54)
  - **S4** (`story-per-slide-ai-revisions-and-caption-variants.md`): `built` (`state: review`, `779fc10`, `6c69152`)
- **Sources checked:**
  - `epic-studio-parity-and-ai.md`, `epic-studio-parity-and-ai-result.md`, all 4 `tickets/*-result.md` files
  - `_bmad-output/deferred-work.md` (`F30`–`F37`)
  - `git log 71659f9634deaa9abdaaafd1a98337591ddcc514..HEAD --oneline --stat` (incl. `0acf0fc`, `53ec461`, `7d84f44`, `6c69152`, `779fc10`, `8230499`, `9f98209`, `9c6784c`, `5475351`)
  - `REVIEW.md`, `.agents/AGENTS.md`, `insta-api/AGENTS.md`, `carousel-maker-ui/AGENTS.md`, `renderer/AGENTS.md`
  - `.github/workflows/ci.yml`, `.github/workflows/deploy-render.yml`, `carousel-maker-ui/package.json`, `renderer/package.json`, `carousel-maker-ui/tests/baseSlideCssParity.test.ts`, `carousel-maker-ui/src/utils/publishLinter.ts`, `insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java`

## Environment improvements (ranked, cited)

1. **[Proposed — Automated check] Add PrismLight language parity test in `carousel-maker-ui/tests/`**
   - *Source:* S3 review finding #3 (`story-slideblock-v2-archetypes-result.md`) — `CodeBlock.tsx` registered only 3 of the 9 languages exposed by `StepCodeSlideForm`.
   - *Action:* Add a `node --test` parity check asserting every language option offered in slide forms is registered in `CodeBlock.tsx` (following the `baseSlideCssParity.test.ts` pattern added in `0acf0fc`).
2. **[Proposed — Automated check] Add Brand Kit validation-cap parity test (`ctaFooter`, `initials`, `logoDataUrl`)**
   - *Source:* S2 review finding #6 (`9f98209`, `story-brand-kit-ssr-parity-and-preview-result.md`), `BrandKitController.java:188-209`, deferred `F36`.
   - *Action:* Assert `ctaFooter <= 80`, `initials <= 4`, and the raster `logoDataUrl` regex / UTF-8 `512 KB` cap match across `BrandKitController`, `BrandThemePayload`, and `brandKitStore.ts`.
3. **[Applied — `REVIEW.md` add] Polymorphic `SlideBlock` serialization & boxed optional numeric DTO fields (`insta-api`)**
   - *Source:* S3 review finding #1 (`StepCodeSlide.stepNumber` primitive `int` deserialized `null` to `0`) and S4 review finding #4 (`SlideAiService.serializeSlide` omitted `writerFor(SlideBlock.class)`, risking dropped `@JsonTypeInfo` `"type"`).
   - *Action:* Add one bullet under `## insta-api` in `REVIEW.md` requiring `writerFor(SlideBlock.class)` for polymorphic serialization and boxed `Integer` for optional numeric fields.
4. **[Applied — `REVIEW.md` add] Post-sanitization hard invariants in AI retry loops (`insta-api`)**
   - *Source:* S4 review finding #3 (`story-per-slide-ai-revisions-and-caption-variants-result.md`) — warn-only `CodeValidationService.sanitizeBlock` let empty `VS_TABLE.rows` / invalid `DIAGRAM` return `200 OK`.
   - *Action:* Add one bullet under `## insta-api` in `REVIEW.md` checking that endpoints using warn-only sanitizers enforce client-breaking invariants inside the retry loop (retry/`502`).
5. **[Applied — `REVIEW.md` add] Cross-service write/read validation parity & legacy tolerance (`insta-api` + `carousel-maker-ui`)**
   - *Source:* S2 review findings #5–#6 (`9f98209`) — legacy GIF logo threw `CORRUPT` on IndexedDB read, and `ctaFooter > 80` passed upsert before failing render.
   - *Action:* Add one bullet under `## carousel-maker-ui` in `REVIEW.md` verifying write paths match downstream DTO caps while read paths strip retired formats safely instead of throwing `CORRUPT`.
6. **[Applied — `REVIEW.md` add] Modal portal/focus & async AI stale-response checklist (`carousel-maker-ui`)**
   - *Source:* S2 review findings #1, #3, #4, #8 (`9f98209`) and S4 review findings #1, #6, #7 (`story-per-slide-ai-revisions-and-caption-variants-result.md`).
   - *Action:* Add one bullet under `## carousel-maker-ui` in `REVIEW.md` checking: modals use `createPortal(..., document.body)`, `.publish-modal-*`, and `useDialogFocus`; async AI/preview mutations guard staleness (`AbortController` / request ID), invalidate on edit/tab/draft/preset switches, preserve client-only fields (`id`, `contributorAvatars`), and disable `Apply` under `jsonError`.
7. **[Applied — `REVIEW.md` tighten] Re-emphasize full-`WebApplicationContext` MockMvc tests (repeated miss)**
   - *Source:* S2 review finding #7 (`StudioPreviewAndBrandParityTests` used `standaloneSetup` only) and S4 review finding #2 (`SlideAiWebAppTests` had to be added in review) — both violated an existing `REVIEW.md` bullet.
   - *Action:* Keep in `REVIEW.md` and note that **every** controller story needs a `@SpringBootTest` + `webAppContextSetup` test at initial commit (not deferred to review).
8. **[Applied — `carousel-maker-ui/AGENTS.md` tighten] Clarify `npm run lint` fails on warnings**
   - *Source:* `carousel-maker-ui/package.json:9` (`oxlint --deny-warnings`) vs. `carousel-maker-ui/AGENTS.md:14` (says only `oxlint`) and follow-up commit `6c69152` fixing an `oxlint` warning after `779fc10`.
   - *Action:* Update line 14 of `carousel-maker-ui/AGENTS.md` to say `oxlint --deny-warnings` and note `ci.yml` runs `test`, `typecheck`, `lint`, and `build` on `main`/`master` pushes & PRs.
9. **[Applied — `insta-api/AGENTS.md` add] One-line Windows StringTemplate CRLF testing pitfall**
   - *Source:* S4 ruling (`story-per-slide-ai-revisions-and-caption-variants-result.md`) — ST4 emits `\r\n` on Windows, inflating character-budget assertions.
   - *Action:* Add one concise pitfall line to `insta-api/AGENTS.md` (`## Conventions that differ from defaults`).
10. **[Proposed — Prune / hygiene] Note already-resolved CSS parity debt & stale epic result file**
    - *Source:* `0acf0fc` replaced duplicated `renderer/src/templates/*/styles.css` with shared `base-slide.css` + `baseSlideCssParity.test.ts` (closing S2 #2 and S3 #2/#6 class of bugs permanently). Meanwhile `epic-studio-parity-and-ai-result.md` still says `wave: "S1+S2+S3 complete; S4 pending"` and `S4 backlog`.
    - *Action:* No retro edit to `epic-studio-parity-and-ai-result.md` (leave artifact closure to `bmad-agent-po`); flag for Sofia when marking the epic `done`.
11. **[Proposed — Tool economy] Isolated worktree `node_modules` note**
    - *Source:* S1 (`robocopy`) and S2 (directory junctions) both spent extra steps bootstrapping `node_modules` in isolated parallel worktrees.
    - *Action:* Consider documenting the Windows junction command (`mklink /J`) or running parallel UI/renderer tests in a shared setup step when orchestrating future parallel waves (skip creating a new `CONTRIBUTING.md` unless you want one).

## Optional code follow-ups (for `bmad-agent-dev`, not edited here)

- **`F35`** (`carousel-maker-ui/src/utils/publishLinter.ts`): tighten `CTA_ACTION_RE` to avoid false negatives on technical verbs in non-CTA copy and align sparse legacy deck `slideNumber` reporting.
- **`F36`** (`insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java:209`): decide whether upsert should reject `initials > 4` with `400` to match `BrandThemePayload` or keep truncation (`200`).
- **Spec/constant alignment:** `publishLinter.ts:30` now sets `CODE_MAX_LINES = 10` (changed from `14` after S1, in `7d84f44`); confirm `epic-studio-parity-and-ai.md` / `docs/specs/automation_spec.md` match if intentional.
- **Unverified live QA (`F37` + S4):** run interactive Studio checks against live `insta-api` + `renderer` (linter warnings, Brand Kit **Preview Actual SSR Render**, v2 archetypes visual parity, and Story 4 live LLM buttons).

## Verdict

- **Verdict:** `accepted-with-open-items` (`criteria: declared`, `pending_tickets: []`)
- **Basis:** All 4 stories (`S1`–`S4`) are `built`, independently reviewed at `medium`, fixed, verified green across `insta-api`, `renderer`, and `carousel-maker-ui`, and merged onto `main`. Remaining gaps are non-blocking live interactive browser/LLM QA (`F37`, S4 live check) and minor follow-ups (`F35`, `F36`).
- **Next step:** Apply whichever proposed doc/check edits below you approve, then close `epic-studio-parity-and-ai` with Sofia (`bmad-agent-po`).
