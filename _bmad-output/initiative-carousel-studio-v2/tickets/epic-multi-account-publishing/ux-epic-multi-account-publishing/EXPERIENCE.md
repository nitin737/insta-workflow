---
title: "E02 — Multi-Account Publishing & Brand Kit Routing: Experience Contract"
status: final
created: "2026-12-27"
updated: "2026-12-27"
epic: epic-multi-account-publishing
sources:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/ux-epic-multi-account-publishing.md
---

# E02 — Multi-Account Publishing & Brand Kit Routing: Experience Contract

> **Inheritance:** Read-only extension of [carousel-maker-ui/DESIGN.md](../../../../../carousel-maker-ui/DESIGN.md) (`Go-AI Tech Neon` `0.2.0-alpha`). All `{path.to.token}` references resolve directly against that file. Spines (`arch-epic-multi-account-publishing.md` and `contract.yaml`) win on any conflict.

## Information Architecture

| Surface | Reached from | Purpose | Covers REQ |
| --- | --- | --- | --- |
| **`route-nav` `Accounts` trigger** | Global top navigation bar (`AppRouter.tsx`) | Displays connected count and worst-case health dot; opens `InstagramAccountsModal` without leaving the active route | `E02-REQ-11` |
| **`InstagramAccountsModal`** | `route-nav` `Accounts`, `BrandKitBar` (`Manage accounts`), `/queue` header, `/insights` expiry banner (`Rotate token`) | Lists accounts from `GET /api/v1/instagram-accounts` and handles add (`POST`), edit/rotate/disconnect (`PATCH`), and inline-confirm delete (`DELETE`) with zero server restart | `E02-REQ-11` |
| **`BrandKitBar` active card & `Manage Brand Kits` list** | Left editor rail on `/` and `/#/auto` | Displays linked `@handle` pill (with health dot) or `Unlinked` hint beside existing swatch dots; preserves `IndexedDB` offline-first behavior | `E02-REQ-12` |
| **`BrandKitBar` New/Edit modal account link** | `New Kit` / `Edit` / `Customize` inside `BrandKitBar` | Selects optional `instagramAccountId` UUID (`None (unlinked)` or connected account); sends omitted/`null`/UUID via `workspaceSync.ts` | `E02-REQ-12` |
| **`PublishToInstagramAction` route summary** | `Publish / Schedule to Instagram` button on `/` and `/#/auto` | Shows resolved target account and `CAROUSEL` badge; allows account selection only when Brand Kit is unlinked; warns on `EXPIRED`/`DISCONNECTED` account | `E02-REQ-12` |
| **`/queue` New Generation Job routing fields** | `/queue` `New Generation Job` form | Adds optional `Brand Kit` and `Instagram Account` selects plus read-only `CAROUSEL` format indicator; auto-locks account when a linked Brand Kit is selected | `E02-REQ-12` |
| **`/queue` Account filter row & job badges** | `/queue` controls, calendar cards, list cards, `QueueJobDrawer` | Filters jobs via `GET /api/v1/carousels?instagramAccountId=<uuid>` (`All` omits param); badges each job with `@handle` + `CAROUSEL` or `Legacy global`, and shows redacted `PUBLISH_FAILED` errors | `E02-REQ-13` |
| **`/insights` Expiry alert banners & Account filter row** | `/insights` top band above Hero Grid | Shows persistent `EXPIRED` and `EXPIRING_SOON` (`<= 7d`) banners for **all** connected accounts; filters `GET /api/v1/analytics/summary?instagramAccountId=<uuid>` | `E02-REQ-13` |

**Navigation & boundary rules:**
- `route-nav` retains its existing 4 route links (`Classic Studio`, `Auto-Generate (API)`, `Publish Queue`, `Insights`) and adds `Accounts` on the right edge.
- Do not add a `/accounts` route in `E02` (the modal preserves unsaved Studio drafts and active `/queue` or `/insights` filters).
- Do not render `SINGLE_IMAGE`, `STORY`, or `REEL` options anywhere in `E02` UI (`INV-6`).
- All `instagram-accounts` server data lives strictly in TanStack Query memory cache (`['instagram-accounts']`); never configure query persistence to `localStorage` or `IndexedDB` (`INV-3`).

