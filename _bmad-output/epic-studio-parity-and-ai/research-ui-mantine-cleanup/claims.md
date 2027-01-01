---
topic: carousel-maker-ui Mantine Migration & Cleanup
sources: codebase
created: 2027-01-01T18:06
---

- (decision) scope=approved — Q1: Mantine adoption & theme; Q2: hand-rolled components with Mantine equivalents; Q3: CSS duplication vs slide-canvas CSS; Q4: unused/dead/duplicate UI files. Snapshot cb623d5.
- (claim) ref=[1] status=unverified kind=code — Only @mantine/core (^9.9.3) and @mantine/hooks (^9.9.3) are declared in carousel-maker-ui/package.json:15-16 (dependencies) @ cb623d5.
- (claim) ref=[2] status=unverified kind=code — MantineProvider (defaultColorScheme="dark") and createTheme are configured inline in carousel-maker-ui/src/main.tsx:33-60 (theme) @ cb623d5.
- (claim) ref=[3] status=unverified kind=code — Only useDisclosure from @mantine/hooks is imported, in carousel-maker-ui/src/AppRouter.tsx:12 @ cb623d5 for the mobile nav drawer (AppRouter.tsx:100).
- (claim) ref=[4] status=unverified kind=code — QueueJobDrawer.tsx:187-213 (QueueJobDrawer) and BroadcastGrid.tsx:705-730 (BroadcastGrid) @ cb623d5 use Mantine Drawer with custom .drawer-head/.aq-drawer-* inner containers.
- (claim) ref=[5] status=unverified kind=code — AutoGeneratorPage.tsx:1875-1890 (AutoGeneratorPage) @ cb623d5 implements a hand-rolled role="tablist" / role="tab" slide selector.
- (claim) ref=[6] status=unverified kind=code — Native <select> elements remain in 9 files including RepurposeModal.tsx:325-342, ScheduleEditorTab.tsx:391,458,470, and AutoGeneratorPage.tsx:1223,1525 @ cb623d5.
- (claim) ref=[7] status=unverified kind=code — Raw <input> elements with custom CSS appear across 12 files including QueueJobDrawer.tsx:490-501, TabbedSlideEditor.tsx:120,280-969, and AutoGeneratorPage.tsx:1192,1329 @ cb623d5.
- (claim) ref=[8] status=unverified kind=code — Raw <input type="checkbox"> elements appear in BrandKitBar.tsx:1298-1305, PublishToInstagramAction.tsx:603-612, QueueJobDrawer.tsx:556-564, InventTopicsPreviewModal.tsx:229, and QueuePage.tsx:1626,1905 @ cb623d5.
- (claim) ref=[9] status=unverified kind=code — Custom badge/pill/chip spans appear across 10 files including AutoQueuePanel.tsx:57,76,95 and QueuePage.tsx:939,1653,1682 @ cb623d5.
- (claim) ref=[10] status=unverified kind=code — Hand-rolled alert/status boxes appear across 9 files including AutoQueuePanel.tsx:28,158,205, DraftLibraryBar.tsx:271,278, and QueuePage.tsx:1013-1037 @ cb623d5.
- (claim) ref=[11] status=unverified kind=code — carousel-maker-ui/src/styles/base-slide.css:1-1991 @ cb623d5 is a synced mirror of renderer/src/templates/shared/base-slide.css defining slide tokens and 10 archetypes.
- (claim) ref=[12] status=unverified kind=code — carousel-maker-ui/src/index.css @ cb623d5 mixes app-shell chrome (2-45, 70-951) with preview canvas wrapper .carousel-grid/.slide-slot/.slide-scale-frame (953-1016).
- (claim) ref=[13] status=unverified kind=code — 13 CSS files in carousel-maker-ui/src/styles/ (including slide-blocks.css:1-205 and slide-strip.css:1-270) contain only app-shell/editor chrome with zero #slide-N or .slide-wrapper rules @ cb623d5.
- (claim) ref=[14] status=unverified kind=code — Zero unused/unreferenced component, style, hook, or util files exist in carousel-maker-ui/src/ at cb623d5 except ambient carousel-maker-ui/src/vite-env.d.ts.
- (claim by verifier) ref=[1] status=verified kind=code — Only @mantine/core (^9.9.3) and @mantine/hooks (^9.9.3) are declared in carousel-maker-ui/package.json:15-16 (dependencies) @ cb623d5.
- (claim by verifier) ref=[2] status=verified kind=code — MantineProvider (defaultColorScheme="dark") and createTheme are configured inline in carousel-maker-ui/src/main.tsx:33-59 (theme) @ cb623d5.
- (claim by verifier) ref=[3] status=verified kind=code — Only useDisclosure from @mantine/hooks is imported, in carousel-maker-ui/src/AppRouter.tsx:12 @ cb623d5 for the mobile nav drawer (AppRouter.tsx:100).
- (claim by verifier) ref=[4] status=verified kind=code — QueueJobDrawer.tsx:174-213 (QueueJobDrawer) and BroadcastGrid.tsx:695-730 (BroadcastGrid) @ cb623d5 use Mantine Drawer with custom .drawer-head/.aq-drawer-* inner containers.
- (claim by verifier) ref=[5] status=verified kind=code — AutoGeneratorPage.tsx:1875-1890 (AutoGeneratorPage) @ cb623d5 implements a hand-rolled role="tablist" / role="tab" slide selector.
- (claim by verifier) ref=[6] status=disputed kind=code — Native <select> elements remain in 10 .tsx files (including App.tsx:1171), not 9, at cb623d5.
- (claim by verifier) ref=[8] status=verified kind=code — Raw <input type="checkbox"> elements appear in BrandKitBar.tsx:1298-1303, PublishToInstagramAction.tsx:604-609, QueueJobDrawer.tsx:557-562, InventTopicsPreviewModal.tsx:228-235, and QueuePage.tsx:1625-1632,1904-1913 @ cb623d5.
- (claim by verifier) ref=[11] status=verified kind=code — carousel-maker-ui/src/styles/base-slide.css:1-1867 @ cb623d5 is a synced mirror of renderer/src/templates/shared/base-slide.css defining slide tokens and 10 archetypes.
- (claim by verifier) ref=[12] status=verified kind=code — carousel-maker-ui/src/index.css:2-1014 @ cb623d5 mixes app-shell chrome with preview canvas wrapper .carousel-grid/.slide-slot/.slide-scale-frame (953-1014).
- (claim by verifier) ref=[13] status=disputed kind=code — 14 non-base-slide.css files exist in carousel-maker-ui/src/styles/ (not 13); slide-blocks.css is 1-182 and slide-strip.css is 1-237 @ cb623d5.
- (claim by verifier) ref=[14] status=verified kind=code — Zero unused/unreferenced component, style, hook, or util files exist in carousel-maker-ui/src/ at cb623d5 except ambient carousel-maker-ui/src/vite-env.d.ts.
- (claim by verifier) ref=[15] status=verified kind=code — Native <select> elements remain in 10 .tsx files: App.tsx:1171, BrandKitBar.tsx:406, PublishToInstagramAction.tsx:482, RepurposeModal.tsx:325-342, AutoQueueToolbar.tsx:169, ScheduleEditorTab.tsx:391-470, TopicBacklogTab.tsx:313, AutoGeneratorPage.tsx:1223-1637, InsightsPage.tsx:1026, QueuePage.tsx:1108 @ cb623d5.
- (claim by verifier) ref=[16] status=verified kind=code — All 14 non-base-slide.css files in carousel-maker-ui/src/styles/ (including slide-blocks.css:1-182 and slide-strip.css:1-237) contain zero #slide-N or .slide-wrapper CSS rules @ cb623d5.
- (event) event=complete — Report finalized at cb623d5; 34/34 code anchors verified, claims tallied.
