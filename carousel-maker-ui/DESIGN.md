---
name: Go-AI Tech Neon (Refined Obsidian Bento)
version: 0.5.0
description: "Carousel frame (4:5 default 1080×1350, Editorial Theme System presets) and Studio workspace design system backed by shared base-slide.css custom properties (--color-*, --font-*, --type-*, --radius-*)."
colors:
  # Exported Carousel Frame Tokens (unchanged baseline)
  primary: "#0B0F19"        # Deep Matte Tech Obsidian (Background)
  secondary: "#1E293B"      # Charcoal Slate (Card containment / structural frames)
  tertiary: "#00ADD8"       # Go Cyan Accent (Primary focus & code keywords)
  neon-ai: "#8B5CF6"        # Neural Violet (AI/ML context elements)
  neutral-bright: "#F8FAFC" # Frost White (Headers & primary text)
  neutral-muted: "#94A3B8"  # Steel Gray (Subtitles, code annotations, & body text)

  # Studio Workspace Shell Tokens (E02 · E03 · E05)
  shell-void: "#05070C"        # Outer studio canvas & queue backdrop
  shell-nav: "#070A12"         # Top workspace router bar & form input fill
  shell-card-solid: "#111827"  # Elevated opaque panels & drawers
  shell-code-bg: "#0D1117"     # Editor & diff code surface
  shell-code-border: "#30363D" # Code surface hairline border
  text-secondary: "#CBD5E1"    # Secondary UI labels, pills, & metadata

  # Semantic Status Tokens (Queue, Calendar, QA, & Validation)
  status-warning: "#FBBF24"    # Awaiting approval (COMPLETED) & safe-zone overflow
  status-info: "#00ADD8"       # Approved (unscheduled) & active processing
  status-scheduled: "#A78BFA"  # Derived Scheduled (APPROVED + scheduledAt != null)
  status-success: "#34D399"    # Published & AA contrast pass
  status-danger: "#F87171"     # FAILED / PUBLISH_FAILED & inline error recovery

typography:
  # Canonical Slide Type Scale (--type-* in base-slide.css, 1080px canvas)
  slide-hero:
    fontFamily: "Space Grotesk"
    fontSize: "6.4rem"      # --type-hero
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.03em"
  h1:
    fontFamily: "Space Grotesk"
    fontSize: "3.2rem"      # --type-h1 (legacy cover override: 4.5rem)
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.03em"
  h2:
    fontFamily: "Space Grotesk"
    fontSize: "2.25rem"     # --type-h2
    fontWeight: 600
    lineHeight: 1.2
  body-md:
    fontFamily: "Space Grotesk"
    fontSize: "1.55rem"     # --type-body (--type-body-lg: 1.65rem)
    fontWeight: 400
    lineHeight: 1.42
  code-text:
    fontFamily: "JetBrains Mono"
    fontSize: "1.5rem"      # --type-code (24px mobile-legible floor)
    fontWeight: 500
    lineHeight: 1.56
  slide-label:
    fontFamily: "JetBrains Mono"
    fontSize: "1.25rem"     # --type-label (--type-meta: 1.15rem)
    fontWeight: 700
    letterSpacing: "0.06em"
  ui-title:
    fontFamily: "Space Grotesk"
    fontSize: "1.05rem"
    fontWeight: 600
    lineHeight: 1.25
  ui-body:
    fontFamily: "Space Grotesk"
    fontSize: "0.82rem"
    fontWeight: 500
    lineHeight: 1.45
  ui-label:
    fontFamily: "JetBrains Mono"
    fontSize: "0.68rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.08em"

rounded:
  sm: "8px"      # --radius-sm (6px in matte-dark / editorial-paper & shell controls)
  code: "12px"   # --radius-code (8px in matte-dark, 10px in editorial-paper)
  card: "14px"   # --radius-card (8px in matte-dark, 10px in editorial-paper)
  md: "16px"     # shell panels (--rounded-md)
  lg: "32px"     # shell large (--rounded-lg)
  full: "9999px" # --radius-full / --rounded-full

spacing:
  xs: "8px"
  sm: "16px"
  md: "32px"
  lg: "64px"