## Key Flows

### Flow 1 — Connect two Instagram accounts with zero browser-persisted tokens (`E02-REQ-11`, `INV-3`)
- **Protagonist:** Solo operator preparing `@go.bites` and `@neural.systems` for daily publishing.
- **Steps:**
  1. Operator clicks `Accounts` in the top `route-nav` bar.
  2. `InstagramAccountsModal` loads `GET /api/v1/instagram-accounts` and renders the Empty state.
  3. Operator clicks `Add Instagram Account`, enters `igUserId`, `handle`, optional `displayName`, write-only `accessToken`, and optional `tokenExpiresAt`.
  4. Operator clicks `Save Account` (`POST /api/v1/instagram-accounts`).
  5. Modal clears the `accessToken` input field to `""`, resets any visibility toggle to masked, invalidates `['instagram-accounts']`, and shows the new row with `ACTIVE` (or `EXPIRING_SOON` if `tokenExpiresAt <= now + 7d`).
  6. Operator repeats steps 3–5 for `@neural.systems`.
- **Climax beat:** Both accounts appear immediately in the registry and in Brand Kit / `/queue` / `/insights` selectors with zero server restart and `0` tokens stored in `IndexedDB`, `localStorage`, or `sessionStorage`.
- **Failure branches:**
  - Duplicate `(tenant_id, ig_user_id)` returns `409 Conflict`: modal keeps non-secret inputs intact, shows an inline `409` error banner naming the existing conflict, and prevents silent overwrite.
  - Missing or invalid `INSTAGRAM_TOKEN_ENCRYPTION_KEY` returns `503 Service Unavailable`: modal displays a server configuration banner instructing the operator to set the Base64 32-byte key on `insta-api` and retry.

### Flow 2 — Rotate an expiring token from an `/insights` alert (`E02-REQ-11`, `E02-REQ-13`)
- **Protagonist:** Solo operator inspecting weekly engagement on `/insights`.
- **Steps:**
  1. Operator opens `/insights`; the page fetches both `GET /api/v1/analytics/summary` and `GET /api/v1/instagram-accounts`.
  2. An `EXPIRING_SOON` warning banner appears above the hero KPI grid (`@neural.systems token expires in 4 days`).
  3. Operator clicks `Rotate token` inside the banner.
  4. `InstagramAccountsModal` opens directly with `@neural.systems` expanded in its inline `Rotate Token` form (focus moves to the password input).
  5. Operator pastes a new long-lived Meta token and optionally updates `tokenExpiresAt`, then clicks `Save New Token` (`PATCH /api/v1/instagram-accounts/{id}`).
  6. On `200 OK`, the token input clears, the row badge changes to `ACTIVE`, and the `/insights` banner dismisses automatically.
- **Climax beat:** Operator refreshes an expiring account in 2 clicks without leaving `/insights` or resetting the selected account filter.
- **Failure branches:**
  - `503 Service Unavailable` leaves the account's previous status intact and displays an inline recovery message telling the operator the server master key is missing or invalid.
  - `400 Bad Request` displays the API `{"error": "..."}` text inline without closing the rotation form.

### Flow 3 — Guarded delete (`409 Conflict`) and Disconnect pivot (`E02-REQ-11`, `INV-4`)
- **Protagonist:** Solo operator retiring an old Instagram account that still owns published jobs.
- **Steps:**
  1. Operator clicks `Delete` on `@cloud.ops` inside `InstagramAccountsModal`.
  2. An inline confirmation bar replaces the row footer (`Delete @cloud.ops?` with `Cancel` and `Confirm Delete` — never `window.confirm`).
  3. Operator clicks `Confirm Delete` (`DELETE /api/v1/instagram-accounts/{id}`).
  4. `insta-api` returns `409 Conflict` because a `BrandKit` or historical `Job` references `@cloud.ops` (`ON DELETE RESTRICT`).
  5. Row shows an inline `409` error explaining the reference guard alongside a one-click **`Disconnect instead`** button.
  6. Operator clicks `Disconnect instead` (`PATCH /api/v1/instagram-accounts/{id}` with `{ "disconnected": true }`).
