---
id: 3
type: story
title: "Studio account manager, Brand Kit linking, and scoped Queue/Insights UI"
parent: epic-multi-account-publishing
covers: ["E02-REQ-11", "E02-REQ-12", "E02-REQ-13", "E02-REQ-14"]
okrs: ["OKR-2"]
invariants: ["INV-2", "INV-3", "INV-4"]
context:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/EXPERIENCE.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/mockups/multi-account-publishing-prototype.html
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml
  - docs/specs/automation_spec.md
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/utils/brandKitStore.ts
  - carousel-maker-ui/src/utils/workspaceSync.ts
  - carousel-maker-ui/src/components/BrandKitBar.tsx
  - carousel-maker-ui/src/components/PublishToInstagramAction.tsx
  - carousel-maker-ui/src/components/QueueJobDrawer.tsx
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/pages/InsightsPage.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/services/instaApi.ts
after: [1, 2]
refined: true
hitl: false
risk: low
---

# Studio account manager, Brand Kit linking, and scoped Queue/Insights UI

## Description

Connect `carousel-maker-ui` to Stories `1` and `2` so operators add, rotate, disconnect, and delete Instagram accounts from Studio without restarting `insta-api`, link Brand Kits to `instagramAccountId` UUIDs, filter `/queue` and `/insights` per account with token-expiry alerts, and keep zero tokens in browser storage. Close `E02` by updating `docs/specs/automation_spec.md` §3A/§3C/§3D and confirming the `OKR-2` 2-account isolation check.

- **Account management (`INV-3`):** Manage `/api/v1/instagram-accounts` with derived health badges and inline `409`/`503` recovery while keeping tokens strictly write-only in transit (never stored in `IndexedDB`, `localStorage`, or client bundles).
- **Routing & filters (`OKR-2`):** Link Brand Kits (`BrandKitBar` + `workspaceSync.ts`), send `brandKitId`/`instagramAccountId`/`mediaFormat: 'CAROUSEL'` from `PublishToInstagramAction` and `/queue` New Generation Job, filter `/queue` and `/insights` by `instagramAccountId`, and surface `EXPIRING_SOON`/`EXPIRED` alert banners.
- **UX contract:** Grounded in [EXPERIENCE.md](../ux-epic-multi-account-publishing/EXPERIENCE.md) and the interactive prototype [multi-account-publishing-prototype.html](../ux-epic-multi-account-publishing/mockups/multi-account-publishing-prototype.html).

## Requirements

- **E02-REQ-11 — Studio Instagram account manager & browser credential boundary (`INV-3`, `OKR-2`):**
  - `AppRouter` shall render a persistent `Accounts` button (with a live worst-case health dot) in `route-nav` opening the shared `InstagramAccountsModal` without leaving the active route.
  - `BrandKitBar`, `/queue`, and `/insights` shall each provide a contextual trigger opening `InstagramAccountsModal`.
  - `carousel-maker-ui` shall consume `GET`/`POST`/`PATCH`/`DELETE /api/v1/instagram-accounts` to add accounts, edit metadata, rotate access tokens, disconnect accounts, and delete accounts via inline confirmation (never `window.confirm`) without restarting `insta-api`.
  - `carousel-maker-ui` shall send only changed keys on `PATCH` (explicit `null` only when clearing `displayName` or `tokenExpiresAt`), shall never combine `disconnected: true` with `accessToken`, and shall open the `Rotate Token` form for `Reconnect` instead of sending `{ "disconnected": false }` alone.
  - `carousel-maker-ui` shall display each account's derived health badge (`ACTIVE`, `EXPIRING_SOON`, `EXPIRED`, `DISCONNECTED`), `tokenConfigured`, and `tokenExpiresAt`.
  - IF `POST /api/v1/instagram-accounts` returns `409 Conflict`, THEN `carousel-maker-ui` shall display an inline duplicate-account conflict error while keeping non-secret inputs intact.
  - IF `DELETE /api/v1/instagram-accounts/{id}` returns `409 Conflict`, THEN `carousel-maker-ui` shall show an inline reference-guard message with a one-click `Disconnect instead` action.
  - IF `POST`/`PATCH` returns `503 Service Unavailable`, THEN `carousel-maker-ui` shall show an inline encryption-key configuration error while retaining non-secret fields and the ephemeral password input for immediate retry.
  - IF `insta-api` returns `400`, `409`, `503`, or a network error, THEN `carousel-maker-ui` shall preserve local drafts and Brand Kits (`MVP INV-5`).
  - `carousel-maker-ui` shall clear the ephemeral access token input on submit success, cancel, modal close, or unmount.
  - `carousel-maker-ui` shall never persist Instagram access tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, `sessionStorage`, React Query persisted cache, or client bundles.
- **E02-REQ-12 — Brand Kit account binding & publish/job routing (`INV-3`, `INV-4`, `MVP INV-5`):**
  - `BrandKitBar` and `workspaceSync.ts` shall let operators bind or unbind an optional `instagramAccountId` UUID on each Brand Kit while preserving offline-first `IndexedDB` sync when `insta-api` is unreachable.
  - `PublishToInstagramAction` (on `/` and `/#/auto`) and `/queue`'s New Generation Job form shall display the resolved route, locking the account when the Brand Kit is linked and warning on `EXPIRED`, `DISCONNECTED`, or unlinked custom kits.
  - `PublishToInstagramAction` and `/queue`'s New Generation Job form shall send optional `brandKitId` (omitted for built-in kits), `instagramAccountId` (omitted when null), and `mediaFormat: 'CAROUSEL'`.
