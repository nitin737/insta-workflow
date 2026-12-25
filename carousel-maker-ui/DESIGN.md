---
name: Go-AI Tech Neon
version: 0.2.0-alpha
description: "Carousel frame and Studio workspace design system combining deep obsidian surfaces with Go Cyan and Neural Violet accents."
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
  h1:
    fontFamily: "Space Grotesk"
    fontSize: "4.5rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  h2:
    fontFamily: "Space Grotesk"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.2
  body-md:
    fontFamily: "JetBrains Mono"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  code-text:
    fontFamily: "JetBrains Mono"
    fontSize: "0.9rem"
    fontWeight: 500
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
  sm: "6px"
  md: "16px"
  lg: "32px"
  full: "9999px"

spacing:
  xs: "8px"
  sm: "16px"
  md: "32px"
  lg: "64px"

components:
  carousel-frame:
    backgroundColor: "{colors.primary}"
    width: "1080px"
    height: "1080px" # 1:1 Square (default) or 1350px for 4:5 Portrait mode
    padding: "{spacing.lg}"
  code-block:
    backgroundColor: "{colors.secondary}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
    border: "1px solid {colors.neutral-muted}"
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

The system now spans two coupled layers anchored in the approved interactive prototype (`_bmad-output/initiative-carousel-studio-mvp/mockups/carousel-studio-mvp-prototype.html`):
1. **Exported Carousel Frame** — the 1080×1080 (1:1) or 1080×1350 (4:5) renderable slides, customizable per Brand Kit (`E02`).
2. **Studio Workspace Shell** — the editor, Brand Kit manager, variable-length slide strip (`E03`), publish queue, and calendar views (`E05`).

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
- **Route Nav (`route-nav`):** Top workspace bar linking `Classic Studio` (`/`), `Auto-Generate (API)` (`/auto`), and `Publish Queue` (`/queue`) plus a live active Brand Kit pill (`handle` + swatch dot).
- **Brand Kit Card (`brand-kit-card`):** Displays gradient initials avatar, handle, linked draft count, color swatch bars, background style, and inline confirm Delete (never browser `window.confirm`). Pair custom accent pickers with a live AA contrast ratio indicator.
- **Slide Strip Card (`slide-strip-card`):** Represents each slide in a variable-length deck (`1..N`) with drag handle (`⋮⋮`), layout-type pill (`REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`), optional overflow icon, accessible `‹ / ›` reorder buttons, `Duplicate`, and guarded `Delete` (disabled when 1 slide remains).
- **Calendar & Range Toolbar (`calendar-cell`):** Supports `Month`, `Week`, `Timeline`, and `List` view modes alongside status filter pills (`All`, `Awaiting`, `Approved`, derived `Scheduled*`, `Published`, `Failed`), `‹ Prev` / `Next ›` / `Today` date-range controls, and drag-and-drop event rescheduling into the slide-over `drawer-panel`.
- **Inline Banners (`inline-banner-error`):** Non-blocking recovery alerts for unreachable `insta-api`, validation failures, or local storage quota warnings that explicitly reassure creators local drafts and Brand Kits remain intact (`INV-5`).

## Do's and Don'ts
- **Do** strip all editor-only chrome (drag handles, dashed safe-zone guides, overflow warning badges, `+` tiles, and frame borders) during PNG, ZIP, PDF, and direct publish export (`INV-2`).
- **Do** pair drag-and-drop interactions (slide reordering, calendar rescheduling) with button/click alternatives for keyboard and touch users.
- **Do** handle Populated, Empty, Loading (skeleton shimmer), and Error states on every workspace surface.
- **Don't** invent a `SCHEDULED` enum badge label that hides the underlying `APPROVED` status inside the detail drawer; always clarify the derived rule.
- **Don't** mix Go Cyan (`{colors.tertiary}`) and Neural Violet (`{colors.neon-ai}`) in a 50/50 split on a single carousel card.
- **Don't** commit API credentials or cloud-sync assumptions inside browser-local Brand Kit forms (`INV-4`).