- **Climax beat:** Account transitions to `DISCONNECTED` (`tokenConfigured: false`), clearing the server-side ciphertext while preserving historical job links and `/insights` attribution.
- **Failure branches:**
  - If the account has **no** referencing Brand Kits or Jobs, `DELETE` returns `204 No Content`, removes the row, and updates the active filter pill (falling back to `All` if the deleted account was selected).
  - Attempting to reconnect without providing a new `accessToken` is blocked in UI: `Reconnect` opens the `Rotate Token` form instead of sending `{ "disconnected": false }` alone.

### Flow 4 — Bind Brand Kits & route publish / generation jobs (`E02-REQ-12`, `MVP INV-5`)
- **Protagonist:** Solo operator switching between Brand Kit A (`@go.bites`) and Brand Kit B (`@neural.systems`).
- **Steps:**
  1. Operator opens `Edit` on Brand Kit A in `BrandKitBar`.
  2. Operator selects `@go.bites` in `Linked Instagram Account` and clicks `Save Changes`.
  3. `BrandKitBar` updates local `IndexedDB` with `instagramAccountId` only (zero tokens) and syncs `PUT /api/v1/brand-kits/{id}` via `workspaceSync.ts`.
  4. Operator clicks `Publish / Schedule to Instagram` on `/` or `/#/auto`.
  5. `PublishToInstagramAction` displays a **Publishing Route** card showing `Brand Kit A -> @go.bites` (`ACTIVE`) and `CAROUSEL`.
  6. Operator submits; `POST /api/v1/carousels/upload` carries `brandKitId`, `instagramAccountId`, and `mediaFormat: 'CAROUSEL'`.
  7. In `/queue`, the `New Generation Job` form lets the operator pick Brand Kit B; the `Instagram Account` select auto-locks to `@neural.systems` and sends matching fields on `POST /api/v1/carousels`.
- **Climax beat:** Two Brand Kits route deterministically to separate Instagram accounts with zero cross-account misroutes (`OKR-2`).
- **Failure branches:**
  - **Offline save:** If `insta-api` is unreachable during Brand Kit save, the `instagramAccountId` UUID persists in `IndexedDB` and syncs on reconnect; the UI displays the existing offline banner without losing edits.
  - **Unhealthy linked account warning:** If Brand Kit A links to an `EXPIRED` or `DISCONNECTED` account, `PublishToInstagramAction` and `/queue` New Generation Job show an amber warning explaining the job will save, but publishing will fail with `PUBLISH_FAILED` until the token is rotated.
  - **Unlinked custom Brand Kit:** Shows an explicit note (`Unlinked kit — select an account or link this kit first; publishing without an account fails closed with PUBLISH_FAILED`). Never silently falls back to the legacy global account (`INV-4`).

### Flow 5 — Filter `/queue` and `/insights` per account (`E02-REQ-13`, `OKR-2`)
- **Protagonist:** Solo operator auditing scheduled posts and engagement breakdown per brand.
- **Steps:**
  1. Operator opens `/queue` and sees the `Account` filter pill row (`All`, connected `@handle` pills, plus client-side `Legacy global*` chip).
  2. Operator clicks `@go.bites`; `/queue` refetches `GET /api/v1/carousels?instagramAccountId=<uuid>` (preserving active `from`/`to` range and status filter).
  3. Job cards, calendar cells, and `QueueJobDrawer` display `@go.bites` + `CAROUSEL` badges. Switching back to `All` shows pre-`E02` unlinked jobs labeled `Legacy global`.
  4. Operator navigates to `/insights` and clicks `@neural.systems` in the `Account` filter row; `/insights` refetches `GET /api/v1/analytics/summary?instagramAccountId=<uuid>`, updating `Total Samples`, `Recommended Next Pillar`, `Top Pillar Avg`, `Top Tone Avg`, and breakdown bars.
