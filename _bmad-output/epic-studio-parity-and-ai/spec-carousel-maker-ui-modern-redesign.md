---
title: "Carousel Maker UI Modern Workspace Redesign"
source: "User request: revamp the carousel-maker-ui design, use an open-source React component library, remain responsive, and preserve carousel template design"
references:
  - carousel-maker-ui/DESIGN.md
  - carousel-maker-ui/src/AppRouter.tsx
  - carousel-maker-ui/src/index.css
  - _bmad-output/epic-studio-parity-and-ai/brainstorm-rewamp-ui-design-as-per-modern-standard/ideas.md
  - _bmad-output/ux-audit-carousel-studio/ux-audit-carousel-studio.md
---

## Intent & Invariants

Revamp every routed `carousel-maker-ui` workspace surface in one implementation pass with a modern, responsive “Refined Obsidian IDE” visual system built on Mantine, while preserving the existing carousel slide/template rendering and creator workflows. The visual direction uses compact dark surfaces, crisp borders, dense but readable controls, cyan as the primary focal accent, and violet only for secondary AI/context actions. The workspace uses balanced product density rather than extreme IDE compression.

1. **INV-1** — WHEN the redesign renders, the workspace shall preserve existing creator workflows, API contracts, draft/Brand Kit persistence, publishing behavior, and exported slide media.
2. **INV-2** — WHEN the redesign touches exported slide/template rendering, the template shall remain visually and structurally unchanged unless the user explicitly approves a template-design change.
3. **INV-3** — WHEN a workspace surface renders on mobile or laptop widths, the interface shall remain usable without horizontal page overflow and shall retain accessible touch targets and keyboard behavior.
4. **INV-4** — WHEN the redesign introduces or replaces UI components, the implementation shall use Mantine primitives and theme tokens for the workspace shell, routed pages, forms, controls, dialogs, menus, tables, queues, filters, loading states, empty states, and status surfaces rather than duplicating one-off styling.
5. **INV-5** — WHEN the redesign applies the Refined Obsidian IDE direction, the workspace shall remain creator-focused and compact without copying Facebook branding, layout, iconography, or product-specific visual assets.

**Out of scope**
- Redesigning exported carousel/reel/story templates or the rendered slide archetypes.
- Backend API, persistence schema, authentication, publishing, or rendering pipeline changes.
- Pixel-identical replication of Facebook or any other third-party product.

**Must not change**
- Existing routes, route behavior, saved draft compatibility, Brand Kit compatibility, and export/publish contracts.
- Existing slide dimensions, ratios, safe zones, export formats, or template content.

## Requirements

1. **REQ-01** — WHEN the user opens `carousel-maker-ui`, the workspace shall present a cohesive modern shell with clear product identity, route navigation, account status, and primary workspace actions using Mantine components and the Refined Obsidian IDE theme.
2. **REQ-02** — WHEN the user navigates among `/`, `/auto`, `/auto-queue`, `/queue`, and `/insights`, the shared shell and routed surfaces shall keep route context, active state, account access, and visual hierarchy consistently modern and compact.
3. **REQ-03** — WHERE the viewport is laptop-sized, the workspace shall present a compact desktop sidebar for primary routes and shall reserve the main canvas for the active creator workflow.
4. **REQ-04** — WHERE the viewport is mobile-sized, the workspace shall provide the same primary routes through a Mantine mobile drawer and shall keep the active route and account access discoverable.
5. **REQ-05** — WHERE the viewport is laptop-sized, the workspace shall use efficient multi-column layouts that prioritize editor, preview, and action surfaces without crowding.
6. **REQ-06** — WHERE the viewport is mobile-sized, the workspace shall use stacked layouts, horizontally scrollable filter strips when appropriate, and touch-friendly controls of at least 40px height.
7. **REQ-07** — WHEN the user views loading, empty, error, or populated states, the redesigned surfaces shall retain clear status copy, recovery actions, and existing local-state reassurances.
8. **REQ-08** — WHEN the user interacts with dialogs, menus, tabs, buttons, form controls, filters, tables, queues, and status surfaces, Mantine shall provide consistent focus, hover, pressed, disabled, loading, and keyboard states.
9. **REQ-09** — WHEN a route renders at 390px and at 1440px, the page shall have no horizontal page overflow and the primary task shall remain reachable without zooming or truncated controls.
10. **REQ-10** — WHEN a user completes a draft, generation, queue, or insights task, the redesign shall preserve the same observable result and navigation behavior as the current implementation.
11. **REQ-11** — WHEN the redesign is implemented, the project shall document Mantine setup, theme tokens, responsive breakpoints, and component migration conventions in `carousel-maker-ui/README.md` or an adjacent setup document.
12. **REQ-12** — WHEN the redesign is verified, the existing `carousel-maker-ui` lint, typecheck, test, and build commands shall pass.

