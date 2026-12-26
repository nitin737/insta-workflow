---
type: epic
title: "Multi-Account Publishing & Brand Kit Routing"
parent: initiative-carousel-studio-v2
covers: ["CAP-2"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5", "INV-7"]
sources:
  - _bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
companions:
  - _bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md
  - docs/specs/automation_spec.md
after: []
refined: false
risk: medium
---

# Multi-Account Publishing & Brand Kit Routing

## Description

Replace the single global `InstagramProperties` account binding with an `InstagramAccount` registry so each Brand Kit routes publishing, scheduling, retries, and insights to its own Instagram account with safe credential storage and zero cross-account misroutes. Exposes `Job.mediaFormat` and account-routed publishing consumed by `E03` and `E04`.

## Outcome

A solo operator binds `>= 2` Brand Kits to distinct Instagram accounts and schedules, publishes, and inspects isolated metrics per account with explicit token-expiry alerts and zero raw secret leaks.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Multi-account publish isolation | `1` global env account (`InstagramProperties`) | `>= 2` Brand Kits routed to distinct IG accounts (dry-run or live) with `0` cross-account misroutes | Per-account schedule filtering in `/queue` and per-account breakdown in `/insights` with automatic token-expiry alert | Add or rotate a new IG account connection from Studio with zero server restart | Automated isolation tests + live 2-account dry-run/publish check at `E02` close | TBD at refinement |

## Invariants

- **INV-1 — Secret storage:** `insta-api` shall store Instagram account access tokens encrypted at rest or resolved from named server environment variables.
- **INV-2 — Secret redaction:** `insta-api` shall omit raw Instagram access tokens from every API response, error payload, and log entry.
- **INV-3 — Browser credential boundary:** `carousel-maker-ui` shall never persist Instagram access tokens, app secrets, or encryption keys in `IndexedDB`, `localStorage`, or client bundles.
- **INV-4 — Account-routed publishing:** IF a `Job` references a `BrandKit` or `InstagramAccount`, THEN `InstagramPublisherService` shall execute publishing and insight fetches solely with that account's credentials, recording `PUBLISH_FAILED` when credentials are unavailable instead of falling back to a global account.
- **INV-5 — Dry-run safety across formats:** WHILE `INSTAGRAM_DRY_RUN=true`, `InstagramPublisherService` shall validate media URLs, format dimensions, codecs, and container payloads without calling Meta's `media_publish` endpoint for any format.
- **INV-7 — Future tenant readiness:** `insta-api` shall persist `tenant_id` on every new v2 entity (`instagram_accounts` and extended `jobs` rows).

## Done when

- Two Brand Kits linked to separate Instagram accounts publish, schedule, fail independently, and display isolated `/insights` metrics with `0` cross-account misroutes (`OKR-2`, `INV-4`).
- Token redaction and credential boundary checks confirm zero raw tokens in responses, logs, or browser storage (`INV-1`, `INV-2`, `INV-3`).
- `instagram_accounts` and extended `jobs` rows persist `tenant_id` (`INV-7`), and `Job.mediaFormat` is exposed for `E03`/`E04`.

## Boundaries

- Non-goal: Multi-tenant login/RBAC or `auth-service` JWT wiring (deferred; keep `tenant_id` ready).
- Non-goal: Single-image, Story, or Reel rendering/publishing flows (`E03`, `E04`).
- Touch point: `useInstaApiStatus` health probe — revisit cleanly if CORS/actuator health is touched (carried from MVP `E02`).

## References

- parent — `_bmad-output/initiative-carousel-studio-v2/initiative-carousel-studio-v2.md`, section Capabilities
- prd — `_bmad-output/initiative-carousel-studio-v2/prd-carousel-studio-v2.md`, section Epic map (`E02`)

## Notes

- Open question: **OQ-1** — Store per-account IG tokens as AES-GCM encrypted DB columns (master key in env) vs. named env-var references per account? (Owner: Winston / User; settle before slicing `E02`.)
- Parked: Keep `useInstaApiStatus` health probe clean if backend CORS/actuator health is revisited (carried from MVP `E02`).
