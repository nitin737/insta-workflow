---
title: "Carousel Studio Post-Build UX Audit"
template: ux-audit
label: "UX Audit"
version: 1.0.0
category: ux-audit
status: final
created: "2026-12-30"
updated: "2026-12-30"
sources:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/index.html
  - carousel-maker-ui/src/main.tsx
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/App.tsx
  - carousel-maker-ui/src/pages/AutoGeneratorPage.tsx
  - carousel-maker-ui/src/pages/QueuePage.tsx
  - carousel-maker-ui/src/pages/InsightsPage.tsx
  - carousel-maker-ui/src/components/Header.tsx
  - carousel-maker-ui/src/components/BrandKitBar.tsx
  - carousel-maker-ui/src/components/DraftLibraryBar.tsx
  - carousel-maker-ui/src/components/SlideStripBar.tsx
  - carousel-maker-ui/src/components/TabbedSlideEditor.tsx
  - carousel-maker-ui/src/components/PublishToInstagramAction.tsx
  - carousel-maker-ui/src/components/InstagramAccountsModal.tsx
  - carousel-maker-ui/src/components/QueueJobDrawer.tsx
  - carousel-maker-ui/src/components/RepurposeModal.tsx
  - carousel-maker-ui/src/components/ErrorBoundary.tsx
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/utils/slideBlockAdapter.ts
  - carousel-maker-ui/src/index.css
  - carousel-maker-ui/src/styles/auto-generator.css
  - carousel-maker-ui/src/styles/brand-kits.css
  - carousel-maker-ui/src/styles/insights.css
  - carousel-maker-ui/src/styles/instagram-accounts.css
  - carousel-maker-ui/src/styles/queue.css
  - _bmad-output/epic-visual-audio-quality/slice2-qa-verification.md
  - _bmad-output/epic-studio-parity-and-ai/epic-studio-parity-and-ai.md
---

# Carousel Studio Post-Build UX Audit

## Table of Contents

