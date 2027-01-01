---
title: 'Recon: carousel-maker-ui Mantine Migration & Cleanup'
topic: 'carousel-maker-ui Mantine Migration & Cleanup'
sources:
- codebase
repository: C:/Users/nitin/Desktop/dev/insta-workflow
branch: feat/carousel-maker-ui-modern-redesign
commit: cb623d548f2136740edae83a2ea7d2d0ae921daf
ask: Clean up carousel-maker-ui and identify hand-rolled components replaceable with Mantine
status: complete
validation: normal
claims:
  disputed: 2
  unverified: 3
  verified: 11
created: '2027-01-01'
updated: '2027-01-01'
---

# Recon: carousel-maker-ui Mantine Migration & Cleanup

## Questions

1. Which `@mantine/core` (`^9.9.3`) and `@mantine/hooks` (`^9.9.3`) components and hooks are already adopted in `carousel-maker-ui/src/`, and how is the Mantine theme configured?
2. Which hand-rolled components in `carousel-maker-ui/src/components/` and `carousel-maker-ui/src/pages/` (modals, drawers, tabs, form controls, buttons, badges, alerts, tooltips, popovers, etc.) have direct `@mantine/core` / `@mantine/hooks` equivalents?
3. Which CSS files or rules in `carousel-maker-ui/src/styles/` and `carousel-maker-ui/src/index.css` duplicate Mantine styling/tokens versus domain-specific slide/canvas rendering styles?
4. What unused, dead, or duplicate components, styles, or utilities exist in `carousel-maker-ui/src/`?

## 1. Mantine Adoption Baseline & Theme Configuration

- **Installed packages:** Only `@mantine/core` (`^9.9.3`) and `@mantine/hooks` (`^9.9.3`) are declared in `carousel-maker-ui/package.json:15-16 (dependencies) @ cb623d5` [1]. `@mantine/notifications`, `@mantine/dates`, `@mantine/modals`, and `@mantine/form` are not installed.
- **Provider & theme setup:** There is no standalone `theme.ts` file; `createTheme` and `MantineProvider` (`defaultColorScheme="dark"`) are configured inline in `carousel-maker-ui/src/main.tsx:33-59 (theme) @ cb623d5` with `primaryColor: 'cyan'`, `defaultRadius: 'sm'`, Space Grotesk / JetBrains Mono font families, and a 10-shade `colors.cyan` scale (`#ECFEFF` to `#164E63`, `#00ADD8` at index 5) [2].
- **CSS import order:** `@mantine/core/styles.css` is imported first (`carousel-maker-ui/src/main.tsx` line 5), followed by `./index.css` (line 6) and 12 feature stylesheets (lines 7-18).
- **`@mantine/hooks` usage:** Only `useDisclosure` is imported, in `carousel-maker-ui/src/AppRouter.tsx:12 (WorkspaceShell) @ cb623d5` for the mobile navigation drawer (`carousel-maker-ui/src/AppRouter.tsx:100 (WorkspaceShell) @ cb623d5`) [3].
- **`@mantine/core` usage (26 distinct symbols across 31 files):**
  - *Layout & navigation:* `AppShell`, `Burger`, `Drawer`, `Group`, `Stack`, `SimpleGrid`, `ScrollArea`, `Tabs`, `UnstyledButton` (across `AppRouter.tsx`, `QueueJobDrawer.tsx`, `BroadcastGrid.tsx`, `ReviewDesk.tsx`, `App.tsx`, `TabbedSlideEditor.tsx`, `AutoQueueToolbar.tsx`, and `AutoGeneratorPage.tsx`).
  - *Overlays:* `Modal` is used across all 9 modal/dialog components (`BrandKitBar.tsx`, `ConfirmDialog.tsx`, `DraftLibraryBar.tsx`, `InstagramAccountsModal.tsx`, `PublishToInstagramAction.tsx`, `RepurposeModal.tsx`, `SlideStripBar.tsx`, `SsrPreviewModal.tsx`, `auto-queue/InventTopicsPreviewModal.tsx`).
  - *Inputs & controls:* `ActionIcon`, `Button`, `Checkbox`, `ColorInput`, `Combobox`, `InputBase`, `NativeSelect`, `NumberInput`, `SegmentedControl`, `Select`, `Switch`, `TextInput`, `Textarea`, `useCombobox` (across slide forms, `EditorPanel.tsx`, `PillarCombobox.tsx`, `AspectRatioToggle.tsx`, `BrandKitBar.tsx`, `ConfirmDialog.tsx`, `RepurposeModal.tsx`, `ScheduleEditorTab.tsx`, `InboxFiltersBar.tsx`).
  - *Feedback & data display:* `Alert`, `Badge`, `Skeleton`, `Text` (`ErrorBoundary.tsx`, `InsightsPage.tsx`, `QueuePage.tsx`, `AutoQueueToolbar.tsx`).