components:
  carousel-frame:
    backgroundColor: "{colors.primary}"
    width: "1080px"
    height: "1350px" # 4:5 Portrait (default, Graph API max) or 1080px for 1:1 Square mode
    padding: "72px 68px 68px"
  code-block:
    backgroundColor: "#0F141F"
    rounded: "12px"
    padding: "20px 0"
    border: "1px solid #222D40"
    fontSize: "1.5rem" # 24px minimum mobile-legible floor on 1080px canvas
  badge-go:
    backgroundColor: "rgba(0, 173, 216, 0.1)"
    textColor: "{colors.tertiary}"
    rounded: "{rounded.sm}"
  badge-ai:
    backgroundColor: "rgba(139, 92, 246, 0.1)"
    textColor: "{colors.neon-ai}"
    rounded: "{rounded.sm}"
  route-nav:
    backgroundColor: "{colors.shell-nav}"
    textColor: "{colors.neutral-muted}"
    activeAccent: "{colors.tertiary}"
    minHeight: "44px"
  accounts-nav-btn:
    backgroundColor: "{colors.shell-card-solid}"
    borderColor: "{colors.neutral-muted}"
    activeBorder: "{colors.tertiary}"
    textColor: "{colors.neutral-bright}"
    rounded: "{rounded.sm}"
    minHeight: "36px" # 44px on <= 640px
  account-expiry-banner:
    dangerBackground: "rgba(239, 68, 68, 0.12)"
    warningBackground: "rgba(245, 158, 11, 0.12)"
    rounded: "{rounded.sm}"
  brand-kit-card:
    backgroundColor: "{colors.secondary}"
    activeBorder: "{colors.tertiary}"
    rounded: "{rounded.sm}"
    padding: "{spacing.sm}"
  slide-strip-card:
    backgroundColor: "{colors.secondary}"
    activeBorder: "{colors.tertiary}"
    dragOverBorder: "{colors.neon-ai}"
    rounded: "{rounded.sm}"
    padding: "{spacing.xs}"
  stat-card:
    backgroundColor: "{colors.shell-card-solid}"
    labelColor: "{colors.neutral-muted}"
    valueColor: "{colors.neutral-bright}"
    rounded: "{rounded.sm}"
    padding: "{spacing.sm}"
  filter-pill:
    backgroundColor: "{colors.shell-card-solid}"
    activeBorder: "{colors.tertiary}"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.full}"
  calendar-cell:
    backgroundColor: "{colors.primary}"
    todayTint: "rgba(0, 173, 216, 0.07)"
    dropTargetBorder: "{colors.neon-ai}"
    minHeight: "112px"
  drawer-panel:
    backgroundColor: "{colors.primary}"
    footerBackground: "{colors.shell-nav}"
    width: "410px"
  inline-banner-error:
    backgroundColor: "rgba(239, 68, 68, 0.12)"
    borderColor: "{colors.status-danger}"
    textColor: "{colors.neutral-bright}"
    rounded: "{rounded.sm}"
---

## Overview
High-retention tech blogging meets architectural minimalism. The interface replicates an ultra-premium IDE theme. Layouts should emphasize a spacious syntax-highlighted layout over messy graphic elements to instantly command the attention of professional software engineers.