- [Executive scorecard](#executive-scorecard) — Overall verdict, 6-dimension health ratings, top blockers, and first fix slice.
- [Audit scope and baseline](#audit-scope-and-baseline) — Inspected routes, components, CSS, test baseline, and audit limits.
- [Usability and task clarity](#usability-and-task-clarity) — Navigation, microcopy, native `window.confirm` friction, and internal jargon leaks.
- [Visual hierarchy and craft](#visual-hierarchy-and-craft) — Aesthetic consistency, token drift, hardcoded hex values, and font fallback gaps.
- [State and edge coverage](#state-and-edge-coverage) — Matrix across empty, loading, error, offline, validation, and destructive states.
- [Accessibility and keyboard](#accessibility-and-keyboard) — Modal focus traps, focus return, `prefers-reduced-motion`, and keyboard support.
- [Responsive and consistency](#responsive-and-consistency) — Breakpoint sprawl, narrow mobile nav wrapping, and `DESIGN.md` drift.
- [Remediation backlog](#remediation-backlog) — Sequenced, bounded fix slices ready for `bmad-agent-dev` or Sofia.

## Executive scorecard

**Overall verdict:** **Adequate with targeted friction** — Core creator workflows, dark IDE craft, rendered media QA (`96–100`), and automated checks (`oxlint` 0 errors/warnings, `tsc --noEmit` clean, `203/203` tests passing) are solid. Friction is concentrated in post-MVP growth seams: `window.confirm` dialogs, internal engineering copy leaking into user headers, missing focus traps/return on 3 modals, un-tokenized CSS colors across 11 stylesheets, narrow-mobile `.route-nav` wrapping risk, and `DESIGN.md` drift (now synced to `v0.3.0`).

| Dimension | Rating | Headline finding |
| --- | --- | --- |
| Usability & task clarity | **Friction** | 7 `window.confirm` calls interrupt workflows; internal codes (`E06`, `CORS OK`, `E02`) leak into UI copy. |
| Visual hierarchy & craft | **Adequate** | Cohesive Go-AI obsidian aesthetic and strong rendered slides (`96–100`), weakened by 228 hardcoded hex literals and missing `:root` shell/status tokens. |
| State & edge coverage | **Strong** | Rich loading skeletons, `ErrorBoundary`, inline error/offline banners preserving local drafts, safe-zone overlays, and rollback on reschedule failure. |
| Accessibility & keyboard | **Friction** | 4 newer dialogs trap `Tab` + restore focus; 3 older dialogs (`BrandKitBar`, `DraftLibraryBar`, `PublishToInstagramAction`) lack `Tab` focus traps; `prefers-reduced-motion` is missing in 8/11 CSS files. |
| Responsive & consistency | **Friction** | `.route-nav` lacks `flex-wrap: wrap` beside `margin-left: auto` on the `Accounts` button; 7 different mobile breakpoints (`1200`, `1120`, `1060`, `1024`, `768`, `740`, `640`, `560`, `520`) fragment layout behavior. |
| Design system alignment | **Adequate** | `carousel-maker-ui/DESIGN.md` drifted from shipped `Insights`, `Accounts`, `STORY`/`REEL`, and `Repurpose` flows; **synced to `0.3.0` as part of this run**. |

**Top three high-impact fixes:**
1. **Unify modal keyboard contract & eliminate `window.confirm`** (`BrandKitBar`, `DraftLibraryBar`, `PublishToInstagramAction`, `App`, `AutoGeneratorPage`) — restores predictable keyboard-only operation and removes browser-native confirm interruptions.
2. **Fix narrow-mobile `.route-nav` wrapping + remove shared-shell CSS from page stylesheets** (`auto-generator.css`, `instagram-accounts.css`, `index.css`) — prevents crowded/overflowing nav links on `390px` viewports and centralizes workspace chrome.
3. **Strip internal jargon & declare missing `:root` tokens + offline font fallbacks** (`InsightsPage.tsx`, `QueuePage.tsx`, `index.html`, `index.css`) — cleans creator-facing copy and anchors upcoming `epic-studio-parity-and-ai` work in real CSS custom properties.

**First remediation slice to build next:** **UX-1 — Clean copy, `:root` token sync, and offline font fallbacks** (lowest risk, immediately clears the path for `epic-studio-parity-and-ai` S1–S4), followed immediately by **UX-2 — Mobile `.route-nav` wrap & shell CSS consolidation**.

## Audit scope and baseline

- **Mode:** Source-grounded post-build UX audit of `carousel-maker-ui/` **plus live headless Chromium (Playwright) `390×844` mobile & `1440×900` desktop visual/contrast pass** and `DESIGN.md` sync.
  - **Live pass scope:** Built `carousel-maker-ui/dist/` served via local loopback HTTP in Playwright (`chromium-1217`), inspecting offline and mocked-API populated states across `/`, `/auto`, `/queue` (list, month, drawer), `/insights` (offline, populated, expired/expiring banners, discovery candidates), `Add Slide` modal, `Publish` modal, and `InstagramAccountsModal` (empty & populated). Screenshots saved outside the repo in scratch storage.
  - **Key live pass delta:** Zero horizontal page overflow (`scrollWidth === innerWidth`) on every route at `390px`, and `--color-neutral-muted` (`#94A3B8`) passes AA `4.5:1` across the dark shell — but the pass caught a **`141px`-tall 3-row mobile `.route-nav`**, **watermarked Dreamstime stock backgrounds** in Classic Studio (`public/background.png`, `public/slide1-bg.jpg`), **real contrast failures** (`.brand-kit-avatar` `2.52:1`, 4 slide preview elements `3.39–4.45:1`), **clipped account filter strips with no scroll hint**, **raw wrapping ISO timestamps**, **duplicate empty-state CTAs**, and **tiny `22–36px` mobile tap targets**.
- **Routes audited:**
  - `/` — Classic Studio ([App.tsx](../../carousel-maker-ui/src/App.tsx))
  - `/auto` — Auto-Generate (API) ([AutoGeneratorPage.tsx](../../carousel-maker-ui/src/pages/AutoGeneratorPage.tsx))
  - `/queue` — Publish & Schedule Queue ([QueuePage.tsx](../../carousel-maker-ui/src/pages/QueuePage.tsx))
  - `/insights` — Discovery & Insights ([InsightsPage.tsx](../../carousel-maker-ui/src/pages/InsightsPage.tsx))
- **Shared shell & modals audited:** [AppRouter.tsx](../../carousel-maker-ui/src/AppRouter.tsx), [Header.tsx](../../carousel-maker-ui/src/components/Header.tsx), [BrandKitBar.tsx](../../carousel-maker-ui/src/components/BrandKitBar.tsx), [DraftLibraryBar.tsx](../../carousel-maker-ui/src/components/DraftLibraryBar.tsx), [SlideStripBar.tsx](../../carousel-maker-ui/src/components/SlideStripBar.tsx), [TabbedSlideEditor.tsx](../../carousel-maker-ui/src/components/TabbedSlideEditor.tsx), [PublishToInstagramAction.tsx](../../carousel-maker-ui/src/components/PublishToInstagramAction.tsx), [InstagramAccountsModal.tsx](../../carousel-maker-ui/src/components/InstagramAccountsModal.tsx), [QueueJobDrawer.tsx](../../carousel-maker-ui/src/components/QueueJobDrawer.tsx), [RepurposeModal.tsx](../../carousel-maker-ui/src/components/RepurposeModal.tsx), [ErrorBoundary.tsx](../../carousel-maker-ui/src/components/ErrorBoundary.tsx), [SlideWrapper.tsx](../../carousel-maker-ui/src/components/Slides/SlideWrapper.tsx).
- **Verification baseline run (`carousel-maker-ui/`):**
  - `npm run lint` (`oxlint --deny-warnings`) — **0 warnings, 0 errors** (72 files, 91 rules).
  - `npm run typecheck` (`tsc --noEmit`) — **pass**.
  - `npm test` (`node --test tests/*.test.ts`) — **203/203 pass** (60 suites).
- **Rendered media baseline:** Referenced from [slice2-qa-verification.md](../epic-visual-audio-quality/slice2-qa-verification.md) (`deck-TUTORIAL` `100`, `deck-COMPARISON` `98`, `deck-DIAGRAM_EXPLAINER` `100`, `deck-LISTICLE` `100`, `single-1x1` `96`, `single-4x5` `96`, `story-9x16` safe zones verified).
- **Primary user tasks evaluated:** Compose/edit a variable-length carousel or static frame, manage Brand Kits & saved drafts, generate via API, review/schedule/repurpose/retry jobs in the queue, manage Instagram accounts & expired tokens, and inspect analytics + trigger discovery.
- **Formal accessibility scope:** Pragmatic keyboard, focus, landmark, and reduced-motion hygiene (not a full legal WCAG certification pass).

## Usability and task clarity

**Rating: Friction**

- **Browser `window.confirm` interrupts 7 flows** (contradicts `DESIGN.md` guidance):
  - [App.tsx:395](../../carousel-maker-ui/src/App.tsx#L395) — opening a saved draft with unsaved changes.
  - [App.tsx:497](../../carousel-maker-ui/src/App.tsx#L497) — switching presets with unsaved JSON edits.
  - [App.tsx:504](../../carousel-maker-ui/src/App.tsx#L504) — resetting to preset defaults.
  - [AutoGeneratorPage.tsx:613](../../carousel-maker-ui/src/pages/AutoGeneratorPage.tsx#L613) — regenerating over unsaved slide edits.
  - [AutoGeneratorPage.tsx:693](../../carousel-maker-ui/src/pages/AutoGeneratorPage.tsx#L693) — clearing generated JSON/preview.
  - [AutoGeneratorPage.tsx:708](../../carousel-maker-ui/src/pages/AutoGeneratorPage.tsx#L708) — opening a saved draft over unsaved edits.
  - [DraftLibraryBar.tsx:172](../../carousel-maker-ui/src/components/DraftLibraryBar.tsx#L172) — resetting a corrupt IndexedDB draft store.
  - *Why it hurts:* native dialogs break the dark IDE visual flow, cannot be styled or tested reliably in-page, and use jarring copy instead of the inline confirm pattern already nailed in `BrandKitBar` and `InstagramAccountsModal`.
- **Internal engineering codes & jargon visible in creator UI:**
  - [InsightsPage.tsx:606](../../carousel-maker-ui/src/pages/InsightsPage.tsx#L606) displays `E06 · /insights` as a header badge.
  - [InsightsPage.tsx:586](../../carousel-maker-ui/src/pages/InsightsPage.tsx#L586) displays `insta-api · CORS OK` instead of plain connection status (e.g., `API Connected`).
  - [InsightsPage.tsx:825,920,934,1100](../../carousel-maker-ui/src/pages/InsightsPage.tsx#L825) surfaces `PostInsight`, `avgEngagementByPillar`, `avgEngagementByTone`, `Queue Batch (202)`, and a raw `GET /api/v1/discovery/preview?...` URL box.
  - [QueuePage.tsx:960,1148](../../carousel-maker-ui/src/pages/QueuePage.tsx#L960) sets `title="Only CAROUSEL format is supported in E02"` and renders `*Scheduled is derived client-side as APPROVED with scheduledAt != null` plus a raw `POST /api/v1/carousels` subtitle and `http://localhost:8081` chip.
  - [QueueJobDrawer.tsx:239,350](../../carousel-maker-ui/src/components/QueueJobDrawer.tsx#L239) displays `ID: ... · POST /approve`, `Raw: COMPLETED`, and **raw ISO timestamps wrapping mid-date** (`2026-12-\n31T17:18:18.709Z`) in metadata and `Revert to saved (...)`.
  - [InstagramAccountsModal.tsx:512,674](../../carousel-maker-ui/src/components/InstagramAccountsModal.tsx#L512) repeats cryptographic implementation copy (`AES-GCM`, `zero tokens in localStorage or IndexedDB`) in creator headers.
  - [index.html:8](../../carousel-maker-ui/index.html#L8) meta description still says `"beautiful 5-slide Instagram Carousels"` despite variable decks, single-image, story, and reel support.
- **Duplicate empty-state primary CTAs (confirmed live):**
  - [BrandKitBar.tsx:439-470](../../carousel-maker-ui/src/components/BrandKitBar.tsx#L439-L470) renders **`+ Create your first Brand Kit`** stacked directly above **`+ New Kit`** when 0 custom Brand Kits exist (both `390px` and `1440px`).
  - `InstagramAccountsModal.tsx` renders **`+ Add Instagram Account`** twice (header + dashed empty card) when 0 accounts are connected.
- **Fragile hardcoded count copy:**
  - [App.tsx:1013](../../carousel-maker-ui/src/App.tsx#L1013) hardcodes `"pick any of the 6 SlideBlock layouts"` instead of deriving from `SLIDE_BLOCK_TYPES.length` (will go stale as soon as `epic-studio-parity-and-ai` S3 adds `STEP_CODE`, `VS_TABLE`, and `HOOK_STAT`).
- **Component monoliths hurting maintainability / cognitive clarity in review:**
  - `AutoGeneratorPage.tsx` (`1,836` lines), `QueuePage.tsx` (`1,722` lines), `BrandKitBar.tsx` (`1,349` lines), `InsightsPage.tsx` (`1,306` lines), `TabbedSlideEditor.tsx` (`1,142` lines), `App.tsx` (`1,127` lines), and `InstagramAccountsModal.tsx` (`1,080` lines) pack multiple flows and inline sub-forms per file. Not a direct user defect today, but raises regression risk when adding S1/S2/S4 controls.

## Visual hierarchy and craft

**Rating: Adequate**

- **What works well:**
  - Clear dark IDE visual identity (`#05070C` canvas, `#0B0F19` obsidian frames, `#00ADD8` Go Cyan vs `#8B5CF6` Neural Violet accents).
  - Rendered server output quality is high (`96–100` QA scores in `slice2-qa-verification.md`), with clean `ffmpeg` radial obsidian backgrounds, clipped SVG diagram arrows, and semantic file tabs on `QUICKSTART_CTA`.
  - Brand Kit contrast checker (`evaluateContrastAa`) is built directly into `BrandKitBar.tsx` and verified in unit tests.
- **Token drift & hardcoded hex sprawl:**
  - [index.css:2-36](../../carousel-maker-ui/src/index.css#L2-L36) declares only 15 `:root` color/spacing tokens and **omits** the shell and status tokens already promised in `DESIGN.md` (`#05070C`, `#070A12`, `#111827`, `#FBBF24`, `#A78BFA`, `#34D399`, `#F87171`).
  - Result: **228 hardcoded hex values** spread across stylesheets (`queue.css`: 61, `instagram-accounts.css`: 39, `index.css`: 39, `insights.css`: 32, `static-formats.css`: 30, `drafts.css`: 10, `publish-modal.css`: 7, `brand-kits.css`: 5, `auto-generator.css`: 4, `slide-blocks.css`: 4, `slide-strip.css`: 3).
  - Example: `queue.css:24` introduces `#10b981` for the queue badge gradient instead of reusing a semantic `status-success` token (`#34d399`).
- **Offline font fallback gap:**
  - [index.css:23-25](../../carousel-maker-ui/src/index.css#L23-L25) declares `'Space Grotesk', sans-serif` and `'JetBrains Mono', monospace` with **no** system fallback stack (`'Segoe UI', system-ui, sans-serif` / `ui-monospace, Menlo, monospace`) if Google Fonts (`index.html:10-12`) are blocked or offline.
- **Studio preview parity gap (already scoped in `epic-studio-parity-and-ai` S2):**
  - [SlideWrapper.tsx:146-151](../../carousel-maker-ui/src/components/Slides/SlideWrapper.tsx#L146-L151) does not render `logoDataUrl` in `.slide-header` yet.
  - [SlideWrapper.tsx:78](../../carousel-maker-ui/src/components/Slides/SlideWrapper.tsx#L78) only measures `.slide-content, .github-hero-center` for overflow — misses inner constrained blocks (`.code-block, pre, .slide2-content-split, .s3-content`).
- **Watermarked stock backgrounds in Classic Studio (caught live in `390px` & `1440px` screenshots):**
  - Both [background.png](../../carousel-maker-ui/public/background.png) and [slide1-bg.jpg](../../carousel-maker-ui/public/slide1-bg.jpg) visibly display the diagonal **Dreamstime** watermark across default Classic Studio slides. Server-side reel backgrounds were replaced with clean `ffmpeg` radial obsidian textures in Slice 2, leaving Classic Studio's static preset assets as the remaining watermarked source.
- **Badge density on `InsightsPage` header:**
  - [InsightsPage.tsx:599-612](../../carousel-maker-ui/src/pages/InsightsPage.tsx#L599-L612) stacks `GO+AI` badge + `h1` title + `E06 · /insights` pill + API status pill in the left cluster; dropping the internal `E06` badge immediately tightens visual hierarchy.
- **Live computed WCAG contrast audit (gradient-aware across all 4 routes & modals):**
  - **Passed:** Main dark UI shell (`--color-neutral-muted` `#94A3B8` on `#1E293B` / `#111827` / `#0B0F19`) passes `4.5:1` across all 4 routes and modals — zero body/label/muted-text failures in app chrome.
  - **Failed — `.brand-kit-avatar` ("GA" monogram)** ([brand-kits.css:27-41](../../carousel-maker-ui/src/styles/brand-kits.css#L27-L41)): `#F8FAFC` on `#00ADD8` = **`2.52:1`** (< `4.5:1` at `12px/700`). Fix by using `#0B0F19` foreground on bright cyan kits (or deriving ink luminance dynamically).
  - **Failed — Classic Studio rendered slide accents:**
    - `.code-tab.code-tab--danger` (`BEFORE (Manual)`, [index.css:1205](../../carousel-maker-ui/src/index.css#L1205)): `#D64041` on `#22262B` = **`3.39:1`** (< `4.5:1` at `13.6px/600`).
    - `.github-pill-slash` (`/`): `#72757A` on `#141921` = **`3.81:1`** (< `4.5:1` at `21.6px/400`).
    - `.slide-badge.badge-ai` (`GET STARTED`, [index.css:1027](../../carousel-maker-ui/src/index.css#L1027)): `#8B5CF6` on `#18172F` = **`4.13:1`** (< `4.5:1` at `17.6px/700`).
    - `.s2-card-icon--before` (`!`): `#EF4444` on `#2D171F` = **`4.45:1`** (borderline `< 4.5:1`).
  - *Exempt note:* Disabled `.btn-primary` buttons (`Export ZIP` on `/auto`, `Add Slide` at cap) measured **`2.83:1`** (`#074155` on `#008CB0`). Exempt under WCAG 1.4.3, though noticeably low legibility.

## State and edge coverage

**Rating: Strong**

| Surface | Cold load / Loading | Empty state | Validation / API error | Offline / Unreachable | Destructive / Guardrails |
| --- | --- | --- | --- | --- | --- |
| Classic Studio (`/`) | Draft skeleton in `SlideStripBar` | `empty-deck-preview` card ([App.tsx:1008](../../carousel-maker-ui/src/App.tsx#L1008)) | Inline `jsonError` banner + JSON repair; `exportError` alert; `ErrorBoundary` | `BrandKitBar` offline banner preserves local drafts | Delete disabled at 1 slide; upload cap warning `>10` slides; uses `window.confirm` for draft/preset switch |
| Auto-Generate (`/auto`) | `isGenerating` spinner + Cancel abort | Explicit empty workspace (`mobileTab` starts on `'editor'`) | `InstaApiError` code messaging; Reel queue validation & error banner | `useInstaApiStatus` probe + non-destructive handoff from `/insights` | Uses `window.confirm` for regen/clear/open draft |
| Publish Queue (`/queue`) | `QueueCalendarSkeleton` | `queue-state-box` dashed card | Per-job `actionErrors`, reschedule rollback preserving cache, deep-link error | Load error banner + Retry; SSE fallback error + manual `retryStream` | Container-reset checkbox on retry; `DRY RUN` / `LIVE` mode pill |
| Discovery & Insights (`/insights`) | `InsightsLoadingSkeleton` | Sample-level empty copy inside `BreakdownPanel` (`totalSamples === 0` or null fields) | Classifies 400/502/503/timeout/network distinctly with Retry | Explicitly reassures local drafts & Brand Kits remain intact | Expired / expiring-soon token alert banners with direct `Rotate token` action |
| Accounts Modal | Loading state + retry | Handles 0 connected accounts in nav tooltip | Classifies 503 encryption key missing, 409 duplicate/FK delete | Reassures local state intact | Inline confirm delete; ephemeral token state cleared on close/unmount |
| Brand Kits & Drafts | Skeleton loaders | Empty search/list states | 512 KB logo validation, corrupt IndexedDB recovery banner | Local-first IndexedDB keeps edits safe offline | Inline confirm delete on Brand Kits; `window.confirm` only on corrupt Draft reset |

**Remaining state gap:**
- **No global/top-level `ErrorBoundary` around `AppRouter` routes** — `ErrorBoundary.tsx` wraps only the slide preview canvas in `App.tsx:1006` (and `AutoGeneratorPage`), not `QueuePage`, `InsightsPage`, or `InstagramAccountsModal`. An uncaught render crash in `/queue` or `/insights` would blank the workspace.

## Accessibility and keyboard

**Rating: Friction**

- **What works well:**
  - Global `:focus-visible` ring (`2px solid var(--color-tertiary)`, `outline-offset: 2px`) in [index.css:54-57](../../carousel-maker-ui/src/index.css#L54-L57); zero `outline: none` overrides found.
  - Proper `role="tablist"`/`role="tab"`/`aria-selected` on mobile tabs, swiper dots, and `TabbedSlideEditor`.
  - Accessible drag-and-drop alternatives: `‹ / ›` reorder buttons on `SlideStripBar`, click-to-open drawer rescheduling on calendar views.
  - Strong modal keyboard handling (`role="dialog"`, `aria-modal="true"`, `Tab` focus trap, `Escape`, focus restore) in **4** components: `SlideStripBar.tsx`, `QueueJobDrawer.tsx`, `RepurposeModal.tsx`, and `InstagramAccountsModal.tsx`.
- **Inconsistent modal focus traps & focus return (3 dialogs missing `Tab` trap):**
  - [BrandKitBar.tsx:546,921](../../carousel-maker-ui/src/components/BrandKitBar.tsx#L546) — Manage modal returns focus to trigger (`manageTriggerRef`), **Create/Edit modal (`isModalOpen`) lacks both `Tab` focus trap and trigger focus restoration**.
  - [DraftLibraryBar.tsx:355,453](../../carousel-maker-ui/src/components/DraftLibraryBar.tsx#L355) — Save and Open modals have `Escape` handling, **no `Tab` focus trap and no focus return on close**.
  - [PublishToInstagramAction.tsx:283](../../carousel-maker-ui/src/components/PublishToInstagramAction.tsx#L283) — Publish modal has `Escape` handling, **no `Tab` focus trap and no focus return on close**.
- **Inconsistent `prefers-reduced-motion` support:**
  - Only **3 of 11** stylesheets declare `@media (prefers-reduced-motion: reduce)`: `brand-kits.css:250`, `insights.css:1136`, and `queue.css:772,1444`.
  - Missing in `index.css` (global), `auto-generator.css`, `drafts.css`, `instagram-accounts.css`, `publish-modal.css`, `slide-strip.css`, and `static-formats.css` — notably `auto-icon-spin` transitions/animations aren't globally softened.
- **No skip-to-content link:**
  - Navigating through the top `.route-nav` (5 interactive items) + page header (`3–5` items) repeats on every route before reaching `<main>`.
- **Contrast verification status (updated after live pass):**
  - `--color-neutral-muted` (`#94A3B8`) on dark shell surfaces **passes `4.5:1`**; real failures are isolated to `.brand-kit-avatar` (`2.52:1`) and 4 slide-internal accent colors (`3.39–4.45:1`) documented under [Visual hierarchy and craft](#visual-hierarchy-and-craft).

## Responsive and consistency

**Rating: Friction**

- **Narrow-mobile `.route-nav` verified live (`390×844`):**
  - Good news: **zero horizontal page overflow** (`scrollWidth === 390px`) on all 4 routes and modals, and `.route-nav-links` does not overlap `.route-nav-accounts-btn` (`118×44px`).
  - **Defect confirmed:** `.route-nav` expands to **`141px` tall** (vs **`49px`** on `1440×900` — ~17% of the phone viewport height) with `.route-nav-links` wrapping into **3 centered rows** (`Classic Studio` alone on row 1, `Auto-Generate (API)` alone on row 2, `Publish Queue | Insights` on row 3) beside the vertically centered `Accounts` button ([auto-generator.css:229-247](../../carousel-maker-ui/src/styles/auto-generator.css#L229-L247)).
- **Other live visual/responsive defects caught at `390×844` & `1440×900`:**
  - **Account filter strips silently clip accounts:** On both `/queue` and `/insights` at `390px`, the horizontal filter bar hides the 3rd account (`@go.bites.hq`) and `Legacy global*` completely off-screen with no scroll fade or chevron affordance.
  - **Queue calendar range controls split awkwardly at `390px`:** `< Prev` sits beside `December 2026` on row 1 while `Next >` sits beside `Today` on row 2; the Month grid exposes only ~3.2 columns (`MON–WED` + clipped `T`) with no scroll cue.
  - **Queue `New Generation Job` desktop grid (`1440×900`):** `TEMPLATE (OPTIONAL)` wraps onto 2 lines (misaligning its input vertically vs siblings), and row 2 leaves the right half empty.
  - **Publish modal footer alignment (`390px`, [publish-modal.css:243-262](../../carousel-maker-ui/src/styles/publish-modal.css#L243-L262)):** `Cancel` and `Capture & Upload to Queue` stack left-aligned at mismatched content widths instead of full-width or balanced row.
  - **Insights `#1 Rust Systems` row wraps score (`390px`):** The `RECOMMENDED` badge forces `8.12 +1.22 vs avg` onto a second line below the title, breaking alignment with rows `#2–#4`.
  - **Populated `Accounts` modal bottom clip (`390×844`):** With 3 accounts, the 3rd card's `Disconnect` / `Delete` buttons clip mid-height with no bottom scroll fade cue.
  - **QueueJobDrawer empty preview tile:** Truncates `"No HTTPS"` (drops `"preview"`).
- **Sub-40px mobile touch targets measured live (`390×844`):**
  - `.route-nav-link`: `36px` tall (`Accounts` button passes at `44px`).
  - `SlideStripBar`: `‹`/`›`/duplicate/delete icons `24×22px`; select button `103×14px`.
  - `Studio` mobile controls: `Grid View`/`Swiper`, `1:1`/`4:5`/`9:16`, `Add Slide` = `27px`; `Publish`/`Export PDF` = `34px`; `Export ZIP` = `32px`.
  - `Queue` mobile controls: `Manage accounts`/`Refresh`/`Today` = `29px`; compact inputs/selects = `33–35px`; `Queue Job` = `36px`.
  - `Insights` mobile controls: `Retry` = `29px`; discovery inputs/selects = `36px`.
- **Shared shell styles scattered across feature CSS files:**
  - `.route-nav`, `.route-nav-brand`, `.route-nav-links`, `.route-nav-link` live in `auto-generator.css` instead of `index.css`, and `.route-nav-accounts-btn` lives in `instagram-accounts.css`. Loading order in [main.tsx](../../carousel-maker-ui/src/main.tsx) is the only thing keeping the cascade intact.
- **Breakpoint fragmentation (9 distinct widths):**
  - Stylesheets mix `1200px`, `1120px`, `1060px`, `1024px`, `768px`, `740px`, `640px`, `560px`, and `520px` (e.g., `index.css` switches to mobile tabs at `1024px`, `insights.css` at `1120px`/`740px`, `queue.css` at `1200px`/`1060px`/`768px`/`520px`, `instagram-accounts.css` and `static-formats.css` at `640px`, `brand-kits.css`/`drafts.css`/`slide-strip.css` at `560px`).
- **`DESIGN.md` drift (resolved in this run):**
  - Previously documented only 3 nav routes (`Classic Studio`, `Auto-Generate`, `Publish Queue`) + an active Brand Kit pill in the top bar; shipped app has **4 routes** (adding `/insights`) + the **Accounts** health-dot button.
  - Previously omitted `SINGLE_IMAGE`, `STORY` (9:16 + 250px safe zones), `REEL` (9:16), `RepurposeModal`, `InstagramAccountsModal`, and `InsightsPage`.
  - *Status:* [DESIGN.md](../../carousel-maker-ui/DESIGN.md) updated to `0.3.0` as part of this audit.

## Remediation backlog

Ordered by user impact and blast radius. Ready for **Amelia (`bmad-agent-dev`)** or **Sofia (`bmad-agent-po`)**.

### UX-1 · Copy cleanup, `:root` token sync, contrast fixes & offline font fallbacks *(Low risk · First slice)*
- **Target surfaces/files:** `carousel-maker-ui/src/index.css`, `carousel-maker-ui/src/styles/brand-kits.css:27-41`, `carousel-maker-ui/index.html`, `carousel-maker-ui/public/background.png`, `carousel-maker-ui/public/slide1-bg.jpg`, `carousel-maker-ui/src/pages/InsightsPage.tsx`, `carousel-maker-ui/src/pages/QueuePage.tsx`, `carousel-maker-ui/src/components/QueueJobDrawer.tsx`, `carousel-maker-ui/src/components/BrandKitBar.tsx:439-470`, `carousel-maker-ui/src/components/InstagramAccountsModal.tsx`, `carousel-maker-ui/src/App.tsx:1013`.
- **Fix:**
  - Add missing shell & semantic status custom properties (`--color-shell-void`, `--color-shell-nav`, `--color-shell-card-solid`, `--color-status-warning`, `--color-status-info`, `--color-status-scheduled`, `--color-status-success`, `--color-status-danger`) to `index.css :root` matching `DESIGN.md`.
  - Add offline-safe fallbacks to `--font-headings`, `--font-body`, and `--font-mono` (`'Segoe UI', system-ui, sans-serif` and `ui-monospace, Menlo, monospace`).
  - **Fix verified contrast defects:** switch `.brand-kit-avatar` ink to luminance-aware `#0B0F19` on light accents (fixes `2.52:1`), and lighten `.code-tab--danger`, `.badge-ai`, `.github-pill-slash`, and `.s2-card-icon--before` above `4.5:1`.
  - **Replace watermarked Dreamstime assets** (`public/background.png`, `public/slide1-bg.jpg`) with clean local radial/mesh obsidian textures matching the server-side `ffmpeg` look.
  - Replace `E06 · /insights` badge, `insta-api · CORS OK` (`API Connected`), `E02` tooltip, `PostInsight` / `avgEngagementBy*` / `Queue Batch (202)` / `POST /approve` / `Raw:` dev copy, `"5-slide"` meta description in `index.html`, and raw ISO timestamps (format via `Intl.DateTimeFormat`, keeping ISO in `title`). Derive `"6 SlideBlock"` from `SLIDE_BLOCK_TYPES.length`.
  - Remove duplicate empty-state CTAs in `BrandKitBar` (`+ New Kit` vs `+ Create your first Brand Kit`) and `InstagramAccountsModal` (`+ Add Instagram Account`).
  - Add a global `@media (prefers-reduced-motion: reduce)` rule in `index.css`.
- **Verification check:** `npm run lint && npm run typecheck && npm test && npm run build`; Playwright re-check confirming zero Dreamstime watermarks, `.brand-kit-avatar` / slide accents `>=4.5:1`, and zero internal epic IDs or raw ISO strings in screenshots.

### UX-2 · Fix `141px` mobile `.route-nav`, scroll cues & tap targets *(Low risk)*
- **Target surfaces/files:** `carousel-maker-ui/src/styles/auto-generator.css`, `carousel-maker-ui/src/styles/instagram-accounts.css`, `carousel-maker-ui/src/styles/publish-modal.css`, `carousel-maker-ui/src/styles/queue.css`, `carousel-maker-ui/src/styles/insights.css`, `carousel-maker-ui/src/styles/slide-strip.css`, `carousel-maker-ui/src/index.css`, `carousel-maker-ui/src/AppRouter.tsx`.
- **Fix:**
  - Move `.route-nav*` and `.route-nav-accounts-btn` rules into `index.css` (shared shell layer) using `:root` variables.
  - Replace the `141px` 3-row mobile nav with a compact **`<=88px`** single scrollable pill strip or tight 2×2 grid (`Accounts` pinned top-right) with `>=40px` tap height at `390px`.
  - Add horizontal scroll fade cues on `/queue` and `/insights` account filter strips and Month grid, plus bottom fade on scrollable modal bodies (`InstagramAccountsModal`).
  - Keep `< Prev` and `Next >` paired on the same row in Queue's mobile range header; stack Publish modal footer buttons full-width at `<=560px`; align `TEMPLATE (OPTIONAL)` label width in Queue's `1440px` form grid; keep `#1 Rust Systems` score on a single row or consistent 2-row rhythm at `390px`; bump critical mobile icon/action tap targets toward `>=40px` (`SlideStripBar`, `Queue` `Refresh`/`Manage`/`Today`, `Insights` `Retry`).
  - Optionally add a visually hidden skip link pointing to route `<main>`.
- **Verification check:** Live Playwright check at `390×844` and `1440×900` confirming `.route-nav <= 88px` on mobile, zero horizontal page overflow, visible scroll cues on clipped strips, and aligned `Queue` / `Publish` controls.

### UX-3 · Shared modal focus-trap hook & eliminate `window.confirm` *(Medium risk)*
- **Target surfaces/files:** New `carousel-maker-ui/src/hooks/useDialogFocus.ts` (or utility), `BrandKitBar.tsx`, `DraftLibraryBar.tsx`, `PublishToInstagramAction.tsx`, `App.tsx:395,497,504`, `AutoGeneratorPage.tsx:613,693,708`.
- **Fix:**
  - Extract the existing `Tab` focus-trap + `Escape` + restore-trigger-focus pattern from `QueueJobDrawer.tsx` / `InstagramAccountsModal.tsx` into one reusable hook and wire it into `BrandKitBar` (Create/Edit modal), `DraftLibraryBar` (Save & Open modals), and `PublishToInstagramAction`.
  - Replace all 7 `window.confirm(...)` calls with a lightweight reusable in-page `ConfirmDialog` styled with `DESIGN.md` tokens.
- **Verification check:** Keyboard-only `Tab` / `Shift+Tab` / `Escape` sweep on every dialog confirming focus never escapes and returns to its opener; grep confirms zero `window.confirm` calls left in `carousel-maker-ui/src/`.

### UX-4 · Route-level `ErrorBoundary` & gradual hex tokenization *(Low–Medium risk)*
- **Target surfaces/files:** `carousel-maker-ui/src/AppRouter.tsx`, `carousel-maker-ui/src/styles/queue.css`, `carousel-maker-ui/src/styles/instagram-accounts.css`, `carousel-maker-ui/src/styles/insights.css`.
- **Fix:**
  - Wrap `<Routes>` in a friendly fallback `ErrorBoundary` (resetting on route change) with "Reload view" / "Go to Classic Studio" recovery actions.
  - Incrementally replace duplicated status/shell hex codes (`#05070c`, `#070a12`, `#111827`, `#fbbf24`, `#34d399`, `#f87171`, `#a78bfa`, `#10b981`) with `var(--color-*)` tokens and align breakpoints toward 3 canonical tiers (`1060px` desktop/tablet, `768px` mobile stack, `560px` compact).
- **Verification check:** `npm run build` + visual regression check across `/`, `/auto`, `/queue`, `/insights` confirming identical dark obsidian look; reduced raw hex count in `queue.css` and `instagram-accounts.css`.

### UX-5 · Pre-S3 `SlideBlock` v2 & Studio toolbar layout check *(Recommended during `epic-studio-parity-and-ai`)*
- **Target surfaces/files:** `carousel-maker-ui/DESIGN.md`, `carousel-maker-ui/src/components/SlideStripBar.tsx`, `carousel-maker-ui/src/components/TabbedSlideEditor.tsx`, `carousel-maker-ui/src/components/PublishToInstagramAction.tsx`.
- **Fix:** When implementing `epic-studio-parity-and-ai` S1–S4, place lint warnings, the SSR preview `<iframe>` toggle, `"Regenerate this slide"` / `"Shorten to fit"` buttons, and the 3-variant caption picker behind compact inline rows or collapsible panels so the 3-column composer stays uncluttered. Add exact `STEP_CODE`, `VS_TABLE`, and `HOOK_STAT` specs to `DESIGN.md` once built.
- **Verification check:** Live desktop (`1440×900`) and mobile (`390×844`) inspection with active warnings and AI actions visible.
