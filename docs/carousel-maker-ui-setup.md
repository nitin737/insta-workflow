# Carousel Maker UI Setup (`carousel-maker-ui`)

`carousel-maker-ui` is the interactive React + Vite + TypeScript frontend for previewing, editing, and exporting 5-slide (`1080x1080`) Instagram Carousels.

## High-Level Changes Made

- **Added project under `carousel-maker-ui/`**:
  - Updated `package.json` name to `carousel-maker-ui`.
  - Fixed `index.html` module entry from `/src/main.jsx` to `/src/main.tsx` and aligned meta description to the 5-slide system.
- **Asset & CSS fixes**:
  - Switched slide background defaults (`Slide1`–`Slide5`) and presets (`cobra`, `Carbonyl`, `chromem-go`) to root-relative paths (`/slide1-bg.jpg`, `/background.png`) served from `public/`.
  - Added path normalization in `SlideWrapper.tsx` so pasted JSON using relative filenames still resolves cleanly.
  - Updated `src/index.css` background URLs to `/slide1-bg.jpg` and `/background.png` to eliminate Vite unresolved asset warnings.
- **Bug fixes & bundle optimization**:
  - Fixed empty `highlightedText` regex splitting edge case in `Slide1.tsx`.
  - Validated parsed JSON root value is a plain object in `App.tsx` so invalid primitives/null do not hide the editor.
  - Switched `exportAllSlides` to sequential async execution with a short delay to reduce browser download throttling, and restored `.focused` state cleanly in `finally`.
  - Updated copy feedback timeout from `500ms` to `2000ms` and aligned UI labels (`EditorPanel.tsx`, single-slide dropdown in `App.tsx`).
  - Replaced full `Prism` import in `Slide3.tsx` and `Slide5.tsx` with `PrismLight` + Go language registration to reduce JS bundle size.
  - Rendered `ctas` on `Slide5.tsx` and removed unused variables in `Slide1.tsx` (`oxlint` now reports 0 warnings, 0 errors).
- **Cleanup**:
  - Removed unused legacy 7-slide files (`Slide6.tsx`, `Slide7.tsx`, `carousel-builder.html`, `src/utils/highlighter.js`, `src/constants/index.js`, empty `src/App.css`, and duplicate images in `src/assets/`).
  - Updated `carousel-maker-ui/README.md` to match the 5-slide React/Vite app.
- **Containerization & Spec**:
  - Added multi-stage `carousel-maker-ui/Dockerfile` (Node 22 development server, Node 22 build, and Nginx production serve).
  - Added `carousel-maker-ui` service to `docker-compose.yml` mapped to `${CAROUSEL_UI_PORT:-3000}:5173` with a bind mount and Docker-managed `node_modules`.
  - Vite watches host source changes and serves HMR from the container.
  - Updated `docs/specs/automation_spec.md` to reference `carousel-maker-ui`.

## Running Locally

```bash
cd carousel-maker-ui
npm install
npm run dev
```

Or via Docker Compose from the repository root:

```bash
docker compose up --build carousel-maker-ui
```

Then open `http://localhost:3000`.

The Compose service runs Vite development mode. Changes under
`carousel-maker-ui/src/` and `carousel-maker-ui/public/` are detected by the
running container and delivered to the browser through Vite HMR.

Keep this in a second terminal while developing to rebuild the container when
dependency manifests or the Dockerfile change:

```bash
docker compose watch carousel-maker-ui
```

The production image remains available as a separate Docker target:

```bash
docker build --target build -t carousel-maker-ui-build ./carousel-maker-ui
docker build --target final -t carousel-maker-ui ./carousel-maker-ui
```
