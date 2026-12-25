<!-- Verified 2026-12-25 against c9977aa. -->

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
