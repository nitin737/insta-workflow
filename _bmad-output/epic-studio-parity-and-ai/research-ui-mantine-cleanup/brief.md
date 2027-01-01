# Research Brief: carousel-maker-ui Mantine Migration & Cleanup

- **Commit**: `cb623d548f2136740edae83a2ea7d2d0ae921daf` (`cb623d5`)
- **Branch**: `feat/carousel-maker-ui-modern-redesign`
- **Target Scope**: `carousel-maker-ui/src/**`, `carousel-maker-ui/package.json`, `carousel-maker-ui/DESIGN.md`
- **Excludes**: `_bmad-output`, `_bmad`, `docs/specs`, `docs/plan`
- **Validation**: `normal`
- **Budgets**: `file_budget: 15`, `history_budget: 10`, preset `standard` (3 workers)

## Approved Questions

1. Which `@mantine/core` (`^9.9.3`) and `@mantine/hooks` (`^9.9.3`) components and hooks are already adopted in `carousel-maker-ui/src/`, and how is the Mantine theme configured?
2. Which hand-rolled components in `carousel-maker-ui/src/components/` and `carousel-maker-ui/src/pages/` (modals, drawers, tabs, form controls, buttons, badges, alerts, tooltips, popovers, etc.) have direct `@mantine/core` / `@mantine/hooks` equivalents?
3. Which CSS files or rules in `carousel-maker-ui/src/styles/` and `carousel-maker-ui/src/index.css` duplicate Mantine styling/tokens versus domain-specific slide/canvas rendering styles?
4. What unused, dead, or duplicate components, styles, or utilities exist in `carousel-maker-ui/src/`?
