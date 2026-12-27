---
title: "Studio account manager, Brand Kit linking, and scoped Queue/Insights UI"
ticket: 3
status: built
interactive: true
review: medium
baseline_revision: "299ac87f257fc430dc86cbe8031123f8e8192f0f"
---

# E02 Story 3 Result — Studio account manager, Brand Kit linking, and scoped Queue/Insights UI

## Summary

Connected `carousel-maker-ui` to Stories 1 and 2 via a shared `InstagramAccountsProvider`/`InstagramAccountsModal` accessible from `route-nav`, `BrandKitBar`, `/queue`, and `/insights`, Brand Kit `instagramAccountId` linking synced through `brandKitStore.ts`/`workspaceSync.ts`, routed `PublishToInstagramAction` and `/queue` New Generation Job requests (`CAROUSEL` only in E02), scoped `/queue` and `/insights` account filters with persistent `EXPIRING_SOON`/`EXPIRED` alert banners, and updated `docs/specs/automation_spec.md` §3A/§3C/§3D.

## Changes

- **New:**
  - `carousel-maker-ui/src/utils/instagramAccountHelpers.ts`
  - `carousel-maker-ui/src/context/InstagramAccountsContext.tsx`
  - `carousel-maker-ui/src/components/InstagramAccountsModal.tsx`
  - `carousel-maker-ui/src/styles/instagram-accounts.css`
  - `carousel-maker-ui/tests/multiAccount.test.ts`
- **Modified:**
  - `carousel-maker-ui/src/AppRouter.tsx`
  - `carousel-maker-ui/src/App.tsx`
  - `carousel-maker-ui/src/main.tsx`
  - `carousel-maker-ui/src/services/instaApi.ts`
  - `carousel-maker-ui/src/utils/brandKitStore.ts`
  - `carousel-maker-ui/src/utils/queueHelpers.ts`
  - `carousel-maker-ui/src/components/BrandKitBar.tsx`
  - `carousel-maker-ui/src/components/PublishToInstagramAction.tsx`
  - `carousel-maker-ui/src/components/QueueCalendarViews.tsx`
  - `carousel-maker-ui/src/components/QueueJobDrawer.tsx`
  - `carousel-maker-ui/src/pages/QueuePage.tsx`
  - `carousel-maker-ui/src/pages/InsightsPage.tsx`
  - `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`
  - `docs/specs/automation_spec.md`

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E02-REQ-11 | `AppRouter.tsx`, `InstagramAccountsContext.tsx`, `InstagramAccountsModal.tsx`, `instaApi.ts`, `instagramAccountHelpers.ts` | `multiAccount.test.ts` (`GET`/`POST`/`PATCH`/`DELETE`, `409`/`503`/`204`, `buildPatchMetadataPayload` omitted vs `null` + sub-minute preservation, `Reconnect` -> `Rotate token`, derived badges) | PASS (`tests 189, pass 189, fail 0`) |
| E02-REQ-12 | `brandKitStore.ts`, `BrandKitBar.tsx`, `PublishToInstagramAction.tsx`, `App.tsx`, `AutoGeneratorPage.tsx`, `QueuePage.tsx` | `multiAccount.test.ts` (Brand Kit UUID persistence/sync, 2-kit distinct routing, built-in kit omits `brandKitId`, unlinked/expired warnings, `submitCarouselJob`/`uploadCarouselSlides` payloads) | PASS |
| E02-REQ-13 | `QueuePage.tsx`, `QueueCalendarViews.tsx`, `QueueJobDrawer.tsx`, `InsightsPage.tsx` | `multiAccount.test.ts` (`?instagramAccountId=` query params, `linked`/`unlinked-kit`/`legacy` chips, `Legacy global*` predicate, alert splitting) | PASS |
| E02-REQ-14 | `docs/specs/automation_spec.md` §3A/§3C/§3D, `carousel-maker-ui/tests/multiAccount.test.ts` | `node --test tests/*.test.ts` (189/189), `npx tsc --noEmit` (0), `npx oxlint` (0 errors, 1 warning), `npm run build` (785ms); `insta-api` `.\gradlew.bat -p insta-api test` unchanged since `299ac87` (143/143) | PASS |
| INV-3 | TanStack Query in-memory cache (`InstagramAccountsContext.tsx`), explicit field allowlist in `validateInstagramAccount`, ephemeral password inputs cleared on submit/cancel/close/unmount | Bundle scan (`dist/assets/*.js`): `0` matches for `EAAG-`/`VITE_INSTAGRAM_TOKEN`/`encryptedAccessToken`/`tokenHint`; source scan confirms zero account token writes to `localStorage`/`sessionStorage`; `multiAccount.test.ts` `containsForbiddenCredentialKeys` | PASS |
| INV-2 / INV-4 | Redacted `errorMessage` rendered verbatim; custom unlinked kits warn instead of falling back to global env; linked kits lock route | `multiAccount.test.ts` | PASS |
| MVP INV-1 / INV-5 | Existing routes, `DeckFormat`/`SlideStripBar`, exports, and offline `IndexedDB` persistence preserved; `brandKitId`/`instagramAccountId`/`mediaFormat` omitted on legacy `validateCarouselJob`/`submitCarouselJob` calls | Full 189-test UI suite | PASS |
| Live browser DevTools storage, keyed 2-account lifecycle, `503` path & mobile viewport smoke check | `carousel-maker-ui/src/styles/instagram-accounts.css`, live Docker stack (`:3000`, `:8081`, Postgres 16) | Playwright (`1440×900`, `390×844`) + live API + Postgres query | **PASS:** Rebuilt `insta-api` (confirmed `CarouselResponse` exposes `brandKitId`, `instagramAccountId`, `mediaFormat`; `BrandKitResponse` exposes `instagramAccountId`); Postgres shows Flyway `V1` & `V2` applied (`success=t`), `19/19` jobs backfilled to `media_format='CAROUSEL'`. Unkeyed `503` path (`KEY_LEN=0`): clean boot, `503` alert, ephemeral input retention. Keyed 2-account run (`KEY_LEN=44`, `KEY_VER=1`): created `@live.acct.alpha` (`ACTIVE`, `201`) and `@live.acct.beta` (`EXPIRING_SOON`, `201`), verified duplicate `409`, token rotation (`200`), temp Brand Kit bind + in-use `DELETE 409`, scoped `/api/v1/carousels` (`0`) & `/api/v1/analytics/summary` (`0`), DB ciphertext prefix `v1:1:` (`has_plaintext=f`), `LEAKS_FOUND=0` in `insta-api` logs, live `/#/insights` expiry banner (`@live.acct.beta (3d left) expiring soon`), live `/#/queue` account filter (`19` -> `0`), temp kit unbind+`204`, and account deletes (`204`/`204`, back to `[]`). Full `localStorage`/`sessionStorage`/`IndexedDB`/cookie scan confirmed `0` sentinel tokens, `0` `EAAG`, `0` `encryptedAccessToken`, `0` `tokenHint`. `390×844` checks: `docOverflowX: false` on modal, `/#/queue`, `/#/insights`; fixed squished alert icon (`15×15`) & `.form-row-2` stacking (`gridCols: 254px`). |