## Refined Flow Contracts

The following flow contracts define the intended mobile-first interaction model. They describe workspace behavior only; they do not change exported carousel, reel, story, or single-image templates.

### Global navigation and account status

- WHEN the user is on a laptop-sized viewport, the workspace shall show a compact persistent sidebar containing product identity, `/`, `/auto`, `/auto-queue`, `/queue`, and `/insights`, plus account status and a clear account-management action.
- WHEN the user is on a mobile-sized viewport, the workspace shall place the same routes inside a drawer opened by a visible menu control, and the active route shall remain identifiable in the page header.
- WHEN the account status is healthy, expiring, expired, or unavailable, the sidebar/drawer shall show a compact semantic status indicator without exposing transport or internal implementation jargon.
- WHEN the user opens account management, the workspace shall preserve the current route and restore focus to the trigger when the dialog closes.

### Classic Studio

- WHEN the user opens Classic Studio, the workspace shall prioritize the active deck: deck/draft context, primary preview, slide navigation, and essential export/publish actions.
- WHERE the viewport is laptop-sized, the workspace shall use a compact editor/preview arrangement with slide controls and inspector surfaces that do not obscure the active preview.
- WHERE the viewport is mobile-sized, the workspace shall present one primary task surface at a time and provide explicit Editor/Preview switching, with the active slide visible after switching.
- WHEN the user changes slides, loads a draft/preset, edits JSON, or switches editor modes, the interface shall preserve unsaved-state feedback and prevent accidental destructive replacement.
- WHEN the user reaches the slide limit or a validation/export warning occurs, the interface shall show the issue near the affected control and keep recovery guidance actionable.

### Auto-Generate

- WHEN the user starts an auto-generation task, the workspace shall group inputs by task stage: source/content, format and length, brand/context, and generation action.
- WHERE the viewport is laptop-sized, the workspace shall keep inputs and the live/generated preview visible in a practical split layout.
- WHERE the viewport is mobile-sized, the workspace shall place inputs before the preview and keep the Generate/Cancel action sticky or otherwise immediately reachable.
- WHEN generation is running, cancelled, successful, or failed, the interface shall show task-specific progress and retain prior valid generated state for recovery.
- WHEN the user selects media format or reel options, dependent controls shall update visibly and invalid combinations shall explain how to correct them.

### Auto-Queue

- WHEN the user opens Auto-Queue, the workspace shall emphasize the next scheduled/run state, topic backlog, review queue, and primary scheduling controls.
- WHERE the viewport is laptop-sized, the workspace shall use a compact operational layout that keeps backlog/review context visible without overcrowding.
- WHERE the viewport is mobile-sized, the workspace shall prioritize the current review or scheduling task, with secondary tabs and filters available through scrollable controls or drawers.
- WHEN topics are loading, empty, blocked, ready for review, or scheduled, the interface shall expose the state and the next valid action for each item.
- WHEN the user approves, rejects, edits, or schedules an item, the interface shall confirm the change with visible success/error feedback and preserve rollback/recovery behavior.

### Publish Queue

- WHEN the user opens Publish Queue, the workspace shall present date range, status/account filters, queue summary, and the next actionable jobs in a clear hierarchy.
- WHERE the viewport is laptop-sized, the workspace shall support calendar/timeline/list views without hiding the filter and range controls.
- WHERE the viewport is mobile-sized, the workspace shall default to a compact list or agenda-style task surface, with Month/Week/Timeline/List switching available without crowding.
- WHEN a job is selected, the workspace shall open a responsive drawer/detail surface containing status, timing, retry/reschedule actions, repurpose actions, and recovery context.
- WHEN a reschedule or retry is attempted, the interface shall show pending state and rollback or retry guidance on failure.

### Insights

- WHEN the user opens Insights, the workspace shall lead with the current recommendation or primary performance summary, followed by engagement breakdowns and discovery actions.
- WHERE the viewport is laptop-sized, the workspace shall use a compact dashboard grid that keeps recommendation, key averages, and discovery controls scannable.
- WHERE the viewport is mobile-sized, the workspace shall stack insight cards in task order and avoid dense side-by-side charts or controls.
- WHEN insight data is loading, empty, stale, unavailable, or populated, the interface shall distinguish those states and offer a valid refresh or recovery action.
- WHEN the user triggers discovery or sync, the interface shall show progress and keep existing drafts/Brand Kits explicitly safe.

### Instagram Accounts

- WHEN the user opens account management, the workspace shall present connected accounts, health, expiry/recovery state, and Add/Rotate/Edit/Delete actions.
- WHEN the user adds or rotates an account, the flow shall minimize steps to identity/account selection, credential entry, validation, and save; optional details shall remain secondary.
- WHEN account validation succeeds or fails, the interface shall show the result immediately next to the relevant action and keep retry available without reopening the full form.
- WHERE the viewport is mobile-sized, the interface shall use full-width account cards and full-width primary actions rather than compressed inline controls.
- WHEN a token is entered or rotated, the interface shall keep the value ephemeral, mask or clear it appropriately, and never imply browser persistence.
- WHEN an account is deleted or rotated, the interface shall use an in-product confirmation and preserve focus and route context.