- **E02-REQ-13 — Scoped `/queue` & `/insights` filters with expiry alerts (`OKR-2`):**
  - `/queue` shall render an account filter row (`All` + connected accounts querying `GET /api/v1/carousels?instagramAccountId=<uuid>`, plus a separated client-side `Legacy global*` chip over the loaded range).
  - `/queue` cards and `QueueJobDrawer` shall display `@handle` and `CAROUSEL` badges (or `Legacy global` when both IDs are null, `Unlinked kit` when only `brandKitId` is set).
  - `/queue` cards and `QueueJobDrawer` shall render redacted `PUBLISH_FAILED` error messages verbatim.
  - `/insights` shall render an account filter row querying `GET /api/v1/analytics/summary?instagramAccountId=<uuid>`.
  - `/insights` shall render persistent `EXPIRING_SOON` (`<= 7d`) and `EXPIRED` alert banners across all connected accounts regardless of active filter, each with a one-click `Rotate token` shortcut opening the account manager.
- **E02-REQ-14 (`OKR-2`) — Multi-account isolation verification & spec sync:**
  - Automated tests in `carousel-maker-ui` shall confirm two Brand Kits routed to distinct accounts produce `0` cross-account filter or payload mismatches and persist `0` tokens in browser storage (`INV-3`).
  - At `E02` close, `docs/specs/automation_spec.md` §3A/§3C/§3D shall document `/api/v1/instagram-accounts`, `Job.mediaFormat`, `brandKitId`, `instagramAccountId`, `SecretRedactor`, and Flyway migrations.
  - At `E02` close, all affected checks (`insta-api` `.\gradlew.bat test`; `carousel-maker-ui` `node --test`, `npx tsc --noEmit`, `npx oxlint`, `npm run build`) shall exit `0`.

## Invariants & Boundaries

- Binding invariants: `INV-2` (Secret redaction), `INV-3` (Browser credential boundary), `INV-4` (Account-routed publishing), `MVP INV-1` (existing Studio routes/exports unchanged), `MVP INV-5` (graceful backend degradation).
- Must not change: Existing `/` and `/#/auto` `E01` `DeckFormat`/`SlideStripBar` flows, draft recovery, or chrome-free PNG/ZIP/PDF exports (`MVP INV-2`). Do not add `SINGLE_IMAGE`, `STORY`, or `REEL` UI options (`E03`/`E04`).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-11 | Add account, duplicate `igUserId` (`409`), edit metadata (`PATCH` omitted vs. `null`), reconnect, rotate token, disconnect, delete in-use account (`409`), save without key (`503`), cancel/close modal | Derived badges update immediately; `POST 409` retains non-secret inputs; `DELETE 409` offers `Disconnect instead`; `Reconnect` opens `Rotate Token`; `503` retains non-secret fields + ephemeral password input for retry; token clears on success/cancel/close/unmount; zero tokens in `IndexedDB`/`localStorage`/`sessionStorage` | Unit/contract tests + live browser check |
| E02-REQ-12 | Bind Brand Kit A -> Account A, Brand Kit B -> Account B; test built-in kit (omits `brandKitId`) and `EXPIRED`/unlinked custom kit warning; submit upload/job offline and online | Requests carry matching `brandKitId`/`instagramAccountId`/`CAROUSEL` (built-in omits `brandKitId`); warnings prevent silent legacy fallback on custom kits; offline edits stay in `IndexedDB` without losing state | Unit/sync tests |
| E02-REQ-13 | Filter `/queue` (`All`, Account A, `Legacy global*`) and `/insights` (Account A) with accounts expiring in `+5d` and `-1h` | Only Account A jobs and metrics display; `EXPIRING_SOON`/`EXPIRED` banners persist regardless of active filter with `Rotate token` deep-link; unlinked jobs label `Legacy global` / `Unlinked kit` | Component/helper tests + live browser check |
| E02-REQ-14 | Inspect `automation_spec.md`, run all service tests/builds, inspect browser storage | Zero cross-account misroutes, zero leaked tokens, updated §3A/§3C/§3D, all checks exit `0` | Automated suite + live 2-account smoke check |

Verify: Run `node --test tests/*.test.ts`, `npx tsc --noEmit`, `npx oxlint`, and `npm run build` in `carousel-maker-ui/`; run `.\gradlew.bat test` in `insta-api/`; confirm `docs/specs/automation_spec.md` §3A/§3C/§3D reflects `E02` contracts; and inspect browser DevTools storage after creating/rotating two accounts to verify zero access tokens persist locally.

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/epic-multi-account-publishing.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- ux — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/EXPERIENCE.md`, sections `#information-architecture`, `#key-flows`, `#state-patterns`, `#component-patterns`, `#microcopy-and-accessibility`, `#mockups`
- mockup — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/mockups/multi-account-publishing-prototype.html`
- architecture — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md` (`AD-5`, `AD-7`)
- contract — `_bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml`
- spec — `docs/specs/automation_spec.md`, sections 3A, 3C, 3D

## Notes

- Decision: 2026-12-27 — UX companion finalized in `ux-epic-multi-account-publishing/` (`status: final`) and linked into `context:` and `References` (persistent `route-nav` `Accounts` button + modal, client-side `Legacy global*` chip on `/queue`, and `503` ephemeral token input retention until success/cancel/close/unmount). Story `3` marked `refined: true`.
- Keep `useInstaApiStatus` health probe clean if backend CORS/actuator health is revisited (carried from MVP `E02`).