## Review

- **Level:** `medium` (independent fresh read-only `research` subagent running `review-two-pass.md`, no author summary passed).
- **Verdict:** 0 high, 3 medium, 3 low (all 6 confirmed and fixed in one pass; zero rejected findings):
  1. `QueueCalendarViews.tsx` — Added `classifyJobAccountLabel` health dot + prefix + tooltip to Week view and `.ig-account-chip` + `.ig-format-chip` to Timeline view.
  2. `QueuePage.tsx` & `InsightsPage.tsx` — Reset `accountFilter` to `'ALL'` when `!isAccountsLoading && !isAccountsError && !accountsById.has(selectedId)` so deleting the last remaining account clears the filter cleanly.
  3. `BrandKitBar.tsx` — Added fallback `<option value={form.instagramAccountId}>Linked account (<short-id>) · offline/unavailable</option>` when a linked UUID is absent from loaded accounts.
  4. `InstagramAccountsModal.tsx` — Registered `keydown` listener in capture phase (`true`) and called `event.stopPropagation()` on `Escape`/`Tab` so stacked parent modals underneath do not close.
  5. `instagramAccountHelpers.ts` — Compared `draft.tokenExpiresAt.trim()` against `toIsoDatetimeInput(original.tokenExpiresAt)` in `buildPatchMetadataPayload` and `buildRotateTokenPayload` so untouched sub-minute timestamps are omitted; added unit test.
  6. `QueuePage.tsx` — Guarded optimistic `setQueryData` prepend on new job creation against `backendAccountFilter` and `LEGACY` filter.
- **Post-fix verification:** `node --test tests/*.test.ts` (`189/189`), `npx tsc --noEmit` (exit `0`), `npx oxlint` (0 errors, 1 warning: `react(only-export-components)` on `useInstagramAccounts`), `npm run build` (`785ms`, exit `0`).
- **Not verified:** Live browser DevTools storage inspection after adding/rotating 2 accounts against a running `insta-api`, and rendered mobile (`<= 640px` / `390px`) layout check.
