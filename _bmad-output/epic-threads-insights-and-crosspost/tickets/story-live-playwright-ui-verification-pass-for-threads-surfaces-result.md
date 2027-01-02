---
title: "Live Playwright UI verification pass for Threads surfaces"
ticket: 3
status: done
interactive: true
review: medium
baseline_revision: "fe3a297d43f723a83492dd08c360c97bbd6e1d4b"
covers: ["REQ-07"]
okrs: ["OKR-3"]
invariants: ["INV-1", "INV-5"]
---

# Story 3 Result — Live Playwright UI Verification Pass for Threads Surfaces

## Setup
- Built `carousel-maker-ui` production bundle (`dist/`) served locally via `npx vite preview --host 127.0.0.1 --port 4173 --strictPort` (daemon stopped cleanly after verification).
- Intercepted `**/api/v1/**` in Playwright with realistic seeded payloads (IG & Threads accounts, `/publishing-limit` quotas, Brand Kit with `fontPair: 'space-jetbrains'` and linked `threadsAccountId`, `CAROUSEL` / `STORY` / `THREADS_TEXT` jobs, IG & Threads Auto-Queue schedules/slots, and `INSTAGRAM` / `THREADS` / `ALL` analytics).

## Results Matrix
| Surface / Check | Desktop `1440×900` | Mobile `390×844` | Notes |
| --- | --- | --- | --- |
| Studio `/` + Brand Kit Threads link | PASS (`1425/1440`) | PASS (`375/390`) | `Go Bites Kit` synced; `select-brandkit-threads-account` renders `["None (unlinked)", "@go.bites.threads"]` |
| Accounts Modal (`Threads` tab + quota badges) | PASS | PASS (`390/390`) | `238/250 left (24h)` (contrast **11.03:1**), `10/250 left (24h)` (contrast **16.82:1**); focus trap `true`; `Escape` closes (`dialogAfterEsc: 0`) |
| `QueueJobDrawer` (`CAROUSEL`) | PASS (`1425/1440`) | PASS (`390/390`) | Opt-in Threads cross-post section present |
| `QueueJobDrawer` (`STORY`) | PASS | PASS | Shows unsupported notice; `0` Threads publish buttons rendered |
| `/auto-queue?platform=threads` composer | PASS (`1440/1440`) | PASS (`375/390`) | Renders `@go.bites.threads` slot & composer; filling 505 chars shows live `505` counter and limit warning |
| `/auto-queue?tab=schedule` IG cross-post controls | PASS (`1440/1440`) | PASS (`375/390`) | `aq-toggle-crosspost-threads` checked, `aq-threads-account-select` bound to linked Threads account ID |
| `/insights` (`Instagram` / `Threads` / `All`) | PASS (`1425/1440`) | PASS (`375/390`) | `THREADS` badge contrast **5.55:1** (WCAG AA); Threads account pills shown only on `THREADS`, hidden on `ALL`; `Threads ID: th-media-888` & `Format Performance` `Threads` row rendered; `ALL` shows both `IG` and `THREADS` badges; `0` conflicting URLs across `11` analytics requests |

## Console, Errors & Non-Blocking Notes
- `consoleErrors`: **0** (after clearing test IndexedDB and using valid `fontPair: 'space-jetbrains'`)
- `pageErrors`: **0**
- `conflictingUrls`: **0**
- Non-blocking note: Mantine modal overlay stays open if navigating by raw hash URL without closing the modal first (normal `Escape` and close button both dismiss it cleanly).
- No source code defects found; no UI code changes required.
- External/live-only items remain outside this local Playwright pass: live PostgreSQL execution of `V14` and Meta Developer Console App Review (`THREADS_DRY_RUN=false`).
