---
title: Auto-Generate Carousel JSON Page in carousel-maker-ui
source: user prompt (bmad-agent-dev)
references:
  - docs/specs/automation_spec.md
  - docs/carousel-maker-ui-setup.md
  - carousel-maker-ui/DESIGN.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/CarouselData.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GitHubMetadataService.java
---

## Intent & Invariants

Add a new decoupled **Auto-Generate** page to `carousel-maker-ui` that calls `insta-api`'s `GET /api/v1/carousels/json` endpoint from a user-supplied GitHub repository URL, populates the **Slide Data (JSON)** editor box with the generated payload, and live-renders the 5-slide preview using the existing slide components.

- **INV-1**: Existing components (`App.tsx`, `EditorPanel.tsx`, `Header.tsx`, `ErrorBoundary.tsx`, `Slides/*.tsx`), constants, types, `index.css`, and `insta-api` source files shall remain unmodified.
- **INV-2**: Navigation between the existing Classic Studio page and the new Auto-Generate page shall use hash routing (`#/` and `#/auto`) so default static Nginx serving in Docker never returns 404.
- **INV-3**: The Auto-Generate page shall isolate all persisted browser state under `carousel-maker-ui:auto:*` `localStorage` keys and shall never read or overwrite Classic Studio keys.
- **INV-4**: The API client module shall be decoupled from React UI state so it can be unit-tested independently.

### Out of scope
- Changing `insta-api` endpoints, authentication/JWT wiring, or `GitHubMetadataService`.
- Modifying `docker-compose.yml`, `Dockerfile`, or adding third-party routing libraries.
- Persisting generated jobs (`POST /api/v1/carousels`) or publishing to Instagram.

### Must not change
- All existing behavior and markup of Classic Studio (`App.tsx` and child components).

## Requirements

- **REQ-01**: WHEN the user navigates to `#/` (or the root URL without `#/auto`), THEN the app router shall render the unmodified Classic Studio (`App`) page.
- **REQ-02**: WHEN the user navigates to `#/auto` (or `/auto`), THEN the app router shall render the decoupled `AutoGeneratorPage` with a clear navigation link back to Classic Studio.
- **REQ-03**: WHEN the user submits a GitHub repository input in any accepted format (`https://github.com/owner/repo`, `http://github.com/owner/repo`, `github.com/owner/repo`, `www.github.com/owner/repo`, or `owner/repo`, with optional trailing slash, `.git`, subpath, query, or hash), THEN `normalizeGitHubTopic` shall extract and return canonical `owner/repo` as the `topic` query parameter.
- **REQ-04**: IF the user submits an empty string, a non-GitHub URL, a lookalike host (e.g. `https://evil.com/github.com/owner/repo`), a missing owner/repo segment, or invalid path segments (`.`, `..`, illegal characters), THEN the page shall reject the request before issuing any HTTP call and display a clear inline validation error.
- **REQ-05**: WHEN the user clicks **Generate JSON** (or presses Enter in the repo URL input) with a valid GitHub repository, THEN the page shall call `GET {VITE_INSTA_API_URL}/api/v1/carousels/json?topic={topic}&pillar={pillar}&tone={tone}` (default base URL `http://localhost:8081`).
- **REQ-06**: WHILE a generation request is in flight, THEN the page shall disable the Generate button, show a loading indicator, and provide a **Cancel** control that aborts the active request via `AbortController`.
- **REQ-07**: WHEN the API returns a valid carousel JSON object, THEN the page shall format it with 2-space indentation into the **Slide Data (JSON)** textarea, clear any prior JSON/API errors, update the 5-slide preview immediately, and display optional returned `caption` and `hashtags` metadata in a separate read-only card with copy support.
- **REQ-08**: IF the API returns a non-2xx status, a network error, a timeout, or malformed/non-carousel JSON, THEN the page shall display an actionable error banner without overwriting the user's previous valid Slide Data (JSON).
- **REQ-09**: WHEN the user edits the **Slide Data (JSON)** textarea manually, THEN the page shall strictly parse root-object JSON to live-update the 5-slide preview and offer **Auto-Repair JSON** (via `jsonrepair`) when invalid.
- **REQ-10**: The Auto-Generate page shall reuse `Slide1`–`Slide5` and `ErrorBoundary` to support Grid View, Instagram Swiper (keyboard + touch + dots), Fit-to-Screen/Actual-Size toggle, single-slide PNG export, and full 5-slide PNG export.

### Input / Edge-case matrix

| Input | Expected result |
| :--- | :--- |
| `https://github.com/spf13/cobra` | `topic = "spf13/cobra"` |
| `https://github.com/spf13/cobra.git` | `topic = "spf13/cobra"` |
| `https://github.com/spf13/cobra/tree/main?tab=readme` | `topic = "spf13/cobra"` |
| `github.com/spf13/cobra` | `topic = "spf13/cobra"` |
| `spf13/cobra` | `topic = "spf13/cobra"` |
| `""` / `"   "` | Rejected locally before fetch |
| `https://gitlab.com/spf13/cobra` | Rejected locally (non-GitHub host) |
| `https://github.com/spf13` | Rejected locally (missing repo) |
| `https://evil.com/github.com/spf13/cobra` | Rejected locally (invalid host) |
| `../etc` or `owner/..` | Rejected locally (invalid segment) |
| HTTP 500 with JSON `{ "message": "..." }` | Error surfaced; previous JSON preserved |
| Response is `[]` or `"text"` or `{}` without slides | Error surfaced; previous JSON preserved |
| User clicks Cancel mid-flight | Fetch aborted cleanly; no error banner shown |

## Verification

- **Automated unit tests** (`node --test carousel-maker-ui/tests/instaApi.test.ts`): verify `REQ-03`, `REQ-04`, `REQ-05`, `REQ-07`, `REQ-08` (all URL normalization/rejection edge cases, query param construction, response validation, HTTP error parsing, abort handling, timeout handling, trailing-slash base URL normalization).
- **Typecheck / Lint / Build**: `npx tsc --noEmit`, `npm run lint`, and `npm run build` in `carousel-maker-ui` all pass with zero errors.
- **Boundary invariant check**: `git diff --stat` confirms zero changes to `App.tsx`, `EditorPanel.tsx`, `Header.tsx`, `ErrorBoundary.tsx`, `Slides/*.tsx`, `constants/*`, `types/*`, `index.css`, or `insta-api/*`.
- **Live runtime verification**: serve built bundle (or Vite dev server) against a local mock HTTP server answering `GET /api/v1/carousels/json` (or probe the endpoints) and confirm HTTP status codes, CORS headers, and error/success flows.