- **Negative searches (`cb623d5`):** `theme.ts`/`theme.tsx` returned 0 hits; `@mantine/notifications|dates|modals|form` returned 0 hits.

## 2. Hand-Rolled UI Components with Mantine Equivalents

- **Modals / Dialogs (already Mantine):** All 9 modal/dialog surfaces use `@mantine/core` `Modal` (`carousel-maker-ui/src/components/ConfirmDialog.tsx:2 (ConfirmDialog) @ cb623d5` and 8 other modals); `modal-overlay|modal-card|modal-backdrop` returned 0 hits at `cb623d5`.
- **Drawers (Mantine shell + custom inner HTML/CSS):** `carousel-maker-ui/src/components/QueueJobDrawer.tsx:174-213 (QueueJobDrawer) @ cb623d5`, `carousel-maker-ui/src/components/auto-queue/BroadcastGrid.tsx:695-730 (BroadcastGrid) @ cb623d5`, and `ReviewDesk.tsx` wrap content in `@mantine/core` `Drawer` but use custom `.drawer-head`, `.drawer-title`, `.drawer-close-btn`, `.drawer-body`, and `.aq-drawer-*` containers [4].
- **Tabs (hand-rolled & hybrid):**
  - `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:1875-1890 (AutoGeneratorPage) @ cb623d5` implements a hand-rolled `<div className="simulator-dots" role="tablist">` with `<button role="tab">` [5].
  - `carousel-maker-ui/src/components/AutoQueuePanel.tsx:249-253 (AutoQueuePanel) @ cb623d5` and `carousel-maker-ui/src/components/TabbedSlideEditor.tsx:1178-1183 (TabbedSlideEditor) @ cb623d5` pair `@mantine/core` `Tabs` with raw `<div role="tabpanel">` containers instead of `Tabs.Panel`.
