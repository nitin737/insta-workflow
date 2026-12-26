---
title: "Manage brand kit lifecycle with duplicate, guarded delete, contrast check, and offline recovery"
ticket: "2"
status: built
interactive: true
review: "medium"
baseline_revision: "c1befa960084076ead58205b34ae3c6a12f908f8"
---

# Manage brand kit lifecycle with duplicate, guarded delete, contrast check, and offline recovery — Result

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E02-REQ-05 | `carousel-maker-ui/src/utils/brandKitStore.ts` (`buildDuplicateBrandKitRecord`, `duplicate`), `carousel-maker-ui/src/hooks/useBrandKits.ts` (`duplicateKit`), `carousel-maker-ui/src/components/BrandKitBar.tsx` | `node --test` (in-memory + mock IDB single `readwrite` tx); live Chrome CDP | Duplicating `Go-AI Tech Neon` or custom kits creates a new record with unique `id`, `<name> (Copy)`, `isDefault: false`, and copied tokens without altering the source kit. |
| E02-REQ-06 | `carousel-maker-ui/src/utils/brandKitStore.ts` (`delete`), `carousel-maker-ui/src/hooks/useBrandKits.ts` (`deleteKit` returning `nextActiveKit`), `BrandKitBar.tsx`, `App.tsx`, `AutoGeneratorPage.tsx` | `node --test` (built-in & final-kit `VALIDATION` rejection, atomic single `readwrite` tx); live Chrome CDP (`SINGLE_KIT_GUARD`, inline confirm) | Delete opens an inline confirmation bar (never `window.confirm`), disables/rejects deleting built-in or final remaining saved kit, and re-points active kit & attached draft `brandKitId` using `nextActiveKit` without clearing canvas content. |
| E02-REQ-07 | `carousel-maker-ui/src/utils/brandKitStore.ts` (`computeRelativeLuminance`, `computeContrastRatio`, `evaluateContrastAa`), `BrandKitBar.tsx` | `node --test`; live Chrome CDP (`CONTRAST_CHECK`) | `#00ADD8` vs `#0B0F19` displays `7.27:1` `AA ✓`; `#1E293B` vs `#0B0F19` displays `1.30:1` `Low (< 4.5:1)` with guidance. Non-passing ratios floor to 2 decimals so `[4.495, 4.5)` never displays `4.50:1` beside `Low (< 4.5:1)`. |
| E02-REQ-08 | `carousel-maker-ui/src/hooks/useInstaApiStatus.ts`, `BrandKitBar.tsx`, `brand-kits.css` | `node --test` (quota error preservation on duplicate/delete; `probeInstaApiReachable` pre-abort/network/HTTP/timeout); live Chrome CDP (`INITIAL_EMPTY_OFFLINE`, `OVERSIZED_LOGO_BLOCKED`) | Renders loading shimmer (`prefers-reduced-motion` aware), empty starter state with `Create your first Brand Kit`, non-destructive `insta-api` offline banner, and oversized logo (`> 512 KB`) / quota error guards keeping prior kits intact. |
| E02-REQ-09 (OKR-5) | `carousel-maker-ui/src/utils/brandKitStore.ts`, `carousel-maker-ui/src/hooks/useBrandKits.ts` | `node --test` (simulated reload); live Chrome CDP (`AFTER_RELOAD`) | Exact surviving kit (`1 saved`, `Go-AI Tech Neon (Copy) (Copy)`) restores across hard reload. |
| INV-1 / INV-2 / INV-5 | `BrandKitBar.tsx`, `brand-kits.css`, `useInstaApiStatus.ts` | Live Chrome CDP (`rootPrimary: '#0b0f19'`, `leakInSlide: false`) | `BrandKitTokens` shape and `DESIGN.md` shell tokens remain untouched; zero editor chrome inside `#slide-N`; offline API degradation never blocks local Brand Kits. |

## Verification Commands

- `node --test` (in `carousel-maker-ui`): exited `0` (`107 pass, 0 fail, 29 suites`)
- `tsc --noEmit` (in `carousel-maker-ui`): exited `0`
- `npm run lint` (`oxlint`, in `carousel-maker-ui`): exited `0` (`0 warnings and 0 errors`, 44 files)
- `npm run build` (`vite build`, in `carousel-maker-ui`): exited `0` (`725ms`)
- Live headless Chrome CDP (`verify_brand_kits_2_2_cdp.mjs` against `vite preview`, intercepting `*localhost:8081*` with `ConnectionRefused`): exited `0`, `LIVE_CDP_2_2=PASS`, `0` console errors, `0` page errors

## Review

- **Level:** `medium` (fresh read-only `research` subagent; session model fallback — no custom `review_model` configured).
- **Verdict:** 0 `[HIGH]` / blocking defects; 1 `[MEDIUM]` and 5 `[LOW]` confirmed findings fixed (except backend health endpoint noted below) and re-verified:
  1. `[MEDIUM]` Fixed probe race and pre-aborted signal handling in `useInstaApiStatus.ts` (`activeProbeRef` aborting superseded/offline/unmounted probes and short-circuiting `options.signal?.aborted`).
  2. `[LOW]` Suppressed duplicate `role="alert"` banner inside the Manage Brand Kits modal when `modalError === storeError?.message`.
  3. `[LOW]` Returned `nextActiveKit` directly from `useBrandKits.deleteKit` so `App.tsx` and `AutoGeneratorPage.tsx` avoid stale `brandKits.kits` closure lookup when updating `handle`.
  4. `[LOW]` Floored non-passing contrast ratios in `evaluateContrastAa` to 2 decimals to prevent `4.50:1` next to `Low (< 4.5:1)` in `[4.495, 4.5)`.
  5. `[LOW]` Added focus move/restore to the Manage Brand Kits modal (`manageCloseRef` / `manageTriggerRef`), added `@media (prefers-reduced-motion: reduce)` for `.brand-kit-skeleton`, and merged the duplicate `@media (max-width: 560px)` blocks in `brand-kits.css`.
  6. Added unit tests covering `probeInstaApiReachable` and quota/write error preservation on `duplicate` / `delete`.
- **Deferred / follow-up:**
  - `useInstaApiStatus` currently probes `GET /api/v1/carousels` (top 20 jobs in DB) because `/actuator/health` lacks CORS config in `insta-api`; switching to a dedicated CORS-enabled `/api/v1/health` is left as a backend follow-up outside `carousel-maker-ui` scope.
  - Full `Tab` focus trap across both Brand Kit modals (and `default` duplicate check parity between IDB and in-memory repos) noted as low-priority polish.