- **Climax beat:** Schedules, failures, and engagement recommendations stay strictly isolated per account.
- **Failure branches:**
  - If a linked job hits `PUBLISH_FAILED`, the card and `QueueJobDrawer` show the redacted `errorMessage` (e.g., `access_token=[REDACTED]`) without ever displaying raw tokens.
  - If the selected account is removed from the registry elsewhere, the UI resets the filter cleanly to `All` instead of leaving an invalid UUID query.

## State Patterns

### Cross-surface state matrix

| Surface | Cold load | Populated | Empty | Validation / `400` | Conflict / `409` | Key missing / `503` | Offline / Network error | Focus & Security |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`InstagramAccountsModal`** | 2 shimmer rows (`.brand-kit-skeleton--card`), `aria-busy="true"` | Rows sorted by `handle` with derived health badge, `tokenConfigured`, `tokenExpiresAt`, actions (`Rotate token`, `Edit`, `Disconnect` / `Reconnect`, `Delete`) | Dashed empty card explaining multi-account routing + `Add Instagram Account` CTA | Inline `.publish-error-box` with API `error` message; form remains open with non-secret inputs intact | Inline error naming duplicate `igUserId` (create) or referencing BrandKit/Job guard (delete) + one-click `Disconnect instead` button | Inline config alert referencing `INSTAGRAM_TOKEN_ENCRYPTION_KEY` (Base64 32-byte key); non-secret fields and ephemeral password input retained for immediate retry | Non-blocking banner noting `insta-api` is unreachable; local drafts and Brand Kits remain intact | `role="dialog"`, `aria-modal="true"`, focus trap, `Escape` closes inline bar first then modal; password input cleared on save/cancel/close/unmount |
| **`BrandKitBar` account link** | Matches existing `.brand-kit-skeleton` | Shows linked `@handle` pill + health dot on card/list; dropdown lists `None (unlinked)` + connected accounts with status suffix | Shows `No accounts connected` helper + `Manage accounts` shortcut link | Inline `.publish-error-box` if server rejects UUID with `400` | N/A | N/A | Keeps local `instagramAccountId` UUID in `IndexedDB` and shows `Linked account (<short-id>) · offline` | Never stores token or account secret in `BrandKit` object (`INV-3`) |
| **`PublishToInstagramAction`** | Inherits loaded accounts | Route summary card: `Brand Kit -> @handle` + health badge + `CAROUSEL` chip | If no accounts and a built-in kit is active (no `brandKitId`), notes `Legacy global env account`; an unlinked custom kit warns that publishing fails closed with `PUBLISH_FAILED` | Blocks submit and shows inline error on missing topic/invalid date or `400` mismatch | N/A | N/A | Existing error box preserves canvas state | Never sends conflicting `brandKitId` + different `instagramAccountId` |
| **`/queue` New Job & Filter Row** | Filter row shows `All` + subtle loading dot while accounts load | `All` + `@handle` pills (with health dot on warning/error/disconnected); cards show `@handle` + `CAROUSEL` or `Legacy global` | Filtered empty state names selected `@handle` + `Show All Accounts` button | Inline `.queue-action-error` on `400` (e.g., invalid UUID or mismatch) | N/A | N/A | Existing `.queue-banner` keeps local drafts safe; disables account creation until online | Account filter resets to `All` if UUID disappears; errors render redacted text only |
| **`/insights` Alert Banners & Filter Row** | Existing `InsightsLoadingSkeleton`; banners wait for accounts query | `EXPIRED` (danger) and `EXPIRING_SOON` (warning) banners above Hero Grid; account pills scope summary KPIs & bars | Zero-sample state names selected `@handle` (e.g., `No post insights captured yet for @neural.systems`) + `Show All Accounts` | Inline error if query fails with `400` | N/A | N/A | Existing `.insights-error-banner` keeps local drafts intact; omits false expiry alerts when accounts API fails | Banners always evaluate **all** accounts regardless of active filter pill |

### Keyframe storyboards (in-place transitions)

