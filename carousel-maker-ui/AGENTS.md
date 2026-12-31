<!-- Verified 2026-12-27 against 335d5be. -->

# carousel-maker-ui

Frontend carousel editor and AI auto-generator. React 19, Vite 8, TypeScript 6, TanStack Query, `oxlint`.

## Where things are

- Editing UI components, styles, or tokens: follow `carousel-maker-ui/DESIGN.md`.
- Configuring client environment variables: see `carousel-maker-ui/.env.example` (`VITE_INSTA_API_URL`, default `http://localhost:8081`).

## Running and verifying

- Dev server: `npm run dev` (Vite).
- Lint: `npm run lint` (runs `oxlint --deny-warnings`, not `eslint`; CI runs `test`, `typecheck`, `lint`, and `build` on `main`/`master` pushes & PRs).
- Typecheck: `npm run typecheck` (`tsc --noEmit`).
- Test: `npm test` (`node --test tests/*.test.ts`).
- Build: `npm run build` (`vite build`).
- Docker Compose serves the built app via nginx on host port `3000` (`3000:80`).

## Conventions that differ from defaults

- Uses React `19` and `oxlint`, unlike `renderer` (React `18`).