- **Native `<select>` controls:** `role="combobox"`/`role="listbox"` returned 0 hits (`PillarCombobox.tsx` uses Mantine `Combobox`), but native `<select>` with `.channel-handle-input--select`, `.aq-input`, or `.insights-select` remains in 10 `.tsx` files: `carousel-maker-ui/src/App.tsx:1171 (App) @ cb623d5`, `BrandKitBar.tsx` (lines 406, 1173, 1193, 1224), `PublishToInstagramAction.tsx` (line 482), `carousel-maker-ui/src/components/RepurposeModal.tsx:325-342 (RepurposeModal) @ cb623d5` (alongside Mantine `Select`), `AutoQueueToolbar.tsx` (lines 169-181), `carousel-maker-ui/src/components/auto-queue/ScheduleEditorTab.tsx:391-470 (ScheduleEditorTab) @ cb623d5` (alongside Mantine `Select`), `TopicBacklogTab.tsx` (lines 313-645), `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:1223-1637 (AutoGeneratorPage) @ cb623d5`, `InsightsPage.tsx` (lines 1026-1040), and `QueuePage.tsx` (lines 1108, 1165, 1190) [15].
- **Raw `<input>`, `<textarea>`, and `<input type="checkbox">` controls:**
  - Text/number/time/datetime-local/file `<input>` elements with custom CSS appear across 12 files (`BrandKitBar.tsx`, `DraftLibraryBar.tsx`, `InstagramAccountsModal.tsx`, `PublishToInstagramAction.tsx`, `QueueJobDrawer.tsx` lines 490-501, `RepurposeModal.tsx` lines 295-321, `TabbedSlideEditor.tsx` lines 120-1214, `ScheduleEditorTab.tsx` lines 353-491, `TopicBacklogTab.tsx` lines 345-670, `AutoGeneratorPage.tsx` lines 1192-1541, `InsightsPage.tsx` lines 1045-1055, `QueuePage.tsx` lines 1072-1845) [7].
  - Raw `<textarea>` elements appear in `PublishToInstagramAction.tsx` (lines 558-566), `TabbedSlideEditor.tsx` (lines 346-1303), and `TopicBacklogTab.tsx` (lines 422-429).
  - Raw `<input type="checkbox">` elements appear in `carousel-maker-ui/src/components/BrandKitBar.tsx:1298-1303 (BrandKitBar) @ cb623d5`, `carousel-maker-ui/src/components/PublishToInstagramAction.tsx:604-609 (PublishToInstagramAction) @ cb623d5`, `carousel-maker-ui/src/components/QueueJobDrawer.tsx:557-562 (QueueJobDrawer) @ cb623d5`, `carousel-maker-ui/src/components/auto-queue/InventTopicsPreviewModal.tsx:228-235 (InventTopicsPreviewModal) @ cb623d5`, and `carousel-maker-ui/src/pages/QueuePage.tsx:1625-1632 (QueuePage) @ cb623d5` (while `ConfirmDialog.tsx`, `RepurposeModal.tsx`, and `BentoGridSlideForm.tsx` use Mantine `Checkbox`) [8].
- **Badges, pills, and chips:** Custom `<span>`/`<div>` badges (`.aq-badge*`, `.draft-count-badge`, `.draft-source-pill`, `.ig-account-chip`, `.ig-format-chip`, `.reel-meta-chip`, `.lineage-chip`, `.slide-type-pill`, `.insights-badge`, `.queue-status-badge`, `.queue-qa-badge`) appear across 10 files (`AutoQueuePanel.tsx`, `BrandKitBar.tsx`, `DraftLibraryBar.tsx`, `QueueJobDrawer.tsx`, `TabbedSlideEditor.tsx`, `AutoQueueToolbar.tsx`, `TopicBacklogTab.tsx`, `VsTableSlide.tsx`, `InsightsPage.tsx`, `QueuePage.tsx`) [9].
- **Alerts & status banners:** Hand-rolled `role="alert"` / `role="status"` boxes (`.aq-banner*`, `.draft-notice-box`, `.draft-error-box`, `.publish-error-box`, `.publish-warning-box`, `.ig-route-warning-box`, `.editor-lint-warning-box`, `.queue-action-error`, `.queue-action-notice`, `.alert-banner`) remain across 9 files (`AutoQueuePanel.tsx`, `BrandKitBar.tsx`, `DraftLibraryBar.tsx`, `QueueJobDrawer.tsx`, `TabbedSlideEditor.tsx`, `PublishToInstagramAction.tsx`, `AutoGeneratorPage.tsx`, `InsightsPage.tsx`, `QueuePage.tsx`) [10].
- **Buttons, cards, tooltips, spinners:**
  - Raw `<button>` elements with `.btn*`, `.aq-btn*`, `.queue-dismiss-btn`, `.drawer-close-btn` appear across 25 components/pages (e.g., `BrandKitBar.tsx` 36 hits, `QueuePage.tsx` 29 hits, `DraftLibraryBar.tsx` 22 hits, `InstagramAccountsModal.tsx` 21 hits).
  - Custom card containers include `.queue-stat-card`, `.queue-new-job-card` (`QueuePage.tsx` lines 970, 1053), `.drawer-status-card` (`QueueJobDrawer.tsx` line 249), `.aq-empty-box` (`AutoQueuePanel.tsx` line 56), `.aq-skeleton-card` (`AutoQueuePanel.tsx` line 306), and `.insights-empty-card` (`InsightsPage.tsx` line 1186).
  - Tooltips use native `title` attributes (`QueueCalendarViews.tsx` line 449, `QueueJobDrawer.tsx` line 257, `QueuePage.tsx` line 1654); spinners use Lucide `<Loader2 className="auto-icon-spin" />` / `<Loader2 className="spin" />` (`QueueJobDrawer.tsx` line 524, `TabbedSlideEditor.tsx` line 1234, `TopicBacklogTab.tsx` line 439, `AutoQueueToolbar.tsx` line 203, `InsightsPage.tsx` line 1066).
  - **Negative searches (`cb623d5`):** `progress-bar`, `accordion`, and `.spinner` returned 0 hits.