#### Storyboard A — Inline-confirm Delete -> `409 Conflict` -> `Disconnect instead`
- **`K0` Default row:** `@cloud.ops` shows `ACTIVE` badge and compact action row (`Rotate token`, `Edit`, `Disconnect`, `Delete`).
- **`K1` Confirm armed:** Clicking `Delete` expands an inline `.draft-confirm-bar` directly below the row (`Delete @cloud.ops? No linked Brand Kits or jobs may reference it.` + `Cancel` / `Confirm Delete`).
- **`K2` Loading:** Clicking `Confirm Delete` sets `Confirm Delete` to `Deleting…` with spinner and disables sibling row actions for that account.
- **`K3` `409 Conflict`:** Row replaces confirm bar with an inline `.publish-error-box` containing the server message, `Dismiss`, and a primary-contrast **`Disconnect instead`** button.
- **`K4` Disconnected:** Clicking `Disconnect instead` runs `PATCH { disconnected: true }`, updates badge to `DISCONNECTED`, sets `Token: Not configured`, and displays a brief `role="status"` confirmation (`@cloud.ops disconnected. Job history preserved.`).

#### Storyboard B — Token Rotation with `503` Recovery
- **`K0` Alerted row:** `@neural.systems` displays `EXPIRING SOON · 4d` badge (also shown in `/insights` top warning banner).
- **`K1` Form expanded:** Clicking `Rotate token` opens the inline rotation panel below the row with masked `accessToken` input (focused) and optional `tokenExpiresAt` input.
- **`K2` `503` error:** Submitting without a configured server key shows inline `.publish-error-box`: *"Server encryption key unavailable (HTTP 503). Set INSTAGRAM_TOKEN_ENCRYPTION_KEY on insta-api and retry."* Non-secret fields and the ephemeral password input remain intact so the operator can retry immediately without retyping metadata or re-pasting the token.
- **`K3` Success:** Submitting after key configuration clears `accessToken` to `""`, collapses the rotation panel, flips badge to `ACTIVE`, updates `Token updated: just now`, and clears the `/insights` banner automatically.

## Component Patterns

All visual tokens reference [carousel-maker-ui/DESIGN.md](../../../../../carousel-maker-ui/DESIGN.md) read-only.

### 1. Account Manager Trigger (`route-nav`)
- **Placement:** Right-aligned inside `.route-nav` (`min-height: 44px`, `{colors.shell-nav}`).
- **Anatomy:** `Users`/`Instagram` icon (14px) + `Accounts` label + live 8px status dot reflecting the worst derived state across connected accounts:
  - Any `EXPIRED` -> `{colors.status-danger}` (`#F87171`)
  - Else any `EXPIRING_SOON` -> `{colors.status-warning}` (`#FBBF24`)
  - Else any `ACTIVE` -> `{colors.status-success}` (`#34D399`)
  - Else (empty or all `DISCONNECTED`) -> `{colors.neutral-muted}` (`#94A3B8`)
- **Responsive (`<= 640px`):** Keep label concise (`Accounts`) with `>= 44px` tap height; do not overflow horizontally.

### 2. Derived Health Badge (`.ig-health-badge`)
- **Typography:** `{typography.ui-label}` (`JetBrains Mono`, `0.68rem`, uppercase, `letter-spacing: 0.08em`), `rounded: {rounded.sm}` (`6px`), 6px leading status dot + text label.
- **Mapping (exact server `status` values from `contract.yaml`):**
  - `ACTIVE`: text `{colors.status-success}`, bg `rgba(52, 211, 153, 0.12)`, border `rgba(52, 211, 153, 0.36)`, label `ACTIVE`.
  - `EXPIRING_SOON`: text `{colors.status-warning}`, bg `rgba(251, 191, 36, 0.12)`, border `rgba(251, 191, 36, 0.4)`, label `EXPIRING SOON · Xd` (client computes `days = max(0, ceil((expiresAt - now) / 86400000))`; shows `< 24h` when `< 1 day`).
  - `EXPIRED`: text `{colors.status-danger}`, bg `rgba(248, 113, 113, 0.12)`, border `rgba(248, 113, 113, 0.45)`, label `EXPIRED`.
  - `DISCONNECTED`: text `{colors.neutral-muted}`, bg `rgba(148, 163, 184, 0.12)`, border `rgba(148, 163, 184, 0.28)`, label `DISCONNECTED`.
