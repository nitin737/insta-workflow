---
title: "Auto-Generate Carousel JSON Page in carousel-maker-ui"
ticket: ""
source: "_bmad-output/spec-carousel-auto-generator.md"
status: built
interactive: true
review: "medium"
baseline_revision: "9fa6cba9b2de055259ca652c6507662113055f49"
---

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| :--- | :--- | :--- | :--- |
| INV-1 | `carousel-maker-ui/src/main.tsx:3-9` (only tracked source edit) | `git diff --stat` | Only `carousel-maker-ui/src/main.tsx` (`+3/-2`) modified; zero edits to `App.tsx`, `EditorPanel.tsx`, `Header.tsx`, `ErrorBoundary.tsx`, `Slides/*.tsx`, `constants/*`, `types/*`, `index.css`, or `insta-api/*`. |
| INV-2 | `carousel-maker-ui/src/AppRouter.tsx:7-38` | `vite preview` probe + code check | Hash routes `#/` and `#/auto` (plus `#/auto/` and dev pathname `/auto`) serve from `index.html` without Nginx SPA fallback; preview returned `HTML 200`, `JS 200`, `CSS 200`. |
| INV-3 | `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:31-39,136-152` | Code check + `npx tsc --noEmit` | All keys use `carousel-maker-ui:auto:*` prefix; unmount flushes `latestJsonInputRef.current`; immediate save after API generation. |
| INV-4 | `carousel-maker-ui/src/services/instaApi.ts:1-340` | `node --test tests/instaApi.test.ts` | Zero React imports; 16/16 tests pass directly in Node 25. |
| REQ-01 | `carousel-maker-ui/src/AppRouter.tsx:16,69` | `vite preview` probe + `npm run build` | Default route renders unmodified `<App />`. |
| REQ-02 | `carousel-maker-ui/src/AppRouter.tsx:7-16,44-69` | `vite preview` probe (`hasRoute= true`, `hasRouteNav= true`) | `#/auto`, `#/auto/`, and `/auto` mount `<AutoGeneratorPage />` with workspace link back to `#/`. |
| REQ-03 | `carousel-maker-ui/src/services/instaApi.ts:74-156` | `node --test tests/instaApi.test.ts` | All valid https/http/bare-host/shorthand/`.git`/subpath/query/hash inputs normalize to `spf13/cobra`. |
| REQ-04 | `carousel-maker-ui/src/services/instaApi.ts:74-156` | `node --test tests/instaApi.test.ts` | All 16 invalid inputs throw `InstaApiError` (`code: 'VALIDATION'`) before any `fetch` call. |
| REQ-05 | `carousel-maker-ui/src/services/instaApi.ts:158-174,242-340` | `node --test tests/instaApi.test.ts` | Builds `GET {baseUrl}/api/v1/carousels/json?topic=...&pillar=...&tone=...`; defaults to `http://localhost:8081`. |
| REQ-06 | `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:191-249,474-496` | `tsc --noEmit`, `oxlint`, `node --test` abort test | Disables button with spinner, provides **Cancel** via `AbortController`, aborts on unmount. |
| REQ-07 | `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:214-224,297-315,610-621` | `node --test tests/instaApi.test.ts` + `tsc --noEmit` | Formats valid payload into `#auto-json-input`, updates `Slide1`–`Slide5` preview, safely renders/copies string `caption` and `hashtags`. |
| REQ-08 | `carousel-maker-ui/src/services/instaApi.ts:176-237,298-333` | `node --test tests/instaApi.test.ts` | Rejects HTTP errors, network failures, timeouts (including during `response.json()`), invalid JSON, `slides`-only payloads, and non-object `slide1`–`slide5` without clearing prior valid JSON. |
| REQ-09 | `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:251-278,579-606` | `tsc --noEmit` + `oxlint` | Live root-object JSON parsing updates preview and offers **Auto-Repair JSON** via `jsonrepair`. |
| REQ-10 | `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:680-780` + `carousel-maker-ui/src/utils/exportCarousel.ts` | `vite build` + `oxlint` | Reuses `Slide1`–`Slide5` and `ErrorBoundary` with Grid View, Instagram Swiper, Fit/Actual toggle, and single/all PNG export. Live browser `html2canvas` export and live `insta-api` call are `NOT VERIFIED` (backend + browser not started in sandbox). |

## Review

- **Level**: `medium` (fresh independent two-pass review subagent, session model fallback).
- **Verdict**: Approved after post-review fix pass.
- **Findings fixed**:
  1. `validateGeneratedCarouselPayload` now requires at least one plain-object `slide1`–`slide5`, rejecting `slides`-only payloads and non-object truthy slide fields (proven failing first by updated `tests/instaApi.test.ts`).
  2. `AutoGeneratorPage` now guards `caption` and `hashtags` elements to strings before formatting/rendering/copying so malformed edits cannot crash outside `<ErrorBoundary>`.
  3. `fetchGeneratedCarouselJson` now classifies timeout and caller abort during `response.json()` as `TIMEOUT` / `AbortError` instead of `INVALID_RESPONSE` (proven failing first by 2 new tests).
  4. `AutoGeneratorPage` now flushes `latestJsonInputRef.current` to `localStorage` on unmount and writes immediately after API generation.
  5. `AppRouter` now accepts `#/auto/` and `#/auto/?...` trailing slashes.
  6. `AutoGeneratorPage` now sets `aria-invalid` / `auto-input-error` on `#auto-repo-url-input` only for `VALIDATION` errors.
  7. Updated spec test path drift (`tests/instaApi.test.ts`) and aligned `docs/carousel-auto-generator-setup.md`.
- **Rejected findings**: None (all concrete findings were valid and resolved).
- **Remaining unverified risks**:
  - Live end-to-end call against running `insta-api` (`http://localhost:8081/api/v1/carousels/json`) with real Gemini response and CORS headers: `NOT VERIFIED`.
  - Live browser visual/interactive rendering, `html2canvas` PNG downloads, and mobile tabs: `NOT VERIFIED`.
  - `npx tsc --noEmit` does not include `tests/instaApi.test.ts` (because `tsconfig.json` has `"include": ["src"]` and `@types/node` is not in `package.json`).

## Rulings

- `Ruling`: Use hash routing (`#/`, `#/auto`) instead of adding `react-router-dom` or editing `Dockerfile` — default Nginx image lacks SPA fallback, and user prohibited unnecessary changes to existing setup — cost if wrong: URLs include `#/auto` instead of clean `/auto`.
- `Ruling`: Place Node unit tests at `carousel-maker-ui/tests/instaApi.test.ts` instead of `src/` — keeps `tsconfig.json` green without installing `@types/node` or editing `package.json` — cost if wrong: `tests/` is not type-checked by `tsc --noEmit`.
- `Ruling`: Require at least one plain-object `slide1`–`slide5` in `validateGeneratedCarouselPayload` — `AutoGeneratorPage` reuses existing `Slide1`–`Slide5` components and cannot render polymorphic `slides` blocks yet — cost if wrong: future `slides`-only responses from `insta-api` will show an actionable error until the UI adds `SlideBlock` rendering.
