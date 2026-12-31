<!-- Verified 2026-12-27 against 1882a14. -->

# renderer

React-to-HTML carousel slide renderer service. React 18, Tailwind CSS 3, TypeScript 5, `tsx`.

## Where things are

- SSR and pipeline docs: `docs/renderer-ssr-and-pipeline-setup.md`.

## Running and verifying

- Build CSS: `npm run build:css` (writes `./dist/styles.css`).
- Generate slides: `npm run generate` (runs `build:css` then `tsx src/index.ts`).
- Serve: `npm run serve` (port `3001` via `RENDERER_PORT` in `docker-compose.yml`).
- Test: `npm test` (`tsx --test src/server.test.ts`).

## Conventions that differ from defaults

- Uses React `18.2.0`, unlike `carousel-maker-ui` (React `19.2.7`).
- Single-frame `'single'` (`1:1`, `4:5`) and `'story'` (`9:16`, `260px` safe zone) renders require slide templates to forward `slideNumber`, `totalSlides`, and `footerAction` (`server.test.ts` covers `PAIN_CURE`/`DEEP_DIVE_GRID`).
- Shared slide styles live in `src/templates/shared/base-slide.css` (mirrored byte-identically to `carousel-maker-ui/src/styles/base-slide.css`, verified by `carousel-maker-ui/tests/baseSlideCssParity.test.ts`). Override `background-size`/`background-repeat` when embedding slides in custom `9:16` stages (see `ReelRenderingService`).
