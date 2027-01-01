# Go-AI Instagram Carousel Builder (`carousel-maker-ui`)

React + Vite + TypeScript UI for previewing, editing, and exporting **5-slide** Instagram Carousels (`1080x1080`) for Go (Golang) and AI developer tools.

## Features

- **5-Slide System**:
  1. **Slide 1 — GitHub Repo Card**: Owner/repo header with 5 selectable themes (`classic`, `cyber-glass`, `terminal`, `brutalist`, `minimal-nav`), stars, watchers, forks, release badge, language bar, and contributor stack.
  2. **Slide 2 — The Problem & The Solution**: Pain vs. cure comparison card with key feature checkpoints.
  3. **Slide 3 — Simplicity (Before / After)**: Side-by-side Go code comparison with Prism syntax highlighting (`PrismLight` + Go).
  4. **Slide 4 — Integration Highlights**: 4-card technical deep dive.
  5. **Slide 5 — Get Started & CTAs**: Install command, minimal Go setup snippet, resources, and next-step CTAs.
- **Built-in Presets**: `cobra`, `Carbonyl`, and `chromem-go`.
- **Resilient JSON Editor**: Uses `jsonrepair` to automatically fix minor formatting issues and validates that the root value is a JSON object.
- **Gemini Prompt Generator**: Copy a schema-accurate 5-slide system prompt for any GitHub repo or topic.
- **View Modes**: Grid View and Instagram Swiper simulator.
- **Export**: Export individual slides as JPEG or export all 5 slides sequentially as PNG (`1080x1080`).

## Local Development

```bash
cd carousel-maker-ui
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start Vite dev server
- `npm run build` — Production build to `dist/`
- `npm run preview` — Preview production build
- `npm run lint` — Run `oxlint`

## Workspace UI

The routed workspace shell uses Mantine 9 for layout, navigation, dialogs, and
responsive controls. Mantine is initialized in `src/main.tsx` with the dark
workspace theme and TypeScript is checked by `npm run typecheck`.

- Shared shell tokens live in `src/index.css` and follow `DESIGN.md`.
- Desktop navigation uses a compact persistent sidebar; mobile navigation uses
  a Mantine drawer.
- Workspace breakpoints use Mantine's `sm` breakpoint (768px). Primary controls
  remain at least 44px tall, and routed content must not introduce horizontal
  page overflow.
- New workspace controls should prefer Mantine primitives and theme tokens.
  Exported carousel/template surfaces remain isolated under `src/components/Slides`
  and retain their existing rendering contracts.

## Design System Validation

```bash
npx @google/design.md lint DESIGN.md
```