The system now spans two coupled layers anchored in the approved interactive prototypes (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html` and `insights-e06-prototype.html`) and synced against shipped `carousel-maker-ui` (`v0.3.0`, 2026-12-30):
1. **Exported Media Frames** — renderable `CAROUSEL` (`1080×1080` 1:1 or `1080×1350` 4:5), `SINGLE_IMAGE` (`1:1`/`4:5` JPEG), `STORY` (`1080×1920` 9:16 JPEG with 250px top/bottom chrome safe zones), and `REEL` (`9:16` MP4 + cover), customizable per Brand Kit.
2. **Studio Workspace Shell** — four routed views (`Classic Studio`, `Auto-Generate (API)`, `Publish Queue`, `Insights`) plus shared modals (`Accounts`, `Brand Kits`, `Draft Library`, `Publish / Schedule`, `Repurpose`, `QueueJobDrawer`).

> **Option C — Refined Obsidian Bento (`v0.4.0`, 2026-12-31):**
> - Default `CAROUSEL` & `PDF` export ratio upgraded from `1:1` (`1080×1080`) to **`4:5` (`1080×1350`)** (`1:1` remains explicitly selectable).
> - Inner slides use crisp `#111827` cards, `#222D40` `1px` hairlines, `54px` subtle grid background, zero dual neon blur orbs, top progress bar + brand chip, and clean bottom rail (no heavy glass pill button).
> - Code slides (`CODE_DIFF` / `Slide3`, `STEP_CODE`, `QUICKSTART_CTA`) enforce **`>=24px` (`1.5rem`)** monospace typography; `CODE_DIFF` renders a unified offline Shiki-style diff window with line numbers, `+`/`−` diff gutter bands, and dimmed boilerplate.
> - `DEEP_DIVE_GRID` (`Slide4`) renders an **asymmetric Bento grid** (`.bento-grid`, featured full-width hero cell when `points.length >= 3`).
> - **Slide 1 (`REPO_HERO`) layout is intentionally preserved** (`GithubHeader`, `GithubHero`, `GithubStats`, `GithubLanguageBar`, `GithubContributors`) with Option C color, contrast, and typography polish only.
> - Mockup reference: `_bmad-output/design-direction-carousel-templates/mockups/carousel-template-comparison.html`.

> **Editorial Theme System, SSR Shiki & Bento Reference (`v0.5.0`, 2026-12-31):**
> - **Shared `base-slide.css` Contract (`v0.5.0`, 2026-12-31):** All 10 slide archetypes consume a single shared stylesheet (`renderer/src/templates/shared/base-slide.css`, mirrored byte-identically to `carousel-maker-ui/src/styles/base-slide.css` and enforced by `carousel-maker-ui/tests/baseSlideCssParity.test.ts`). Redesigns flow atomically via `--color-*`, `--font-*`, `--type-*`, `--radius-*`, `--surface-*`, `--ink-*`, and `--border-hairline` custom properties across both services without widening isolated Docker build contexts.
> - **3 Brand Kit Theme Presets** (selectable in Brand Kit modal; scoped to `#slide-N` / `.slide-inner`, never mutating shell `:root`):
>   - `obsidian-bento`: `#0B0F19` canvas, `#111827` cards, `#222D40` 1px hairlines, `#22D3EE` cyan accent, subtle 54px grid, Shiki `vesper`.
>   - `matte-dark`: `#0C0E12` canvas, `#13161C` cards, `#232730` 1px hairlines, `6px–8px` radii, single accent `#5E6AD2`, solid matte, zero glow/blur, Shiki `github-dark`.
>   - `editorial-paper`: `#F5F3EE` warm off-white paper, `#FFFFFF` cards, `#D6D0C4` hairlines, `#111318` ink, `Lora` serif headings + `JetBrains Mono` code, muted vermilion (`#C2410C`), cobalt (`#1D4ED8`), or teal (`#0F766E`) accent chips, Shiki `github-light`.
> - **SSR Shiki (`@shikijs/transformers`):** `renderer/` replaces Prism with cached async Shiki supporting `[!code focus]`, `[!code ++]`/`[!code --]`, optional CSS line numbers, and a strict **`<= 10` lines** rule across validator, linter, and prompts.
> - **`BENTO_GRID` Archetype (10th `SlideBlock`):** 2–3 asymmetric cells mixing `stat`, `checklist`, and `snippet` (`<= 10` lines).
> - **`DiagramSlide` v2:** Strict topological `LR`/`TB` layered lanes, optional subsystem role icons (`db`, `cache`, `queue`, `api`, `client`), `18px–19px` edge labels above nodes, and theme-aware SVG variables.

> **Note (`epic-studio-parity-and-ai`):** `SlideBlock` v2 (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`), pre-publish linting, sandboxed SSR HTML preview, and Classic Studio per-slide AI revisions / 3 caption variants (`Story 4`) are implemented across Studio, `insta-api`, and `renderer`.

## Colors
The system utilizes deep, high-contrast dark space backgrounds to allow clean neon code blocks and bold typography to jump off the mobile screen.
- **Primary (`{colors.primary}` #0B0F19):** Deep night background for exported slides, headers, and drawers; prevents eye strain during scrolling.
- **Shell Void (`{colors.shell-void}` #05070C) & Shell Nav (`{colors.shell-nav}` #070A12):** One step darker than `{colors.primary}` so active cards and the centered slide frame pop cleanly without heavy shadows.
- **Tertiary (`{colors.tertiary}` #00ADD8) & Neon-AI (`{colors.neon-ai}` #8B5CF6):** Used selectively for focal points, tags, and key operators. Never use both in a 50/50 split; prioritize one per card depending on context.
- **Status semantics (Queue & Calendar):**
  - `status-warning` (`#FBBF24`) — Awaiting review (`COMPLETED`) and safe-zone overflow badges.
  - `status-info` (`#00ADD8`) — `APPROVED` (unscheduled) and in-flight processing.
  - `status-scheduled` (`#A78BFA`) — Derived client-side `Scheduled` state (`APPROVED` with `scheduledAt != null`; no new backend enum required).
  - `status-success` (`#34D399`) — `PUBLISHED` and AA contrast check pass (`>= 4.5:1`).
  - `status-danger` (`#F87171`) — `FAILED` / `PUBLISH_FAILED`, destructive confirms, and inline recovery banners.

## Typography
Monospace font pairing (`JetBrains Mono` and `Space Grotesk`) creates a high-authority developer environment. Headings are intentionally tight and massive on exported slides; studio shell controls stay compact (`ui-title`, `ui-body`, `ui-label`) with uppercase monospace labels for metadata and badges. Provide offline-safe fallbacks (`'Segoe UI', system-ui, sans-serif` and `ui-monospace, Menlo, monospace`) when webfonts are unavailable.

## Layout & Spacing
- Every exported card must feature explicit 64px padding (`{spacing.lg}`) as a safe zone.
- Seamless Carousel: Visual cues (like code lines or gradient paths) must break through the right edge of a frame to guide the swipe action into the next card.
- **Studio shell breakpoints:**
  - Desktop (`> 1060px`): 3-column composer (`Deck Summary` · `Canvas + Slide Strip` · `SlideBlock Inspector`), 2-column Brand Kit manager (`List + Form` · `Live Preview`), and 7-column Mon–Sun calendar grid.
  - Mobile (`<= 1060px` / `390px` target): Single-column stacked workspace, full-width slide preview, scrollable 7-column month strip or single-column week stack, and `>= 40px` interactive touch targets.

## Components
- **Route Nav (`route-nav`):** Top workspace bar linking `Classic Studio` (`/`), `Auto-Generate (API)` (`/auto`), `Publish Queue` (`/queue`), and `Insights` (`/insights`), plus the right-aligned **`Accounts` button** (`accounts-nav-btn`) showing a worst-case account health status dot (`ACTIVE` green, `EXPIRING_SOON` amber, `EXPIRED`/`REVOKED` red). On `<= 768px`, wrap links cleanly so the `Accounts` control never crowds narrow (`390px`) viewports.
- **Brand Kit Card (`brand-kit-card`):** Displays gradient initials avatar, handle, linked Instagram account indicator, color swatch bars, background style (`solid`, `grid`, `radial`), font pair, and inline confirm Delete (never browser `window.confirm`). Pair custom accent pickers with a live AA contrast ratio indicator.
- **Slide Strip Card (`slide-strip-card`):** Represents each slide in a variable-length deck (`1..N`) with drag handle (`⋮⋮`), layout-type pill (10 shipped archetypes: `REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `QUICKSTART_CTA`, `DIAGRAM`, `STEP_CODE`, `VS_TABLE`, `HOOK_STAT`, `BENTO_GRID`), optional overflow icon, accessible `‹ / ›` reorder buttons, `Duplicate`, and guarded `Delete` (disabled when 1 slide remains).
- **Calendar & Range Toolbar (`calendar-cell`):** Supports `Month`, `Week`, `Timeline`, and `List` view modes alongside status filter pills (`All`, `Awaiting`, `Approved`, derived `Scheduled*`, `Published`, `Failed`), account filter pills (`All`, `Legacy`, connected handles), `‹ Prev` / `Next ›` / `Today` date-range controls, and drag-and-drop event rescheduling into the slide-over `drawer-panel`.
- **Date & Time Contract:** All `datetime-local` inputs (Publish, Queue, and Instagram Accounts) operate in the browser's local timezone and display the active timezone label; wire/persisted timestamps are UTC ISO-8601 (`...Z`), `GET /api/v1/carousels?from=&to=` passes `&tz=<IANA>` for date-only windows, and exported PNG/JPEG/ZIP/PDF filenames use sortable `YYYY-MM-DD`.
- **Queue Drawer & Repurpose Modal:** Slide-over `drawer-panel` handles scheduling with rollback safety, retry with optional container reset, lineage links (`sourceJobId`), reopen-in-Studio, and launching `RepurposeModal` (`STORY`, `SINGLE_IMAGE`, `REEL` fan-out from an existing carousel).
- **Accounts Modal & Expiry Banners (`account-expiry-banner`):** Manages connected Instagram accounts with ephemeral token inputs (cleared on close/unmount, never persisted client-side), inline rotate/edit/delete flows, and non-blocking `EXPIRED`/`EXPIRING_SOON` banners in `/insights` linking straight to `Rotate token`.
- **Discovery & Insights (`/insights`):** Shows 80/20 bandit split spotlight, bar/radial breakdown toggles by pillar and tone, click-to-sync discovery preview controls, and non-destructive handoff to `/auto`.
- **Inline Banners (`inline-banner-error`):** Non-blocking recovery alerts for unreachable `insta-api`, validation failures, or local storage quota warnings that explicitly reassure creators local drafts and Brand Kits remain intact (`INV-5`).

## Do's and Don'ts
- **Do** strip all editor-only chrome (drag handles, dashed safe-zone guides, `250px` Story overlays, overflow warning badges, `+` tiles, and frame borders) during PNG, JPEG, ZIP, PDF, and direct publish export (`INV-2`).
- **Do** pair drag-and-drop interactions (slide reordering, calendar rescheduling) with button/click alternatives for keyboard and touch users.
- **Do** keep every modal/drawer on a shared accessibility contract: `role="dialog"`, `aria-modal="true"`, `Tab` focus trap, `Escape` dismissal, and focus restoration to the opener.
- **Do** declare all shell/status tokens in `carousel-maker-ui/src/index.css :root` and honor `@media (prefers-reduced-motion: reduce)` globally rather than duplicating raw hex codes per feature stylesheet.
- **Do** handle Populated, Empty, Loading (skeleton shimmer), and Error states on every workspace surface.
- **Don't** surface internal epic/ticket IDs or transport jargon (e.g., `E06`, `E02`, `CORS OK`) in user-facing badges, status pills, or tooltips.
- **Don't** use browser `window.confirm` / `window.alert` dialogs (use inline confirms or an in-page styled dialog — remaining legacy call sites tracked in `_bmad-output/ux-audit-carousel-studio/ux-audit-carousel-studio.md`).
- **Don't** invent a `SCHEDULED` enum badge label that hides the underlying `APPROVED` status inside the detail drawer; always clarify the derived rule.
- **Don't** mix Go Cyan (`{colors.tertiary}`) and Neural Violet (`{colors.neon-ai}`) in a 50/50 split on a single carousel card.
- **Don't** commit API credentials, persist Instagram tokens in browser storage, or assume cloud-sync inside browser-local Brand Kit forms (`INV-4`).

## Implementation Drift Notes (`v0.3.0`)
Tracked in [_bmad-output/ux-audit-carousel-studio/ux-audit-carousel-studio.md](../_bmad-output/ux-audit-carousel-studio/ux-audit-carousel-studio.md):
- `src/index.css :root` does not yet declare the `shell-*` and `status-*` variables above or offline-safe font fallbacks (remediation slice `UX-1`).
- `.route-nav` CSS currently lives in `src/styles/auto-generator.css` and expands to `141px` (3 rows) at `390×844` — consolidate into `src/index.css` as a compact `<=88px` bar with scroll fade cues on horizontal chip strips (`UX-2`).
- Live Playwright `390×844` / `1440×900` contrast pass confirmed `--color-neutral-muted` (`#94A3B8`) passes AA `4.5:1` on dark shell surfaces, but flagged `.brand-kit-avatar` (`#F8FAFC` on `#00ADD8` = `2.52:1`), 4 Classic Studio slide accents (`.code-tab--danger` `3.39:1`, `.github-pill-slash` `3.81:1`, `.badge-ai` `4.13:1`, `.s2-card-icon--before` `4.45:1`), and Dreamstime watermarks in `public/background.png` and `public/slide1-bg.jpg` (`UX-1`).
- `BrandKitBar` (Create/Edit), `DraftLibraryBar`, and `PublishToInstagramAction` modals still need `Tab` focus traps + trigger focus return; 7 `window.confirm` call sites remain (`UX-3`).