## 3. CSS & Design System Overlap vs. Slide-Canvas Rendering

- **CSS file inventory (16 files):** `carousel-maker-ui/src/index.css` plus 12 feature CSS files are imported in `carousel-maker-ui/src/main.tsx` (lines 5-18); three v2 auto-queue stylesheets (`auto-queue-v2-tz.css`, `auto-queue-v2-inbox.css`, `auto-queue-v2-backlog.css`) are imported directly inside route/component files (`AppRouter.tsx`, `AutoQueuePage.tsx`, `ScheduleEditorTab.tsx`, `InboxFiltersBar.tsx`, `BroadcastGrid.tsx`, `SlotReviewPane.tsx`, `InventTopicsPreviewModal.tsx`, `StockStrip.tsx`, `TopicBacklogTab.tsx`).
- **Purely domain-specific slide/export CSS (1 file):** `carousel-maker-ui/src/styles/base-slide.css:1-1867 (base-slide) @ cb623d5` is a synced mirror of `renderer/src/templates/shared/base-slide.css` (lines 3-5) defining `:where(:root)` slide tokens (`--type-*`, `--radius-*`, `--surface-*`, `--ink-*` at lines 25-104), `.slide-wrapper`, rails, and all 10 slide archetypes [11].
- **Mixed shell + preview-canvas CSS (2 files):**
  - `carousel-maker-ui/src/index.css:2-1014 (index) @ cb623d5` mixes app-shell chrome (`:root` tokens lines 2-45, `.workspace-*` lines 70-224, `.btn*` lines 274-333, `.editor-panel` / `.textarea-json` / `.channel-handle-input` lines 365-526, `.tabbed-slide-editor` / `.form-*` lines 528-784, `.alert-banner` lines 786-951, `.slide-card-shell` / `.slide-toolbar` lines 1017-1102, `.route-nav*` lines 1301-1423, `.pillar-combobox*` lines 1425-1582) with the scaled preview wrapper `.carousel-grid` / `.slide-slot` / `.slide-scale-frame` (lines 953-1014) [12].
  - `carousel-maker-ui/src/styles/static-formats.css` mixes 9:16 Story preview safe-zone guides (`.story-safe-zone-*` at lines 61-107) with UI-chrome chips, pills, panels, and modal grids (lines 5-59, 109-366).