- Never show a token suffix, masked last-4 chars, or `tokenHint` (`INV-2`).

### 3. `InstagramAccountsModal`
- **Shell:** Reuse `.publish-modal-backdrop` and `.publish-modal` (`max-width: 720px`, `{colors.primary}`, border `rgba(0, 173, 216, 0.35)`, `{rounded.md}`).
- **Header:** Title `Instagram Accounts`, subtitle `Encrypted server-side with AES-GCM. Tokens are never saved in browser storage.`, close button, and primary `Add Account` button.
- **Write-only token field rules:**
  - Use `<input type="password" autoComplete="new-password" spellCheck={false} />`.
  - Optional `Show` / `Hide` eye toggle resets to `password` (masked) on blur, submit, or close.
  - Clear React input state to `""` immediately on `201`/`200` success, `Cancel`, modal close, and unmount.
- **PATCH payload hygiene:**
  - Send only changed keys (`JsonNode` semantics in `contract.yaml`).
  - Send explicit `null` only when the operator clears `displayName` or `tokenExpiresAt`.
  - Never send both `disconnected: true` and `accessToken` in the same request.
- **Delete action:** Always uses inline `.draft-confirm-bar`; never `window.confirm`. On `409 Conflict`, display the `Disconnect instead` shortcut.
- **Storage boundary chip:** Compact subtle footer line reading `Browser boundary: Only account IDs & handles are held in memory — zero tokens in localStorage or IndexedDB.`

### 4. `BrandKitBar` Account Link UI
- **Sidebar card (`.brand-kit-card`):** Below `.brand-kit-sub`, show a compact single-line account chip:
  - Linked: 7px health dot + `@handle` (clicking opens `Edit` or `Manage accounts`).
  - Unlinked custom kit: `No IG account linked` (muted) with subtle `Link` trigger.
  - Built-in kit: `Built-in · Legacy env` (only when unmodified).
- **Manage Brand Kits modal list:** Render the same compact linked chip inside each `.draft-list-item` meta row.
- **New/Edit Brand Kit modal:** Add a full-width `Linked Instagram Account` `<select>` directly below `Font Pairing`:
  - Options: `None (unlinked)`, followed by connected accounts (`@handle` or `@handle (EXPIRING SOON)` / `(EXPIRED)` / `(DISCONNECTED)`).
  - Helper text: `Applies to new jobs only. Queued and approved jobs keep their snapshotted account.`
  - Warning box when selecting an `EXPIRED` or `DISCONNECTED` account: `This account cannot publish right now. Rotate its token before approving jobs.`
  - Footer subtitle update: Change existing `Stored locally in IndexedDB; applies strictly to slide frames and exports.` to clarify `Visual tokens sync to IndexedDB + insta-api. Only the account ID link is saved — never access tokens.`

### 5. `PublishToInstagramAction` & `/queue` New Generation Job Routing
- **`PublishToInstagramAction` modal:**
  - Add a compact **Publishing Route** block above `Topic`:
    - Displays active Brand Kit name, resolved target `@handle` + health badge (or `Legacy global env account` when both kit and account are null), and a locked `CAROUSEL` badge (`{colors.tertiary}`).
    - When the active Brand Kit is **unlinked**, show an optional `Instagram Account` `<select>` so the operator can route explicitly without editing the kit.
    - When the active Brand Kit is **linked**, display the bound account as read-only (`Routed by Brand Kit`) to prevent `400` mismatch errors (`contract.yaml`).
  - Send `brandKitId` (omit for built-in kit), `instagramAccountId` (omit when null), and `mediaFormat: 'CAROUSEL'` in the upload request.
- **`/queue` New Generation Job form:**
  - Add two compact fields to `.queue-new-job-grid`:
    - `Brand Kit (optional)`: `None (legacy global)` + synced Brand Kits.
    - `Instagram Account (optional)`: auto-locked to the chosen Brand Kit's account when linked; selectable (`Legacy global (env)` + connected accounts) when unlinked.
  - Display a read-only `Format: CAROUSEL` pill beside the `Queue Job` button (no dropdown in `E02`).

