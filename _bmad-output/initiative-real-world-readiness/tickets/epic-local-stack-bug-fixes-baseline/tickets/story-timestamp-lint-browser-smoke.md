---
id: 2
type: story
title: "Fix offset timestamps, enforce strict UI lint, and add browser smoke check"
parent: epic-local-stack-bug-fixes-baseline
covers: ["E01-REQ-04", "E01-REQ-05", "E01-REQ-06"]
okrs: ["OKR-1"]
invariants: ["INV-2", "INV-3", "INV-4"]
context:
  - insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/DraftController.java
  - carousel-maker-ui/src/context/InstagramAccountsContext.tsx
  - carousel-maker-ui/package.json
  - carousel-maker-ui/DESIGN.md
after: [1]
refined: true
hitl: false
risk: low
---

# Fix offset timestamps, enforce strict UI lint, and add browser smoke check

## Description

Two known quality gaps and one missing live check remain from v2: `BrandKitController` and `DraftController` silently drop timezone-offset ISO-8601 timestamps (like `+05:30`), `InstagramAccountsContext.tsx` carries the last `oxlint` warning, and key browser interactions have never been smoke-tested end-to-end. This story fixes both bugs, locks lint to zero warnings, and runs a repeatable browser smoke verification against the live Compose stack from Story `1`.

**Key changes:**
- **Timestamp sync fix:** replace `Instant.parse(raw.trim())` with `OffsetDateTime.parse(raw.trim()).toInstant()` in `BrandKitController` and `DraftController` with regression tests.
- **Strict lint:** split `useInstagramAccounts` (or its context object) out of `InstagramAccountsContext.tsx` so `oxlint --deny-warnings` exits `0` cleanly.
- **Browser smoke check:** run a repeatable Playwright check across `/#/auto` chrome-free export, `9:16` `html2canvas` JPEG export, `/queue` `<video>` scrubbing + `503` silent-Reel notice, browser storage boundary (`INV-2`), and mobile (`<= 640px`) layout.

## Requirements

- **E01-REQ-04 — Offset ISO-8601 timestamp parsing (`INV-3`):** `BrandKitController.parseInstantOrFallback` and `DraftController.parseInstantOrFallback` shall parse timezone-offset ISO-8601 strings (e.g., `+05:30`, `-04:00`, `Z`) using `OffsetDateTime.parse(...).toInstant()`. IF `raw` is null, blank, or malformed, THEN both helpers shall return the supplied `fallback` without throwing.
- **E01-REQ-05 — Strict zero-warning UI linting (`OKR-1`):** `carousel-maker-ui` shall resolve the `react(only-export-components)` warning in `InstagramAccountsContext.tsx` without altering provider/hook consumer imports or runtime behavior, and `carousel-maker-ui/package.json` shall run `"lint": "oxlint --deny-warnings"` cleanly (`0` warnings, `0` errors).
- **E01-REQ-06 (OKR-1) — Repeatable browser smoke verification (`INV-2`, `INV-3`, `INV-4`):** A repeatable browser smoke check executed against the running local Compose stack shall verify: (a) `/#/auto` renders and exports a chrome-free carousel deck, (b) `9:16` Story `html2canvas` JPEG export excludes safe-zone guide chrome and stays `<= 8 MB`, (c) `/queue` renders HTML5 `<video controls>` with metadata/seekability for a completed `REEL` and shows a non-destructive inline notice when audio-tracks returns `503`, (d) `localStorage`, `sessionStorage`, and `IndexedDB` contain zero Instagram access tokens or encryption keys (`INV-2`), and (e) `390px` (`<= 640px`) mobile viewport renders with zero horizontal overflow.

## Invariants & Boundaries

- Binding invariants: `INV-2` (zero secret leaks), `INV-3` (legacy backwards compatibility), `INV-4` (no premature auth or cloud coupling).
- Must not change: `useInstagramAccounts` export name/signature for existing callers, existing Brand Kit/Draft JSON response shapes, or `INSTAGRAM_DRY_RUN=true` default.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-04 | `2026-12-27T10:00:00+05:30`, `...-04:00`, `...Z` | Parsed to exact UTC `Instant` | `insta-api` unit/controller test |
| E01-REQ-04 (neg) | `null`, `""`, `"not-a-date"` | Returns `fallback`, no `500` | `insta-api` unit/controller test |
| E01-REQ-05 | `npm --prefix carousel-maker-ui run lint` | Exit `0` with `oxlint --deny-warnings` (`0` warnings, `0` errors) | CLI lint + `test` + `typecheck` + `build` |
| E01-REQ-06 | Live Compose stack (`:3000`, `:3001`, `:3002`, `:8081`) | Export, `9:16` JPEG, `<video>` scrubbing, `503` notice, empty token storage, and `390px` mobile check all pass | Repeatable Playwright browser smoke run |

Verify: Run `.\insta-api\gradlew.bat -p insta-api test --tests "*BrandKit*" --tests "*Draft*"`, `npm --prefix carousel-maker-ui run lint`, `npm --prefix carousel-maker-ui test`, and the repeatable browser smoke check against the live local stack started in Story `1`.

## References

- parent — `_bmad-output/initiative-real-world-readiness/tickets/epic-local-stack-bug-fixes-baseline/epic-local-stack-bug-fixes-baseline.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`

## Notes

- Assumption: Keep the browser smoke check runnable without auth tokens or live Meta credentials (`INSTAGRAM_DRY_RUN=true`).