- **Purely app-shell / UI-chrome CSS (14 files in `carousel-maker-ui/src/styles/`):** `slide-blocks.css` (lines 1-182: editor lint boxes, AI toolbar, caption cards), `slide-strip.css` (lines 1-237: reorderable strip & add-slide modal), `static-formats.css` (mixed with Story safe-zone overlay), `auto-generator.css`, `auto-queue.css` (defines its own `--aq-*` token aliases at lines 34-63), `auto-queue-v2-tz.css`, `auto-queue-v2-inbox.css`, `auto-queue-v2-backlog.css`, `brand-kits.css`, `drafts.css`, `insights.css`, `instagram-accounts.css`, `publish-modal.css`, and `queue.css` contain zero `#slide-N` or `.slide-wrapper` CSS rules (`git grep` returned 0 CSS rule hits across all 14 files at `cb623d5`, only comments at `slide-strip.css` line 1 and `static-formats.css` line 61) [16].
- **`DESIGN.md` vs `index.css` token drift:** `carousel-maker-ui/DESIGN.md:3-92 (DESIGN) @ cb623d5` defines `status-info: "#00ADD8"` (line 24) and `shell-code-bg` / `shell-code-border` (lines 18-19), whereas `carousel-maker-ui/src/index.css:20-30 (index) @ cb623d5` defines `--color-status-info: #38BDF8` and `--color-code-bg` / `--color-code-border`, plus extra tokens (`--color-surface-card`, `--color-surface-glass`, `--color-border-subtle`, `--color-danger`, `--color-code-accent`).

## 4. Unused, Dead, and Duplicate UI Files / Helpers

- **Unreferenced files:** Zero unused/unreferenced component, style, hook, or utility files exist in `carousel-maker-ui/src/` at `cb623d5`; every file is reachable from `carousel-maker-ui/src/main.tsx` (`carousel-maker-ui/index.html` line 16) except the ambient declaration `carousel-maker-ui/src/vite-env.d.ts` [14].
- **Duplicate UI / helper implementations:**
  - `readStorage` / `writeStorage` localStorage helpers are identically defined in both `carousel-maker-ui/src/App.tsx:105-119 (readStorage) @ cb623d5` and `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:182-196 (readStorage) @ cb623d5`.
  - `carousel-maker-ui/src/App.tsx:922 (App) @ cb623d5` delegates the header and `Header Theme Style` Mantine `Select` to `carousel-maker-ui/src/components/Header.tsx:13-38 (Header) @ cb623d5` and `carousel-maker-ui/src/components/EditorPanel.tsx:207-214 (EditorPanel) @ cb623d5`, whereas `carousel-maker-ui/src/pages/AutoGeneratorPage.tsx:1524-1529 (AutoGeneratorPage) @ cb623d5` renders `PublishToInstagramAction` + `ExportBundleButtons` and a native `<select id="auto-header-theme-select">` directly.
  - `carousel-maker-ui/src/components/Slides/CodeBlock.tsx:11-29 (parseLines) @ cb623d5` and `carousel-maker-ui/src/components/Slides/ShikiCodeDiff.tsx:18-24 (stripNotation) @ cb623d5` both duplicate `NOTATION_RE` (`[!code focus|++|--]`) parsing and `.shiki-code-body` window chrome.
  - Timezone/clock helpers overlap across `carousel-maker-ui/src/utils/dateTime.ts:29 (getBrowserTimeZoneShortLabel) @ cb623d5`, `carousel-maker-ui/src/utils/autoQueueTimezoneHelpers.ts:122 (getTimeZoneShortLabel) @ cb623d5`, and `carousel-maker-ui/src/utils/autoQueueHelpers.ts:315-372 (formatClockInZone) @ cb623d5`.

## Cross-question findings

- **Partial Mantine migration creates dual-styling surfaces:** Modals (`Modal`), drawers (`Drawer`), segmented controls (`SegmentedControl`), and `PillarCombobox` (`Combobox`) have already migrated to `@mantine/core`, while inner drawer headers, `Tabs.Panel` bodies, `<select>`, `<input>`, `<textarea>`, `<input type="checkbox">`, badges, alerts, and `<button>` elements still rely on 14 shell CSS files (`auto-queue.css`, `queue.css`, `brand-kits.css`, `drafts.css`, `insights.css`, `instagram-accounts.css`, `publish-modal.css`, etc.) and `index.css`.
- **Safe vs. unsafe CSS cleanup boundary:** Only `base-slide.css`, `.carousel-grid`/`.slide-slot`/`.slide-scale-frame` in `index.css`, and `.story-safe-zone-*` in `static-formats.css` style the `#slide-N` export/preview DOM; all other CSS in `src/styles/` is app-shell chrome.
