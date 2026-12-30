---
status: in-progress
epic: epic-studio-parity-and-ai
integration_branch: feat/epic-studio-parity-and-ai
baseline_revision: 71659f9634deaa9abdaaafd1a98337591ddcc514
interactive: true
review: medium
per_item_review: none
---

# Epic Result — Studio Parity, SlideBlock v2, Per-Slide AI & Pre-Publish Linter

Active wave: **Story 1** + **Story 2** running in parallel in isolated workspaces (`Workspace: "branch"`).

## Items

| Story | Title | Status | Commit | Result File | Notes |
| --- | --- | --- | --- | --- | --- |
| S1 | Pre-publish linter and lifted parity overflow warnings | in-progress | — | `tickets/story-pre-publish-linter-and-parity-overflow-result.md` | Parallel worker dispatched |
| S2 | Brand Kit SSR parity and sandboxed SSR HTML preview | in-progress | — | `tickets/story-brand-kit-ssr-parity-and-preview-result.md` | Parallel worker dispatched |
| S3 | Non-repo SlideBlock v2 archetypes (STEP_CODE, VS_TABLE, HOOK_STAT) | blocked (after S2) | — | — | Not requested in this run |
| S4 | Per-slide AI revisions and 3 caption/hook variants | blocked (after S3) | — | — | Not requested in this run |

## Rulings & Decisions

- Integration branch created from `main` (`71659f9634deaa9abdaaafd1a98337591ddcc514`) -> `feat/epic-studio-parity-and-ai`.
- Integration review depth: `medium` (default); child worker review: `none` (parent owns verification and review gate).
- Overlapping file seam pinned across parallel workers:
  - `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`: S1 owns overflow measurement + `onOverflowChange` callback + parity selectors; S2 owns header `.slide-header-left` + `36×36px` `logoDataUrl` rendering (leaving overflow logic untouched).
  - `carousel-maker-ui/src/App.tsx`: S1 owns lifting `overflowBySlide` state and wiring it to `SlideStripBar`, `TabbedSlideEditor`, and `PublishToInstagramAction`; S2 owns the sandboxed SSR HTML preview toggle + `<iframe sandbox="" srcDoc={html}>`.

## Escalations & Friction Notes

- `git checkout -b` needed `BypassSandbox: true` due to read-only `.git/refs/heads/*.lock` inside standard sandbox.
- `uv run --no-cache` for BMad `render_skill.py` needed `BypassSandbox: true` to fetch `jinja2`.
- Bundled `.woff2` fonts for S2 (`Space Grotesk`, `JetBrains Mono`, `Lora` or `Source Serif 4`) are not currently present in the repo; S2 worker must check availability / fetch or report clearly if blocked by sandbox network isolation.