### 6. Account Filter Pill Row (`/queue` & `/insights`)
- Reuse `.queue-filter-pill` (`{colors.shell-card-solid}`, `{colors.tertiary}` active border, `{rounded.full}`, `min-height: 36px` desktop / `44px` mobile).
- Place as a clearly labeled secondary bar (`Account:`) directly under status pills on `/queue` and directly below expiry alert banners on `/insights`.
- **Pills:** `All` + one pill per connected account showing `@handle` and a 6px health dot (omit dot or show green dot for `ACTIVE`, amber for `EXPIRING_SOON`, red for `EXPIRED`, slate for `DISCONNECTED`).
- **`/queue` client-side chip:** Add a visually separated `Legacy global*` chip filtered client-side over the loaded `All` range (no backend query parameter).
- **Mobile (`<= 640px`):** Single horizontally scrollable row (`overflow-x: auto; flex-wrap: nowrap; -webkit-overflow-scrolling: touch`).

### 7. Job Account, Format & `Legacy global` Badges (`/queue`)
- Every job card (List view), timeline row, and `QueueJobDrawer` header displays:
  - Format chip: `CAROUSEL` (`rgba(0, 173, 216, 0.1)`, text `{colors.tertiary}`, border `rgba(0, 173, 216, 0.3)`).
  - Account chip:
    - When `job.instagramAccountId != null`: `@handle` (resolved from accounts list; falls back to `Account <first-8-chars>` if deleted/offline).
    - When `job.instagramAccountId == null && job.brandKitId == null`: `Legacy global` (`rgba(148, 163, 184, 0.12)`, text `{colors.text-secondary}`, border `rgba(255, 255, 255, 0.16)`, tooltip `Uses global INSTAGRAM_USER_ID / INSTAGRAM_ACCESS_TOKEN`).
    - When `job.instagramAccountId == null && job.brandKitId != null`: `Unlinked kit` (`{colors.status-warning}` tint, tooltip `Brand Kit has no Instagram account — publish fails closed`).
- Calendar Month/Week event pills: show a tiny leading 6px account color/health dot + concise `@handle` or `Legacy` prefix only when room permits (`title` tooltip shows full handle + `CAROUSEL`).
- `PUBLISH_FAILED` error boxes render `job.errorMessage` verbatim (already redacted by `SecretRedactor` to `access_token=[REDACTED]`).

### 8. Expiry Alert Banners (`/insights`)
- Render above `.insights-hero-grid` whenever `GET /api/v1/instagram-accounts` returns any account with `EXPIRING_SOON` or `EXPIRED`.
- **`EXPIRED` banner** (danger, `.inline-banner-error` / `{colors.status-danger}`): Lists affected `@handle`(s), states *"Publishing and analytics collection are paused for these accounts until you rotate their token."*, and provides a `Rotate token` button targeting the first expired account.
- **`EXPIRING_SOON` banner** (warning, `rgba(251, 191, 36, 0.12)` / border `{colors.status-warning}`): Lists affected `@handle`(s) with remaining countdown (e.g., `4d left`, `< 24h left`), states *"Rotate before expiry to avoid PUBLISH_FAILED jobs."*, and provides a `Rotate token` button.
- Banners are **not** filtered out when the operator selects a different healthy account pill (`OKR-2`).
- When zero accounts are `EXPIRED` or `EXPIRING_SOON`, omit both banners cleanly (no green "All good" noise banner).

## Microcopy and Accessibility

### Copy Do / Don't

