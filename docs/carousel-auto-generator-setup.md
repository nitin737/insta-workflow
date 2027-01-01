# Carousel Auto-Generator Setup (`carousel-maker-ui` → `insta-api`)

> **Update (2027-01-01):** `AutoGeneratorPage.tsx` (`#/auto`) now supports Brand Kits, Drafts, variable `DeckFormat` decks (`REPO_CARD_LEGACY`, `TUTORIAL`, `COMPARISON`, `DIAGRAM_EXPLAINER`, `LISTICLE`), static/Reel formats, and a top mode switch (`Manual Generator` | `Daily Auto-Queue` via `#/auto?tab=auto-queue`). The **Manual Generator** remains the untouched default. See [docs/auto-queue-setup.md](./auto-queue-setup.md) for the multi-account night-before `09:00` / `18:00` IST automation setup.

This document describes the decoupled **Auto-Generate** page originally added to `carousel-maker-ui` to automate 5-slide JSON generation by integrating `insta-api`'s `GET /api/v1/carousels/json` endpoint.

## High-Level Changes Made

- **No existing components modified**:
  - `App.tsx`, `EditorPanel.tsx`, `Header.tsx`, `ErrorBoundary.tsx`, `Slides/Slide1.tsx`–`Slide5.tsx`, `CodeBlock.tsx`, `constants/*`, `types/*`, `index.css`, and `insta-api/*` were left untouched.
  - Only `carousel-maker-ui/src/main.tsx` was updated (to mount `QueryClientProvider`, `AppRouter`, and import `src/styles/auto-generator.css`).
- **Decoupled API service (`carousel-maker-ui/src/services/instaApi.ts`)**:
  - Normalizes and strictly validates GitHub repository inputs (`https://github.com/owner/repo`, `http://github.com/owner/repo`, `github.com/owner/repo`, `www.github.com/owner/repo`, or `owner/repo`) into canonical `owner/repo` to match `insta-api`'s `GitHubMetadataService`.
  - Rejects empty strings, non-GitHub hosts, lookalike hosts, missing owner/repo segments, and invalid path characters before making any HTTP call.
  - Calls `GET {VITE_INSTA_API_URL}/api/v1/carousels/json?topic={topic}&pillar={pillar}&tone={tone}` (defaults to `http://localhost:8081`).
  - Validates the response is a plain JSON object containing at least one supported slide object (`slide1`–`slide5`), rejecting `slides`-only payloads until the UI supports `SlideBlock` rendering.
  - Supports cancellation via `AbortController`, request timeouts (`90s` default), and actionable error parsing for HTTP, network, timeout, and invalid-payload failures.
- **Standalone Auto-Generate page (`carousel-maker-ui/src/pages/AutoGeneratorPage.tsx`)**:
  - Provides **GitHub Repository URL**, **Pillar**, **Tone**, **Generate JSON**, and **Cancel** controls.
  - Automatically populates the **Slide Data (JSON)** textarea with the formatted API response and renders all 5 slides using the reused `Slide1`–`Slide5` and `ErrorBoundary` components.
  - Preserves previous valid JSON if an API request fails or is cancelled.
  - Shows optional returned `caption` and `hashtags` metadata in a separate card with one-click copy (safely guarding against non-string values).
  - Supports live JSON editing with **Auto-Repair JSON** (`jsonrepair`), Grid View / Instagram Swiper, Fit-to-Screen / Actual-Size toggle, single-slide PNG export, and full 5-slide PNG export.
  - Isolates all browser draft persistence under `carousel-maker-ui:auto:*` `localStorage` keys and flushes drafts on unmount so rapid route switches preserve edits without affecting Classic Studio.
- **Export helper (`carousel-maker-ui/src/utils/exportCarousel.ts`)**:
  - Standalone `html2canvas` helper used exclusively by `AutoGeneratorPage`.
- **Hash-based page routing (`carousel-maker-ui/src/AppRouter.tsx`) & scoped styles (`carousel-maker-ui/src/styles/auto-generator.css`)**:
  - Uses `react-router-dom` (`HashRouter`, `Routes`, `Route`, `NavLink`, `Navigate`) to mount untouched **Classic Studio** (`App`) on `#/` and **Auto-Generate (API)** (`AutoGeneratorPage`) on `#/auto` (normalizing direct `/auto` dev pathnames to `/#/auto`).
  - Uses `HashRouter` so static Nginx serving in Docker works without custom SPA fallback rules.
- **React ecosystem libraries**:
  - Uses `@tanstack/react-query` (`QueryClientProvider` in `main.tsx` and `useMutation` in `AutoGeneratorPage.tsx`) for API request state, error handling, and reset lifecycle.
  - Uses `lucide-react` icons across `AutoGeneratorPage.tsx`.
- **Environment config & tests**:
  - Added `carousel-maker-ui/.env.example` documenting `VITE_INSTA_API_URL=http://localhost:8081`.
  - Added `carousel-maker-ui/tests/instaApi.test.ts` (14 unit tests via Node's native test runner covering URL normalization, query construction, payload validation, HTTP/network/timeout/abort handling).

## Configuration

Create `carousel-maker-ui/.env.local` if your `insta-api` backend runs on a non-default origin:

```env
VITE_INSTA_API_URL=http://localhost:8081
```

## Running & Testing Locally

1. Start `insta-api` (default port `8081`, CORS already enabled via `@CrossOrigin(origins = "*")` on `GenerationController`).
2. Start `carousel-maker-ui`:
   ```bash
   cd carousel-maker-ui
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173/#/auto`, enter a GitHub repo URL (e.g., `https://github.com/spf13/cobra`), and click **Generate JSON**.

Run checks:

```bash
cd carousel-maker-ui
node --test tests/instaApi.test.ts
npx tsc --noEmit
npm run lint
npm run build
```
