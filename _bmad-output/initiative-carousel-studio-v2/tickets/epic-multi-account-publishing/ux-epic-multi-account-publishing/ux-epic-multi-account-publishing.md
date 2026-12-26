---
title: "E02 — Multi-Account Publishing & Brand Kit Routing: Epic UX Design"
template: ux-epic
version: 1.0.0
status: final
created: "2026-12-27"
updated: "2026-12-27"
companions:
  - EXPERIENCE.md
sources:
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/tickets/story-studio-account-manager-scoped-ui.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/arch-epic-multi-account-publishing/contract.yaml
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/components/BrandKitBar.tsx
  - carousel-maker-ui/src/components/PublishToInstagramAction.tsx
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/pages/InsightsPage.tsx
  - carousel-maker-ui/src/utils/brandKitStore.ts
  - carousel-maker-ui/src/utils/workspaceSync.ts
---

# E02 — Multi-Account Publishing & Brand Kit Routing: Epic UX Design

## Table of Contents

- [Context and inherited system](#context-and-inherited-system) — Epic ticket, architecture contract, and read-only `DESIGN.md` inheritance.
- [Screens and IA](#screens-and-ia) — Surface inventory across `route-nav`, `BrandKitBar`, publish modals, `/queue`, and `/insights`.
- [Flows and journeys](#flows-and-journeys) — Links to protagonist flows (`UJ-2`) covering add, rotate, disconnect, delete, link, publish, and expiry recovery.
- [States and edge cases](#states-and-edge-cases) — Coverage summary for `400`/`409`/`503`/offline states and keyframe storyboards.
- [Component and visual deltas](#component-and-visual-deltas) — Existing token reuse and new shell components (`EXPERIENCE.md#component-patterns`).
- [Microcopy and accessibility](#microcopy-and-accessibility) — Human copy rules, zero-token boundary messaging, and keyboard/touch targets.
- [Mockups and visual references](#mockups-and-visual-references) — Promoted interactive prototype demonstrating all four epic surfaces.
- [System impact and deferred](#system-impact-and-deferred) — Upstream `DESIGN.md` adoption notes and post-`E02` deferrals.
- [Open questions](#open-questions) — Confirmed UX placement, filter, and `503` retry decisions (zero open blockers).

## Context and inherited system

This epic UX package covers the operator UI for [epic-multi-account-publishing.md](../epic-multi-account-publishing.md) (`E02` / `CAP-2` / `OKR-2`) and unblocks [story-studio-account-manager-scoped-ui.md](../tickets/story-studio-account-manager-scoped-ui.md) (Story `3`).

- **Governing contracts:** [arch-epic-multi-account-publishing.md](../arch-epic-multi-account-publishing/arch-epic-multi-account-publishing.md) (`AD-1`–`AD-7`) and [contract.yaml](../arch-epic-multi-account-publishing/contract.yaml). Spines win on any conflict.
- **Inherited design system:** [carousel-maker-ui/DESIGN.md](../../../../../carousel-maker-ui/DESIGN.md) (`Go-AI Tech Neon`, `0.2.0-alpha`) is inherited **read-only**. This epic omits a separate local `DESIGN.md` because every status, surface, accent, and typography token already exists in `carousel-maker-ui/DESIGN.md`.
- **Full UX contract:** [EXPERIENCE.md](EXPERIENCE.md) holds the canonical `#information-architecture`, `#key-flows`, `#state-patterns`, `#component-patterns`, `#microcopy-and-accessibility`, and `#mockups` sections for Story `3`.
- **Interactive mockup:** [mockups/multi-account-publishing-prototype.html](mockups/multi-account-publishing-prototype.html).

**Binding invariants affecting UI:**
- **Secret redaction (`INV-2`)** — Never render raw tokens, `tokenHint`, or unredacted `access_token=` strings in UI copy, badges, or error boxes.
- **Browser credential boundary (`INV-3`)** — Never persist Instagram access tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, `sessionStorage`, React Query cache, or client bundles.
- **Account-routed publishing (`INV-4`)** — Linked jobs and Brand Kits strictly show their bound account; warn before submit when the linked account is `EXPIRED` or `DISCONNECTED`.
- **Graceful backend degradation (`MVP INV-5`)** — API errors (`400`, `409`, `503`, offline) never discard local drafts, canvas edits, or Brand Kits.
- **Legacy preservation (`MVP INV-1`, `INV-6`)** — Keep `CAROUSEL` as the only format exposed in `E02` (no `SINGLE_IMAGE`, `STORY`, or `REEL` UI options).

## Screens and IA

Full table lives in [EXPERIENCE.md#information-architecture](EXPERIENCE.md#information-architecture).

| Surface | Reached from | Purpose | Covers REQ |
| --- | --- | --- | --- |
| **Route Nav `Accounts` button + health dot** | Persistent top `route-nav` (`AppRouter.tsx`) | Global entry to Account Manager from any route with worst-case health indicator | `E02-REQ-11` |
| **Instagram Accounts Modal** (`createPortal`) | `route-nav` `Accounts`, `BrandKitBar`, `/queue` header, `/insights` expiry banner | Zero-restart CRUD (`GET`/`POST`/`PATCH`/`DELETE /api/v1/instagram-accounts`), token rotation, disconnect, inline-confirm delete | `E02-REQ-11` |
| **Brand Kit Account Link UI** | `BrandKitBar` card, `Manage Brand Kits` modal, `New/Edit Brand Kit` modal | Bind/unlink `instagramAccountId` UUID on custom Brand Kits with offline-safe `IndexedDB` sync | `E02-REQ-12` |
| **Publish Route Summary** | `PublishToInstagramAction` modal (`/` & `/#/auto`) | Show resolved Brand Kit -> IG account route, warn on unhealthy account, lock `CAROUSEL` | `E02-REQ-12` |
| **New Generation Job Routing** | `/queue` `New Generation Job` form | Optional `Brand Kit` + `Instagram Account` selects (auto-locked when kit is linked) + `CAROUSEL` chip | `E02-REQ-12` |
| **Scoped `/queue` Filters & Badges** | `/queue` toolbar, cards, calendar events, `QueueJobDrawer` | Filter `All` or by `?instagramAccountId=<uuid>`; show `@handle`, `CAROUSEL`, or `Legacy global` badges and redacted errors | `E02-REQ-13` |
| **Scoped `/insights` Filters & Expiry Banners** | `/insights` top band & toolbar | Surface `EXPIRING_SOON` (`<= 7d`) / `EXPIRED` banners across all accounts; filter `GET /api/v1/analytics/summary?instagramAccountId=<uuid>` | `E02-REQ-13` |

- **Non-UI requirements:** Flyway migrations (`E02-REQ-01`), AES-GCM crypto (`E02-REQ-02`), backend CRUD/uniqueness/redaction (`E02-REQ-03`–`E02-REQ-05`), backend binding/snapshotting/resolver/scheduler/analytics (`E02-REQ-06`–`E02-REQ-10`) are owned by Stories `1` and `2`. Automated UI storage tests and `docs/specs/automation_spec.md` §3A/§3C/§3D sync (`E02-REQ-14`) are owned by Story `3`.

## Flows and journeys

Detailed numbered journeys live in [EXPERIENCE.md#key-flows](EXPERIENCE.md#key-flows):
1. **Connect & verify two Instagram accounts (`E02-REQ-11`, `INV-3`)** — Operator opens Account Manager from `route-nav`, adds Account A and Account B with write-only tokens, confirms zero browser storage persistence, and sees derived health badges.
2. **Rotate an expiring token & handle `503` missing master key (`E02-REQ-11`, `E02-REQ-13`)** — Operator clicks `Rotate token` from an `/insights` `EXPIRING_SOON` banner, recovers inline if `insta-api` returns `503`, and saves cleanly with zero restart.
3. **Delete guard (`409 Conflict`) -> Disconnect recovery (`E02-REQ-11`, `INV-4`)** — Operator attempts inline-confirmed delete on an account referenced by a `BrandKit` or `Job`, receives a plain-English `409` explanation, and uses the one-click `Disconnect instead` action to keep job history intact.
4. **Link Brand Kits & route publish/generation jobs (`E02-REQ-12`, `MVP INV-5`)** — Operator binds Kit A -> Account A and Kit B -> Account B in `BrandKitBar`, verifies the route in `PublishToInstagramAction` and `/queue` New Generation Job, and keeps editing safely offline.
5. **Inspect isolated `/queue` schedules & `/insights` metrics (`E02-REQ-13`, `OKR-2`)** — Operator filters `/queue` and `/insights` by Account A vs. `All`, identifies unlinked jobs via the `Legacy global` badge, and reads redacted `PUBLISH_FAILED` messages.

## States and edge cases

Full state matrix and `K0 -> K1 -> K2` keyframe storyboards live in [EXPERIENCE.md#state-patterns](EXPERIENCE.md#state-patterns). Every surface specifies:
- **Cold load** (skeleton shimmer matching `.brand-kit-skeleton` / `.insights-skeleton-block`)
- **Populated** (healthy, expiring, expired, disconnected, legacy unlinked)
- **Empty** (zero connected accounts, zero jobs/samples for selected account filter)
- **Validation / `400`** (missing `igUserId`/`handle`/`accessToken`, malformed timestamp, conflicting `disconnect + accessToken`)
- **Conflict / `409`** (duplicate `(tenant_id, ig_user_id)` on create, `ON DELETE RESTRICT` on delete with `Disconnect instead` pivot)
- **Service Unavailable / `503`** (missing/invalid `INSTAGRAM_TOKEN_ENCRYPTION_KEY` on create/rotate; form retains non-secret fields, clears token input only on explicit cancel/close/success)
- **Offline / network error** (`insta-api` unreachable; local drafts and Brand Kits remain editable in `IndexedDB`)
- **Focus & permission boundary** (write-only token input, focus trap, `Escape` dismissal layered inside inline-confirm bars)

## Component and visual deltas

Recorded in [EXPERIENCE.md#component-patterns](EXPERIENCE.md#component-patterns) referencing existing `carousel-maker-ui/DESIGN.md` tokens verbatim:
- **Health badges:** `{colors.status-success}` (`ACTIVE`), `{colors.status-warning}` (`EXPIRING_SOON`), `{colors.status-danger}` (`EXPIRED`), `{colors.neutral-muted}` (`DISCONNECTED`).
- **Format & legacy pills:** `{colors.tertiary}` hairline chip (`CAROUSEL`), `{colors.text-secondary}` hairline chip (`Legacy global`).
- **Filter pills:** Reuse `.queue-filter-pill` (`{colors.shell-card-solid}`, `{colors.tertiary}` active border, `{rounded.full}`) in a dedicated secondary `Account` filter row on both `/queue` and `/insights`.
- **Alert banners:** Reuse `.inline-banner-error` (`{colors.status-danger}`) for `EXPIRED` and amber warning variant (`{colors.status-warning}`) for `EXPIRING_SOON`.

## Microcopy and accessibility

Full copy table, Do/Don't examples, and keyboard/touch specs live in [EXPERIENCE.md#microcopy-and-accessibility](EXPERIENCE.md#microcopy-and-accessibility). Key rules:
- Lead token fields with explicit write-only messaging (`Encrypted server-side with AES-GCM; never saved in browser storage`).
- Use `Legacy global` (not `No account` or `Default`) so operators distinguish pre-`E02` env-credential jobs from broken linked jobs (`INV-4` vs. `INV-6`).
- Maintain `>= 40px` touch targets on desktop and `>= 44px` on `<= 640px` / `390px` mobile viewports, full `Escape` / `Tab` focus trapping on the Account Manager modal, and `role="alert"` / `role="status"` announcements for mutations and expiry banners.

## Mockups and visual references

- [mockups/multi-account-publishing-prototype.html](mockups/multi-account-publishing-prototype.html) — Interactive self-contained HTML prototype (inherits `Go-AI Tech Neon` tokens directly) covering all four tabs:
  1. **Account Manager Modal** — add, rotate token, disconnect, inline-confirm delete, plus live state simulator (`Populated`, `Empty`, `Loading`, `409 Conflict`, `503 Key Missing`, `API Offline`).
  2. **Brand Kit & Publish Routing** — `BrandKitBar` card, `Edit Brand Kit` account link selector, `Manage Brand Kits` linked badge, and `PublishToInstagramAction` route summary.
  3. **Publish Queue (`/queue`)** — account filter pills, New Generation Job routing, `CAROUSEL` / `Legacy global` badges, and redacted `PUBLISH_FAILED` error example.
  4. **Insights (`/insights`)** — automatic `EXPIRING_SOON` + `EXPIRED` alert banners with one-click `Rotate token`, plus account-scoped KPIs and breakdown bars.

## System impact and deferred

- **Parent `DESIGN.md` updates:** None required for `E02` — all colors, radii, typography, and surface tokens already exist in `carousel-maker-ui/DESIGN.md`. Optional upstream doc addition after Story `3` ships: document the shared `.ig-health-badge` and `.account-filter-row` patterns in `carousel-maker-ui/DESIGN.md` `## Components`.
- **Deferred past `E02`:**
  - `SINGLE_IMAGE`, `STORY`, and `REEL` format selectors and badges (`E03`, `E04`).
  - Meta OAuth popup / automatic long-lived token exchange (manual token entry/rotation covers `OKR-2` Excellent in `E02`).
  - Multi-tenant account ownership / RBAC UI (`auth-service` wiring deferred).
  - Server-side `instagramAccountId=legacy` query param (not in `contract.yaml`; client-side badge/optional local filter only).

## Open questions

None — all three UX decisions were confirmed on 2026-12-27:

1. **Account Manager placement (confirmed):** Persistent top `route-nav` `Accounts` button (with live worst-case health dot) opening a shared `createPortal` modal, plus contextual shortcuts in `BrandKitBar`, `/queue`, and `/insights`.
2. **`/queue` `Legacy global` pill behavior (confirmed):** Keep API-backed filter pills as `All` + connected accounts, label pre-`E02` unlinked jobs with a `Legacy global` badge, and include a client-side `Legacy global*` chip operating over the currently loaded range.
3. **`503` token input retention (confirmed):** Retain non-secret fields (`igUserId`, `handle`, `displayName`, `tokenExpiresAt`) and keep the ephemeral password DOM input intact on `503` for immediate retry; clear `accessToken` only on submit success, cancel, modal close, or unmount.