| Context | Do (Natural Operator Copy) | Don't |
| --- | --- | --- |
| Token field label & helper | `Access Token (write-only)` — `Encrypted server-side with AES-GCM. Never stored in this browser.` | `Paste token here (saved locally)` or showing last 4 chars |
| Unlinked pre-E02 jobs | `Legacy global` (`Uses env account`) | `Unassigned` or `Default` |
| Unlinked custom Brand Kit | `Unlinked kit — link an account before publishing` | `Falls back to global account` (violates `INV-4`) |
| `409` delete conflict | `Cannot delete @cloud.ops while Brand Kits or jobs reference it. Disconnect it instead to revoke its token and keep job history.` | `HTTP 409 Conflict` |
| `503` missing encryption key | `Token encryption is not configured on insta-api (HTTP 503). Set INSTAGRAM_TOKEN_ENCRYPTION_KEY (Base64 32-byte key) and retry.` | `Internal server error` |
| Rebinding a Brand Kit | `Applies to new jobs only. Queued and approved jobs keep their snapshotted account.` | `All jobs updated` |
| `EXPIRING_SOON` banner | `@neural.systems token expires in 4 days. Rotate now to avoid failed publishes.` | `WARNING: tokenExpiresAt <= now + 7d` |
| `EXPIRED` banner | `@cloud.ops token has expired. Publishing is paused until you rotate it.` | `Token status: EXPIRED` |
| Disconnected confirmation | `@cloud.ops disconnected. Stored token cleared; job history preserved.` | `Account deleted` |

### Accessibility & responsive targets
- **Keyboard & focus:**
  - `InstagramAccountsModal` traps `Tab`/`Shift+Tab` inside the dialog, moves initial focus to the close button (or `accessToken` input when opened from `Rotate token`), and restores focus to the trigger button on close.
  - `Escape` closes an active inline confirm bar or rotation sub-form first, and closes the modal only on a second press.
- **Screen-reader announcements:**
  - `role="alert"` on `400`/`409`/`503` error boxes, inline delete confirmation bars, and `EXPIRED` banners.
  - `role="status" aria-live="polite"` on `EXPIRING_SOON` banners, save/disconnect notices, and loading skeletons.
  - `aria-pressed` on every account filter pill in `/queue` and `/insights`.
- **Contrast & legibility:**
  - Inherit `Go-AI Tech Neon` dark surfaces (`{colors.primary}` / `{colors.shell-card-solid}`); status text uses lightened semantic hues (`#34D399`, `#FBBF24`, `#F87171`, `#CBD5E1`) giving `>= 6:1` contrast against `#0B0F19` / `#111827`.
  - Danger and warning states never rely on color alone — always pair colored dots/borders with explicit uppercase text labels (`ACTIVE`, `EXPIRING SOON`, `EXPIRED`, `DISCONNECTED`).
- **Touch targets:** Minimum `40px` height for desktop interactive controls; `44px` minimum height on `<= 640px` / `390px` viewports. Zero horizontal overflow on modal forms, filter rows, and alert banners.

## Mockups

- [multi-account-publishing-prototype.html](mockups/multi-account-publishing-prototype.html) — Self-contained interactive HTML/CSS/JS prototype anchored to `carousel-maker-ui/DESIGN.md` tokens. Demonstrates:
  - **Account Manager Modal:** Add account, rotate token (with password mask toggle & auto-clear), disconnect, inline-confirm delete, plus live simulator controls for `Populated`, `Empty`, `Loading`, `409 Conflict`, `503 Key Missing`, and `API Offline`, alongside a live `Browser Storage Audit` readout showing `0` tokens persisted.
  - **Brand Kit & Publish Routing:** `BrandKitBar` sidebar card, `Manage Brand Kits` linked chips, `Edit Brand Kit` account selector (with `EXPIRED` warning & snapshot helper copy), and `PublishToInstagramAction` route summary (`CAROUSEL` locked).
  - **Publish Queue (`/queue`):** Account filter pills, New Generation Job routing (`Brand Kit` + auto-locked `Instagram Account` + `CAROUSEL` pill), job cards showing `@handle`, `CAROUSEL`, `Legacy global`, `Unlinked kit`, and redacted `PUBLISH_FAILED` error (`access_token=[REDACTED]`).
  - **Insights (`/insights`):** Automatic `EXPIRED` + `EXPIRING_SOON` alert banners with working one-click `Rotate token` deep-link into the Account Manager tab, plus account-scoped hero metrics and breakdown bars.