### Brand Kits

- WHEN the user opens Brand Kits, the workspace shall present saved kits, active kit state, creation/edit controls, and a live preview.
- WHEN the user creates or edits a kit, the workspace shall prioritize the live preview and place the active editing controls beside it on laptop and immediately before it on mobile.
- WHEN the user changes a visible kit property, the preview shall update without requiring a save or navigation.
- WHERE the viewport is laptop-sized, the workspace shall keep kit selection/forms and preview in a practical split layout.
- WHERE the viewport is mobile-sized, the workspace shall use stacked create/edit and preview surfaces with the active kit summary visible.
- WHEN the user edits colors, fonts, background style, logo, or CTA, the interface shall show a live preview and accessible contrast guidance.
- WHEN a kit is deleted or replaced, the interface shall use explicit in-product confirmation and prevent accidental loss of the active selection.

### Draft Library

- WHEN the user opens Draft Library, the workspace shall present searchable saved drafts, route/source context, updated metadata, and open/delete actions.
- WHEN the user has recent drafts, the workspace shall show a compact recent-drafts strip above the full searchable library.
- WHEN the user opens a draft, the recent-drafts strip and full library shall use the same open behavior and preserve the active route/source context.
- WHERE the viewport is mobile-sized, the workspace shall use full-width draft cards and avoid dense metadata rows.
- WHEN the user opens a draft over unsaved state, the interface shall offer an explicit in-product confirmation with Keep Editing and Discard Changes choices.
- WHEN draft storage is unavailable or corrupt, the interface shall explain the issue and preserve the current in-memory workspace where possible.

### Publishing / Scheduling

- WHEN the user starts publishing or scheduling, the workspace shall present target account, format, timing, caption/hashtags, validation, and final action in a clear sequence.
- WHEN publishing or scheduling is available, the interface shall use one guided page with essential fields visible in task order and advanced options collapsed behind an explicit control.
- WHEN the user has completed the required fields, the final Publish/Schedule action shall remain visible and shall summarize target account, format, and timing before submission.
- WHERE the viewport is mobile-sized, the interface shall use stacked sections and sticky or clearly reachable primary actions.
- WHEN validation fails or an account expires, the interface shall identify the affected field and provide a direct recovery action.
- WHEN publishing or scheduling is pending, successful, or failed, the interface shall show a clear result and preserve enough context to retry or reopen the draft/job.

### Refined Mobile Interaction Details

- WHEN Instagram account credentials are entered on mobile, the keyboard and viewport shall keep the validation/save action reachable.
- WHEN a Brand Kit preview is edited on mobile, the user shall be able to switch between Edit and Preview without losing the current field values.
- WHEN the Draft Library is opened on mobile, recent drafts shall remain horizontally compact and the full library shall support search and vertical scrolling without page overflow.
- WHEN publishing or scheduling on mobile, the primary action shall remain reachable while the user is in the caption, timing, or validation sections.

## Mobile Interaction Rules

1. WHEN a route renders on mobile, the interface shall keep at least 40px-high primary controls and avoid requiring precise pointer interaction.
2. WHEN a route contains horizontal tabs, filters, or route strips, the interface shall scroll within that control and indicate overflow without causing horizontal page overflow.
3. WHEN a modal or drawer is open on mobile, the interface shall trap focus, keep the close action reachable, and avoid a full-height form that hides its primary action.
4. WHEN an action is destructive or replaces unsaved work, the interface shall use an explicit in-product confirmation and preserve keyboard focus recovery.
5. WHEN a status or warning is shown, the interface shall use text plus semantic color so meaning does not depend on color alone.

## Verification

- Add or update focused UI tests for the shared navigation and responsive shell behavior where the existing test harness supports it.
- Verify all routed workspace surfaces use Mantine for their primary structure and interactive controls, except intentionally retained rendered carousel/template surfaces.
- Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` from `carousel-maker-ui/`.
- Start the Vite app and inspect `/`, `/auto`, `/auto-queue`, `/queue`, and `/insights` at 390x844 and 1440x900.
- Verify the desktop sidebar and mobile drawer expose every route with correct active-state, keyboard, and account-access behavior.
- Verify no horizontal page overflow, route navigation remains usable, primary actions remain accessible, and dialogs remain keyboard operable.
- Verify a saved draft, generated preview, queue view, and Brand Kit flow retain existing behavior after the shell redesign.
- Verify exported/previewed carousel templates are unchanged apart from intentional shell-only styling.
