---
title: "Studio Parity, SlideBlock Archetypes, Per-Slide AI & Pre-Publish Contracts"
template: arch-epic
label: "Epic Technical Design"
version: 1.1.0
category: delivery
status: draft
created: "2026-12-30"
updated: "2026-12-30"
sources:
  - docs/specs/automation_spec.md
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/DynamicDeckPayload.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/DeckFormat.java
  - insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java
  - insta-api/src/main/java/com/instaworkflow/api/service/ReelStoryboardService.java
  - renderer/src/themes.ts
  - renderer/src/server.ts
  - renderer/src/renderer/renderTemplate.tsx
  - renderer/src/templates/slide1/components/SlideWrapper.tsx
  - renderer/src/templates/slide1/styles.css
  - carousel-maker-ui/src/types/carousel.ts
  - carousel-maker-ui/src/utils/brandKitStore.ts
  - carousel-maker-ui/src/utils/slideHelpers.ts
  - carousel-maker-ui/src/components/Slides/SlideWrapper.tsx
  - carousel-maker-ui/src/components/Slides/SlideBlockRenderer.tsx
  - carousel-maker-ui/src/styles/brand-kits.css
companions:
  - contract.yaml
---

# Studio Parity, SlideBlock Archetypes, Per-Slide AI & Pre-Publish Contracts

## Table of Contents

- [Context and inherited spine](#context-and-inherited-spine) — locked decisions, scope, standalone paradigm
- [Codebase grounding](#codebase-grounding) — verified live files, gaps, and existing constraints
- [Story seam contracts](#story-seam-contracts) — REST APIs, `BrandKitThemeTokens`, `SlideBlock` v2, overflow & linter contracts
- [Data schema and migrations](#data-schema-and-migrations) — confirmation of zero Flyway changes
- [Component and state flows](#component-and-state-flows) — SSR parity render flow and preview proxy sequence
- [AI and probabilistic boundaries](#ai-and-probabilistic-boundaries) — per-slide revision & caption variant guardrails
- [Invariants and decisions](#invariants-and-decisions) — `AD-1` through `AD-8`
- [Stack](#stack) — verified pinned versions across the three services
- [Spine impact and deferred](#spine-impact-and-deferred) — deferred implementation work and doc sync
- [Open questions](#open-questions) — items blocking specific stories

## Context and inherited spine

This is a standalone technical design (no parent `arch-spine` exists for this epic). It defines the shared cross-service contracts across `carousel-maker-ui`, `insta-api`, and `renderer` for five capabilities:

1. **Brand Kit → Server SSR Rendering Parity** (`accent`, `secondaryAccent`, `bgHex`, `surfaceHex`, `bgStyle`, `fontPair`, `logoDataUrl`, `initials`, `handle`, `ctaFooter`).
2. **New `SlideBlock` Archetypes** (`STEP_CODE`, `VS_TABLE`, `HOOK_STAT`) for `TUTORIAL`, `COMPARISON`, and `LISTICLE` decks.
3. **Per-Slide AI Actions & Caption/Hook Variants** (synchronous slide revision + 3 caption/hook variants).
4. **Live Overflow Warning Parity + SSR HTML Preview Proxy** (lifted Studio overflow state + sandboxed iframe preview).
5. **Pre-Publish Linter** (client-side non-blocking checks prior to publish/queue).

**Compact standalone paradigm & operational boundary:**
- **Single-tenant current runtime:** `insta-api` runs under `DEFAULT_TENANT_ID = 1L` with `@CrossOrigin(origins = "*")` and no Spring Security resource server (per [automation_spec.md](../../../docs/specs/automation_spec.md#authentication--authorization-auth-service)).
- **Network isolation:** `RenderingService.installNetworkGuard` blocks external network URLs inside Playwright (`data:`, `about:`, `blob:` only). All SSR fonts and logo assets must travel inline as `data:` URIs.
- **Offline-first Studio:** `carousel-maker-ui` stores Brand Kits in IndexedDB and syncs best-effort to `insta-api` (`PUT /api/v1/brand-kits/{id}`).
- **Telemetry hook:** Log structured events via SLF4J with `SecretRedactor.redact(...)` on all error messages; do not log full `logoDataUrl` base64 payloads.

**User-locked decisions (pre-settled):**

| Decision | Locked Choice |
| :--- | :--- |
| `logoDataUrl` placement | Render inside slide headers in both Studio and SSR `SlideWrapper` |
| `fontPair` in SSR | Bundle `.woff2` files in `renderer` (including an open-license serif `.woff2` such as `Lora` or `Source Serif 4` for `editorial-mono`) and embed as `@font-face` `data:` URIs |
| `ctaFooter` on `SINGLE_IMAGE` | Override renderer's hardcoded `"Save Post 🔖"` with Brand Kit `ctaFooter`; keep `STORY` empty (`OQ-3`) |
| SSR Preview fidelity | Sandboxed HTML `<iframe>` served via `insta-api` proxy (no Playwright PNG capture by default) |
| Hashtag linter threshold | Emit warning strictly when hashtag count `> 30` (Instagram API cap) |
| Per-Slide AI type lock | Lock `REGENERATE` to the submitted `SlideBlock.type` |
| AI endpoint exposure | Keep `slide-revisions` and `caption-variants` localhost/private-only until `auth-service` JWT resource-server wiring lands |

## Codebase grounding

Verified against live repository files on 2026-12-30:

| Service | Live File | Verified Current State / Contract Gap |
| :--- | :--- | :--- |
| `insta-api` | [BrandKitEntity.java](../../../insta-api/src/main/java/com/instaworkflow/api/entity/BrandKitEntity.java) | Persists all Brand Kit fields (`accent`, `secondaryAccent`, `bgHex`, `surfaceHex`, `bgStyle`, `fontPair`, `logoDataUrl`, `ctaFooter`, `handle`, `initials`). `initials` column is `length = 8`. |
| `insta-api` | [BrandKitController.java](../../../insta-api/src/main/java/com/instaworkflow/api/controller/BrandKitController.java) | Validates `#RRGGBB`, `bgStyle` (`solid`/`grid`/`radial`), `fontPair` (`space-jetbrains`/`system-mono`/`editorial-mono`), `logoDataUrl` (`png`/`jpeg`/`jpg`/`webp`, UTF-8 bytes `<= 512 KB`), and truncates `initials` to `4` chars. |
| `insta-api` | [RenderingService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/RenderingService.java) | Does not inject `BrandKitRepository`. `tryRenderViaSidecar` sends only `topic`, `pillar`, `tone`, `templateName`, `format`, `aspectRatio`, and `slides`/`slide1..5`. `applyOverflowQa` checks `#slide-N`, `.code-block`, `pre`, `.slide2-content-split`, `.s3-content` with tolerance `4px` and auto-scales `--code-font-size` (`0.82rem`, `0.72rem`) and `--body-font-scale` (`0.94`, `0.86`). `installNetworkGuard` blocks non-`data:`/`about:`/`blob:` external URLs. |
| `insta-api` | [GenerationService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/GenerationService.java) | Calls `RenderingService` without `job.getBrandKitId()` or `tenantId` in both `executeJobPipeline` (`L1152–1158`) and `repurposeJob` (`L387–394`). Lines `195` and `519` still allocate unclosed `Executors.newVirtualThreadPerTaskExecutor()` instances (deferred item `F31`). Line `1135` calls `sanitizeAndValidate` only for legacy format; line `1339` runs it inside `generateCarouselJSON` for all formats. |
| `insta-api` | [SlideBlock.java](../../../insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java) | Sealed interface with 6 permits: `REPO_HERO`, `PAIN_CURE`, `CODE_DIFF`, `DEEP_DIVE_GRID`, `DIAGRAM`, `QUICKSTART_CTA`. |
| `insta-api` | [CodeValidationService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java) | Uses `if`/`else if` on `CodeDiffSlide` and `QuickstartCtaSlide` only (no compile error on new permits). Must extract a single-block sanitize helper and add a `StepCodeSlide` branch. |
| `insta-api` | [ReelStoryboardService.java](../../../insta-api/src/main/java/com/instaworkflow/api/service/ReelStoryboardService.java) | `sanitizeSlideBlock`, `extractHeadline`, `extractCode`, and `extractLanguage` use `if` chains; must handle `StepCodeSlide`, `VsTableSlide`, and `HookStatSlide`. |
| `renderer` | [themes.ts](../../../renderer/src/themes.ts) | `ThemeTokens` has `name`, `primary`, `secondary`, `accent`, `neon`, `bright`, `muted`, `language` only. Sanitizes colors via `SAFE_CSS_COLOR_RE`. |
| `renderer` | [renderTemplate.tsx](../../../renderer/src/renderer/renderTemplate.tsx) | `CarouselRenderRequest` accepts `handle` and `theme?: Partial<ThemeTokens>`, never `bgStyle`, `fontPair`, `logoDataUrl`, `initials`, or `ctaFooter`. Line `267` hardcodes `'Save Post 🔖'` for `single` and `''` for `story`. `buildHtmlDocument` emits zero `@font-face` declarations. `TYPE_TO_TEMPLATE` maps the 6 `SlideBlock` types plus `MODERN`. |
| `renderer` | [SlideWrapper.tsx](../../../renderer/src/templates/slide1/components/SlideWrapper.tsx) | Renders `slide-badge` and `footer-page` inside `.slide-header`; does not accept or render `logoDataUrl`. |
| `renderer` | [styles.css](../../../renderer/src/templates/slide1/styles.css) | `.slide-inner` applies a hardcoded `40px 40px` radial-dot pattern and lacks `.slide-inner--bg-solid`, `.slide-inner--bg-grid`, and `.slide-inner--bg-radial`. |
| `renderer` | [server.ts](../../../renderer/src/server.ts) | Exposes `GET /health` and `POST /render`. Emits no CORS headers and no `OPTIONS` handler. |
| `carousel-maker-ui` | [brandKitStore.ts](../../../carousel-maker-ui/src/utils/brandKitStore.ts) | `BrandKitTokens` omits `logoDataUrl` and `initials`. `SAFE_LOGO_DATA_URL_RE` allows `gif` (drifts from backend) and checks `trimmed.length > 512 KB` (drifts from backend UTF-8 byte check). `buildNewBrandKitRecord` caps `initials` at `3` chars (drifts from backend `4` and DB `8`). `buildBrandKitSlideCssVars` maps `--color-*`, `--font-*`, `--brand-radial-primary`, and `--brand-radial-secondary`. |
| `carousel-maker-ui` | [brand-kits.css](../../../carousel-maker-ui/src/styles/brand-kits.css) | Defines `.slide-inner--bg-solid`, `.slide-inner--bg-grid`, and `.slide-inner--bg-radial` (`L301–316`). |
| `carousel-maker-ui` | [SlideWrapper.tsx](../../../carousel-maker-ui/src/components/Slides/SlideWrapper.tsx) | Already measures overflow locally via `hasElementOverflow` (`tolerance = 2`) on `.slide-content, .github-hero-center`, renders `Overflow — trim text`, and does not lift overflow state upward. Does not render `logoDataUrl` in `.slide-header`. |
| `carousel-maker-ui` | [carousel.ts](../../../carousel-maker-ui/src/types/carousel.ts) & [SlideBlockRenderer.tsx](../../../carousel-maker-ui/src/components/Slides/SlideBlockRenderer.tsx) | Discriminated union and exhaustive `switch` covering the 6 current `SlideBlock` types. |
| `carousel-maker-ui` | [slideHelpers.ts](../../../carousel-maker-ui/src/utils/slideHelpers.ts) | `hasElementOverflow(metrics, tolerance = 2)` checks both `scrollHeight > clientHeight + tolerance` and `scrollWidth > clientWidth + tolerance`. |

> **Spec drift note:** [automation_spec.md](../../../docs/specs/automation_spec.md) documents `BrandKitController`, `RenderingService`, `SlideBlock`, and `renderer`, and must be updated in the same PRs that implement these endpoints and block types.

## Story seam contracts

The canonical machine-readable OpenAPI 3.1.0 schema lives in [`contract.yaml`](./contract.yaml) beside this document.

### 1. Theme-token & Brand Kit Parity Contract

#### Shared canonical validation rules (Studio ↔ `insta-api` ↔ `renderer`)

| Field | Type | Validation / Allowed Values | Default |
| :--- | :--- | :--- | :--- |
| `bgHex` (renderer `primary`) | `string` | `^#[0-9A-Fa-f]{6}$` (uppercase normalized) | `#0B0F19` |
| `surfaceHex` (renderer `secondary`) | `string` | `^#[0-9A-Fa-f]{6}$` (uppercase normalized) | `#1E293B` |
| `accent` | `string` | `^#[0-9A-Fa-f]{6}$` (uppercase normalized) | `#00ADD8` |
| `secondaryAccent` (renderer `neon`) | `string` | `^#[0-9A-Fa-f]{6}$` (uppercase normalized) | `#8B5CF6` |
| `bgStyle` | enum | `'solid' \| 'grid' \| 'radial'` | `'radial'` |
| `fontPair` | enum | `'space-jetbrains' \| 'system-mono' \| 'editorial-mono'` | `'space-jetbrains'` |
| `handle` | `string` | Trimmed non-empty, `<= 128` chars | `'@golang_verse'` |
| `initials` | `string` | Uppercase alphanumeric, max `4` chars (reconciles UI `3` vs backend `4`; DB remains `VARCHAR(8)`) | derived from `name` |
| `logoDataUrl` | `string \| null` | `^data:image/(?:png\|jpeg\|jpg\|webp);base64,[A-Za-z0-9+/=]+$` (case-insensitive), UTF-8 byte length `<= 512 * 1024` (drops `gif` from UI to match backend) | `null` |
| `ctaFooter` | `string` | Trimmed, `<= 80` chars `[ASSUMPTION: 80-char header/footer cap prevents wrapping]` | `''` (renderer falls back to `'Swipe →'` on non-final carousel slides) |

#### Studio `BrandKitTokens` extension (`carousel-maker-ui/src/utils/brandKitStore.ts`)

Add two optional fields to keep Studio and SSR token objects isomorphic:

```ts
export interface BrandKitTokens {
  bgHex: string;
  surfaceHex: string;
  accent: string;
  secondaryAccent: string;
  bgStyle: BrandBgStyle;
  fontPair: BrandFontPair;
  handle: string;
  ctaFooter: string;
  initials?: string;      // NEW: fallback monogram when logoDataUrl is absent
  logoDataUrl?: string;   // NEW: raster base64 data URL (png/jpeg/jpg/webp <= 512 KB)
}
```

#### Renderer `ThemeTokens` & `CarouselRenderRequest` extension (`renderer/src/themes.ts`, `renderer/src/renderer/renderTemplate.tsx`)

```ts
export type BgStyle = 'solid' | 'grid' | 'radial';
export type FontPair = 'space-jetbrains' | 'system-mono' | 'editorial-mono';

export interface ThemeTokens {
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  neon: string;
  bright: string;
  muted: string;
  language: string;
  bgStyle: BgStyle;        // NEW, default 'radial' (or 'grid' when no brand kit is supplied)
  fontPair: FontPair;      // NEW, default 'space-jetbrains'
}

export interface BrandPayload {
  name?: string;
  handle?: string;
  initials?: string;
  logoDataUrl?: string;    // validated strictly against raster data URL regex + <= 512 KB UTF-8 bytes
  bgStyle?: BgStyle;
  fontPair?: FontPair;
  ctaFooter?: string;
  isCustom?: boolean;      // true when non-default Brand Kit overrides background asset
}
```

Add `brand?: BrandPayload` to `CarouselRenderRequest` (keep top-level `handle` and `theme` working for backward compatibility). Field precedence in `renderer`:
1. `theme` color overrides (`primary`, `secondary`, `accent`, `neon`) override pillar/tone defaults.
2. `brand.handle` overrides top-level `handle`, which overrides `@${slide1.owner}` and `'@golang_verse'`.
3. `brand.bgStyle` and `brand.fontPair` override `theme.bgStyle` and `theme.fontPair`.
4. **Footer CTA rule (locked):**
   - `format === 'story'`: `footerAction` is ALWAYS `""` (`OQ-3`).
   - `format === 'single'`: use `brand.ctaFooter` if non-blank; otherwise use `'Save Post 🔖'`.
   - `format === 'carousel' | 'pdf' | 'reel'`: use per-slide `footerAction` if present; else if `brand.ctaFooter` is non-blank and (`brand.ctaFooter !== 'Swipe →'` OR `slideNumber < totalSlides`), use `brand.ctaFooter`; else fallback to `'Swipe →'` on non-final slides / `''` on final slide.
5. **Background rule:** When `brand?.isCustom === true`, omit the default raster `backgroundImage` on `.slide-inner`, set `background-color: var(--color-primary)`, and apply `.slide-inner--bg-${bgStyle}` with CSS rules matching [brand-kits.css](../../../carousel-maker-ui/src/styles/brand-kits.css):
   - `.slide-inner--bg-solid`: `background-image: none !important;`
   - `.slide-inner--bg-grid`: `48px 48px` subtle grid lines (`rgba(255, 255, 255, 0.045)`)
   - `.slide-inner--bg-radial`: dual radial gradients driven by `--brand-radial-primary` (`accent` at alpha `0.24`) and `--brand-radial-secondary` (`secondaryAccent` at alpha `0.22`).

#### Slide header `logoDataUrl` contract (locked)

Both [carousel-maker-ui/src/components/Slides/SlideWrapper.tsx](../../../carousel-maker-ui/src/components/Slides/SlideWrapper.tsx) and [renderer/src/templates/slide1/components/SlideWrapper.tsx](../../../renderer/src/templates/slide1/components/SlideWrapper.tsx) render the brand logo inside `.slide-header`:
- Markup structure: `.slide-header-left` wraps an optional `<img className="slide-header-logo" src={safeLogoDataUrl} alt="" />` beside `.slide-badge`. Page counter `.footer-page` stays right-aligned.
- Fixed bounds: `.slide-header-logo` is `36px × 36px`, `border-radius: 8px`, `object-fit: cover`, `flex-shrink: 0` `[ASSUMPTION: 36px fits inside the existing .slide-badge line height of ~38–42px so header height does not grow and push body content into overflow]`.
- Sanitization: renderer ignores any `logoDataUrl` that fails `SAFE_LOGO_DATA_URL_RE` (`png|jpeg|jpg|webp`, base64, `<= 512 KB` UTF-8 bytes) or contains quote/angle-bracket characters. Studio uses the same regex.
- When `logoDataUrl` is absent/invalid, omit the `<img>` (keep `.slide-header` unchanged so existing decks stay visually stable).

#### Bundled SSR font contract (locked)

- Store `.woff2` subsets inside `renderer/src/assets/fonts/` for `Space Grotesk` (weights `500`, `700`), `JetBrains Mono` (weights `400`, `600`, `700`), and one open-license serif (`Lora` or `Source Serif 4`, weights `600`, `700`).
- Embed `@font-face` rules with `data:font/woff2;base64,...` inside `buildHtmlDocument` **only** for the font families referenced by the resolved `fontPair`:
  - `space-jetbrains`: embeds `Space Grotesk` + `JetBrains Mono`.
  - `editorial-mono`: embeds the bundled open-license serif (`Lora` or `Source Serif 4`, with `Georgia, 'Times New Roman', serif` fallback) + `JetBrains Mono`.
  - `system-mono`: embeds zero `.woff2` bytes (uses system sans + monospace).
- Emit CSS variables matching [brandKitStore.ts](../../../carousel-maker-ui/src/utils/brandKitStore.ts): `--font-headings`, `--font-body`, `--font-mono`, `--brand-radial-primary`, `--brand-radial-secondary`.
- Cache base64 font CSS strings in memory in `renderTemplate.tsx` (same pattern as `assetCache` / `cssCache`).

#### `RenderingService` lookup rule

Add `BrandKitRepository` as an optional/nullable constructor dependency (or overloaded constructor matching existing test constructors). Add `brandKitId` + `tenantId` overloads to `renderCarouselWithArtifacts` and `renderSingleFrameWithArtifacts`:
- When `brandKitId != null` and `tenantId != null`, look up `brandKitRepository.findByIdAndTenantId(brandKitId, tenantId)`.
- Map entity fields to `theme` (`primary=bgHex`, `secondary=surfaceHex`, `accent=accent`, `neon=secondaryAccent`, `bgStyle`, `fontPair`) and `brand` (`name`, `handle`, `initials`, `logoDataUrl`, `bgStyle`, `fontPair`, `ctaFooter`, `isCustom = !DEFAULT_BRAND_KIT_ID.equals(entity.getId())`).
- When `brandKitId` is null or not found (deleted kit), omit `brand` overrides and log a single `WARN` naming `brandKitId` (do not fail the render).

### 2. New `SlideBlock` Archetypes Contract

Extend `SlideBlock.java` sealed interface, `carousel-maker-ui/src/types/carousel.ts`, and `renderer/src/renderer/renderTemplate.tsx` (`TYPE_TO_TEMPLATE`). Keep all 6 existing types unchanged.

| Discriminator (`type`) | Renderer Template Key | Java Record (`SlideBlock.*`) | Fields & Constraints | Target Deck Formats |
| :--- | :--- | :--- | :--- | :--- |
| `STEP_CODE` | `step-code` | `SlideBlock.StepCodeSlide` | `stepNumber: int` (`1..10`), `headline: String`, `instruction: String` (`<= 220` chars target), `code: String` (single snippet, `<= 14` lines, fence-stripped + `gofmt` if Go), `language: String`, `note: String` (optional tip), `backgroundImage: String` | `TUTORIAL`, `LISTICLE` |
| `VS_TABLE` | `vs-table` | `SlideBlock.VsTableSlide` | `headline: String`, `optionALabel: String`, `optionBLabel: String`, `rows: List<ComparisonRow>` (`1..6` rows; each `{ criterion, optionA, optionB, winner }` where `winner` is `"A" \| "B" \| "TIE" \| null`), `verdict: String` (optional), `backgroundImage: String` | `COMPARISON` |
| `HOOK_STAT` | `hook-stat` | `SlideBlock.HookStatSlide` | `variant: String` (`"stat" \| "quote"`, default `"stat"`), `kicker: String` (optional), `value: String` (big metric e.g. `"10×"` or short quote `<= 140` chars), `headline: String`, `attribution: String` (optional source/author), `backgroundImage: String` | `TUTORIAL`, `COMPARISON`, `LISTICLE`, `DIAGRAM_EXPLAINER` |

**Cross-service blast radius checklist (required for parity):**
- `insta-api`: `SlideBlock.java`, `CodeValidationService.java` (add `StepCodeSlide` sanitization + extract `sanitizeBlock(SlideBlock, boolean)`), `ReelStoryboardService.java` (`sanitizeSlideBlock`, `extractHeadline`, `extractCode`, `extractLanguage`), `prompts/deck-{tutorial,comparison,listicle}-prompt.st`.
- `renderer`: `renderTemplate.tsx` (`TYPE_TO_TEMPLATE` + `templates`), new templates `step-code`, `vs-table`, `hook-stat` (forwarding `slideNumber`, `totalSlides`, `footerAction`, `brand`), `server.test.ts`.
- `carousel-maker-ui`: `types/carousel.ts`, `utils/slideBlockAdapter.ts`, `components/Slides/SlideBlockRenderer.tsx` (+ 3 components), `components/TabbedSlideEditor.tsx`, update `"6 SlideBlock"` copy in `SlideStripBar.tsx` and `App.tsx`.

### 3. New REST Endpoints (`insta-api`, `/api/v1`)

All paths follow `.agents/skills/rest-api-naming` rules (plural lowercase hyphenated nouns, no trailing slashes, no verbs in URI paths).

#### `POST /api/v1/carousels/ssr-previews` *(renamed from `/preview/ssr`)*

Proxies Studio preview payloads to `renderer` `POST /render` and returns HTML for a sandboxed `<iframe sandbox="" srcDoc={html}>` (scripts blocked). Does **not** acquire `RenderingService.browserLock` or launch Playwright.

- **Request body (`SsrPreviewRequest`):**
  - `topic?: string`, `pillar?: string`, `tone?: string`, `templateName?: string`
  - `format?: 'carousel' | 'single' | 'story'` (default `'carousel'`; rejects `'pdf'`/`'reel'` with `400`)
  - `aspectRatio?: '1:1' | '4:5' | '9:16'` (same matrix as `POST /render`)
  - `brandKitId?: string` (loads persisted kit from `BrandKitRepository` under `DEFAULT_TENANT_ID = 1L`)
  - `brandTokens?: BrandThemePayload` (optional inline unsaved Brand Kit edits including `bgHex`, `surfaceHex`, `accent`, `secondaryAccent`, plus `brand` metadata; takes precedence over `brandKitId` when both are supplied `[ASSUMPTION: allows live preview while editing a Brand Kit before Save]`)
  - `slides?: SlideBlock[]` (1–10 items) OR legacy `slide1..slide5`
  - `slideIndex?: number` (0-based; when `format` is `'single'` or `'story'`, selects that slide before proxying)
- `brandKitId` / `brandTokens` resolution: when `brandTokens` is provided, `insta-api` maps its 4 hex colors into `theme` (`primary=bgHex`, `secondary=surfaceHex`, `accent=accent`, `neon=secondaryAccent`) and its metadata into `brand` (`name`, `handle`, `initials`, `logoDataUrl`, `bgStyle`, `fontPair`, `ctaFooter`, `isCustom`).
- **Response `200 OK`:** `{ html, slideCount, slideIds, theme, format, aspectRatio?, width?, height? }` (mirrors `renderer` response).
- **Errors:** `400 Bad Request` (`{ error }`) on invalid format/aspectRatio/brandTokens/empty slides; `503 Service Unavailable` (`{ error }`) when `renderer` is unreachable or unconfigured.
- **Timeout:** Reuse `rendererClient` (`2000ms` connect, `10000ms` read).

#### `POST /api/v1/carousels/slide-revisions` *(renamed from `/slides/rewrite`)*

Synchronous single-slide AI revision. Does **not** persist a `Job` row and does **not** use `Executors.newVirtualThreadPerTaskExecutor()`.

- **Request body (`SlideRevisionRequest`):**
  - `mode: 'REGENERATE' | 'SHORTEN'` (required)
  - `slide: SlideBlock` (required; Jackson polymorphic `type` required)
  - `topic: string` (required, non-blank, `<= 200` chars)
  - `pillar?: string` (default `'Go Bites'`)
  - `tone?: string` (default `'educational'`)
  - `instruction?: string` (optional user guidance, `<= 400` chars)
  - `neighborContext?: { prevHeadline?: string, nextHeadline?: string }` (optional compact context, each `<= 140` chars)
- **Response `200 OK` (`SlideRevisionResponse`):**
  - `slide: SlideBlock` (**guaranteed same `type` as request `slide.type`** — locked decision)
  - `warnings: string[]` (from `CodeValidationService.sanitizeBlock`)
- **Errors:**
  - `400 Bad Request` on invalid JSON, missing `mode`/`slide`/`topic`, unsupported `SlideBlock.type`, or input exceeding length caps.
  - `502 Bad Gateway` if LLM returns empty, malformed JSON, or a mismatched `SlideBlock.type` (after 1 retry; see AI boundaries).

#### `POST /api/v1/carousels/caption-variants`

Synchronous generation of exactly 3 hook + caption + hashtag variants without touching slides.

- **Request body (`CaptionVariantsRequest`):**
  - `topic: string` (required, non-blank, `<= 200` chars)
  - `pillar?: string` (default `'Go Bites'`)
  - `tone?: string` (default `'educational'`)
  - `slides: SlideBlock[]` (required, `1..10` items; server extracts headlines/takeaways only to bound prompt tokens)
  - `currentCaption?: string` (optional, `<= 2200` chars)
- **Response `200 OK` (`CaptionVariantsResponse`):**
  - `variants: CaptionVariant[]` (exactly `3` items) where each item is `{ angle: string, hook: string, caption: string, hashtags: string[] }` (`hashtags` without `#` prefix, `5..8` items targeting house style; `caption` `<= 2200` chars).
- **Errors:** `400 Bad Request` on invalid input; `502 Bad Gateway` on malformed or empty LLM response.

### 4. Studio Overflow & Pre-Publish Linter Contracts (`carousel-maker-ui`)

#### Parity overflow measurement

Align `carousel-maker-ui` overflow detection with `RenderingService.applyOverflowQa`:
- Maintain `overflowBySlide: Record<number, boolean>` lifted to the Studio workspace state (not trapped inside `SlideWrapper`).
- Add callback prop `onOverflowChange?: (slideNumber: number, isOverflowing: boolean) => void` on `SlideWrapper`.
- Check BOTH the slide content target (`.slide-content, .github-hero-center`) and inner constrained blocks (`.code-block, pre, .slide2-content-split, .s3-content`) using `hasElementOverflow(metrics, tolerance)`.
- Use `tolerance = 2` for Studio early warning (stricter than SSR's `4px` auto-scale trigger so authors fix tight slides before SSR shrinks fonts).
- Surface `overflowBySlide` counts in `SlideStripBar`, `TabbedSlideEditor`, and `PublishToInstagramAction`.

#### Pure pre-publish linter module (`carousel-maker-ui/src/utils/publishLinter.ts`)

Zero React dependencies so `node --test tests/*.test.ts` tests it directly.

```ts
export type LintSeverity = 'warning' | 'info';

export type LintRuleId =
  | 'CAPTION_LENGTH'
  | 'HASHTAG_LIMIT'
  | 'MISSING_FINAL_CTA'
  | 'CODE_LINE_COUNT'
  | 'CODE_LINE_WIDTH'
  | 'SLIDE_OVERFLOW';

export interface LintWarning {
  ruleId: LintRuleId;
  severity: LintSeverity;
  slideNumber?: number; // 1-indexed when slide-specific
  message: string;
}

export interface PublishLintInput {
  mediaFormat: 'CAROUSEL' | 'SINGLE_IMAGE' | 'STORY' | 'REEL';
  caption: string;
  hashtags: string[];
  slides: SlideBlock[];
  overflowBySlide: Record<number, boolean>;
}
```

| Rule ID | Condition | Severity | Notes |
| :--- | :--- | :--- | :--- |
| `CAPTION_LENGTH` | Combined `caption` + `"\n\n"` + formatted hashtags `> 2200` chars (skip for `STORY`) | `warning` | Instagram Graph API caption cap |
| `HASHTAG_LIMIT` | Normalized non-empty hashtag count `> 30` (skip for `STORY`) | `warning` | **Locked:** warn at `> 30` only |
| `MISSING_FINAL_CTA` | `CAROUSEL` or `SINGLE_IMAGE` final slide lacks CTA (`QUICKSTART_CTA.ctas` empty, or no action verb/CTA keyword in last slide's `footerAction`/`verdict`/`headline`) | `warning` | Skip for `STORY` (`OQ-3`) and `REEL` |
| `CODE_LINE_COUNT` | Any code snippet (`CODE_DIFF.beforeCode`/`afterCode`, `QUICKSTART_CTA.minimalSetup`, `STEP_CODE.code`) exceeds `14` lines | `warning` | Matches prompt density budget |
| `CODE_LINE_WIDTH` | Any line inside those code snippets exceeds `52` chars `[ASSUMPTION: ~52 monospace chars fit inside 952px inner width before wrapping]` | `warning` | Prevents horizontal scroll/wrap surprises |
| `SLIDE_OVERFLOW` | `overflowBySlide[slideNumber] === true` | `warning` | Lifted from Studio `SlideWrapper` |

All lint findings are **non-blocking** advisory warnings shown in `PublishToInstagramAction` (existing hard blockers remain unchanged: `totalSlides > 10`, empty `topic`, invalid `scheduledAt`).

## Data schema and migrations

**Zero Flyway migrations required.**
- `brand_kits` (created in `V1`, extended in `V2`) already stores `accent`, `secondary_accent`, `bg_hex`, `surface_hex`, `bg_style`, `font_pair`, `logo_data_url`, `initials` (`VARCHAR(8)`), `handle`, `cta_footer`.
- `jobs.carousel_json` already stores serialized polymorphic `slides[]` JSON. Adding `STEP_CODE`, `VS_TABLE`, and `HOOK_STAT` is additive and backward-compatible with all persisted historical jobs.
- `jobs.brand_kit_id` already exists (added in `V2`).
- Rollback safety: reverting `insta-api` or `renderer` only affects newly generated decks containing the 3 new `SlideBlock` types; existing decks remain readable.

## Component and state flows

```mermaid
sequenceDiagram
    participant UI as "carousel-maker-ui"
    participant API as "insta-api"
    participant DB as "PostgreSQL (brand_kits)"
    participant SSR as "renderer (:3001)"
    participant PW as "Playwright (Chromium)"

    Note over UI,SSR: "SSR Preview Proxy Flow (zero Playwright, zero browserLock)"
    UI->>API: "POST /api/v1/carousels/ssr-previews (slides, brandKitId or brandTokens)"
    alt "inline brandTokens provided"
        API->>API: "Validate hex, enum, raster logoDataUrl <= 512 KB"
    else "brandKitId provided"
        API->>DB: "findByIdAndTenantId(brandKitId, 1L)"
    end
    API->>SSR: "POST /render (slides, theme, brand)"
    SSR->>SSR: "Embed .woff2 data URIs + header logoDataUrl + bgStyle CSS"
    SSR-->>API: "200 OK { html, slideCount, slideIds, theme }"
    API-->>UI: "200 OK (same JSON)"
    UI->>UI: "Render html inside <iframe sandbox='' srcDoc={html}>"

    Note over API,PW: "Auto-Publish / Job Render Flow (Brand Kit Parity)"
    API->>DB: "Lookup job.brandKitId (if non-null)"
    API->>SSR: "POST /render (slides, theme, brand)"
    SSR-->>API: "200 OK { html, slideIds }"
    API->>PW: "Load HTML (network guard allows data:/about:/blob: only)"
    PW->>PW: "applyOverflowQa (4px threshold) + screenshot PNG/JPEG"
```

## AI and probabilistic boundaries

- **Deterministic vs. probabilistic split:**
  - Deterministic: validation of `SlideBlock.type`, length caps, `CodeValidationService.sanitizeBlock` (fence stripping, delimiter warnings, `gofmt`), `brandKit` sanitization, SSR rendering, and `publishLinter.ts`.
  - Probabilistic: Spring AI `ChatModel` calls for `slide-revisions` and `caption-variants` (using the existing configured model property — do not hardcode a snapshot model ID in new services).
- **Polymorphic output wrapper (Spring AI `BeanOutputConverter` compatibility):**
  - Wrap single `SlideBlock` in `record SingleSlidePayload(SlideBlock slide) {}` so Jackson preserves `@JsonTypeInfo(property = "type")` at a non-root property.
  - Wrap caption variants in `record CaptionVariantsPayload(List<CaptionVariant> variants) {}`.
- **Type-lock enforcement & failure fallback:**
  - `POST /api/v1/carousels/slide-revisions` checks `output.slide().getClass() == request.slide().getClass()`. If mismatched or malformed, execute at most **1** corrective retry appending the required `type` discriminator; if still mismatched, return `502 Bad Gateway` and leave the user's current slide untouched in Studio.
- **Prompt & token budgets:**
  - `slide-revisions`: sends only the target `SlideBlock` JSON + `topic` (`<= 200` chars) + `instruction` (`<= 400` chars) + optional prev/next headlines (`<= 140` chars each). Never sends the full deck.
  - `caption-variants`: sends `topic` + extracted per-slide headline/takeaway summary (`<= 2,500` chars total) + optional `currentCaption` (`<= 2,200` chars).
- **Tool permissions:** Neither endpoint exposes LLM tools, web search, or database write side effects (read-only prompt-to-JSON transform).
- **Hard circuit breakers & abuse risk:**
  - Max retries: `1` (total `2` LLM calls max per HTTP request).
  - Synchronous execution on the request thread (no unclosed virtual-thread executor per call — avoids `F31`).
  - **Deployment exposure boundary (locked):** `insta-api` currently has no JWT auth (`auth-service` resource-server wiring pending) and no LLM rate limiter. Keep `slide-revisions` and `caption-variants` restricted to localhost/private networking until `SecurityConfig` JWT wiring lands (no temporary rate limiter required for Phase 4).
- **Eval gates:**
  - Unit tests (`fastTest --offline`) verify `CodeValidationService.sanitizeBlock` for `STEP_CODE`, type-lock rejection (`502`) on mismatched mock `ChatModel` output, and `caption-variants` count/length validation.
  - Manual/eval spot check `[ASSUMPTION: target >= 90% Passable / >= 95% Good valid-JSON + same-type rate on first call across 20 sample slides before public rollout]`.

## Invariants and decisions

### AD-1 — Brand Kit tokens travel in both `theme` and `brand` fields `[ADOPTED]`
- **Binds:** `RenderingService`, `renderer/src/renderer/renderTemplate.tsx`, `renderer/src/themes.ts`
- **Prevents:** Partial parity drift where colors match Studio but `bgStyle`, `fontPair`, `logoDataUrl`, `handle`, or `ctaFooter` silently diverge.
- **Rule:** `RenderingService` maps a persisted `BrandKitEntity` into both `theme` (colors, `bgStyle`, `fontPair`) and `brand` (`name`, `handle`, `initials`, `logoDataUrl`, `bgStyle`, `fontPair`, `ctaFooter`, `isCustom`), and omits overrides only when `job.brandKitId` is null or missing.
- **Why:** Keeps `ThemeTokens` backward-compatible for existing direct `renderer` callers while supplying full Brand Kit metadata to templates.

### AD-2 — Logo renders inside slide headers with strict raster allowlisting `[ADOPTED]`
- **Binds:** `carousel-maker-ui/src/components/Slides/SlideWrapper.tsx`, `renderer/src/templates/slide1/components/SlideWrapper.tsx`, `brandKitStore.ts`, `BrandKitController.java`
- **Prevents:** XSS/SVG script injection, UI-vs-API `gif` validation failures, and mismatched Studio vs SSR logo placement.
- **Rule:** Both `SlideWrapper` components render `logoDataUrl` inside `.slide-header` at `36px × 36px` only when it matches `^data:image/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$` and has UTF-8 byte length `<= 512 KB`. Studio drops `gif` support and switches its size check from `trimmed.length` to UTF-8 byte length. Both cap `initials` at `4` chars.
- **Why:** User locked header placement; reconciling `gif` and byte-length checks closes existing drift between UI and backend.

### AD-3 — SSR embeds `.woff2` fonts as base64 `@font-face` URIs `[ADOPTED]`
- **Binds:** `renderer/src/renderer/renderTemplate.tsx`, `renderer/src/assets/fonts/`
- **Prevents:** Invisible/fallback system fonts under `RenderingService.installNetworkGuard` and non-deterministic CI/Docker rendering.
- **Rule:** `renderer` bundles `Space Grotesk`, `JetBrains Mono`, and an open-license serif (`Lora` or `Source Serif 4`) `.woff2` files and inlines `@font-face` `data:font/woff2;base64,...` rules only for the active `fontPair`. `buildHtmlDocument` emits zero external `<link href="https://...">` tags.
- **Why:** Playwright blocks all non-`data:`/`about:`/`blob:` network requests.

### AD-4 — `SINGLE_IMAGE` uses Brand Kit `ctaFooter`; `STORY` stays CTA-free `[ADOPTED]`
- **Binds:** `renderer/src/renderer/renderTemplate.tsx`
- **Prevents:** Brand Kit footer edits disappearing on `SINGLE_IMAGE` posts or violating `OQ-3` on `STORY`.
- **Rule:** `renderer` forces `footerAction = ""` when `format === 'story'`, uses non-blank `brand.ctaFooter` (else `'Save Post 🔖'`) when `format === 'single'`, and applies the Studio `ctaFooter` non-final-slide rule for `carousel`/`pdf`/`reel`.

### AD-5 — SSR preview proxies through `insta-api` as sandboxed HTML `[ADOPTED]`
- **Binds:** `GenerationController` (or new `StudioPreviewController`), `renderer/src/server.ts`, `carousel-maker-ui`
- **Prevents:** Opening wildcard CORS on internal `renderer:3001`, contending on `RenderingService.browserLock`, and executing untrusted markup in Studio's origin.
- **Rule:** `carousel-maker-ui` calls `POST /api/v1/carousels/ssr-previews` on `insta-api` and renders the returned `html` strictly inside `<iframe sandbox="" srcDoc={html}>`. `renderer/src/server.ts` keeps no browser CORS headers.

### AD-6 — New `SlideBlock` types stay capped for 1080px overflow safety
- **Binds:** `SlideBlock.java`, `carousel-maker-ui/src/types/carousel.ts`, `renderer`, prompt templates
- **Prevents:** Unbounded table/code blocks overflowing `#slide-N` beyond Playwright's 2-step auto-scale floor.
- **Rule:** Prompts and UI forms bound `STEP_CODE.code` to `<= 14` lines, `VS_TABLE.rows` to `1..6` rows, and `HOOK_STAT.value` to `<= 140` chars. `CodeValidationService.sanitizeBlock` strips fences and formats Go snippets on `STEP_CODE.code`.

### AD-7 — Per-slide revisions run synchronously and lock `SlideBlock.type` `[ADOPTED]`
- **Binds:** `insta-api` revision endpoint, `CodeValidationService`
- **Prevents:** Unexpected archetype swaps breaking Studio form state, unclosed virtual-thread executors (`F31`), and unnecessary DB `Job` pollution.
- **Rule:** `POST /api/v1/carousels/slide-revisions` runs synchronously on the request thread, wraps `SlideBlock` in `SingleSlidePayload`, retries at most once on malformed/mismatched `type`, and returns `502 Bad Gateway` if the returned `SlideBlock.type` differs from the request.

### AD-8 — Pre-publish linter is pure client-side and non-blocking `[ADOPTED]`
- **Binds:** `carousel-maker-ui/src/utils/publishLinter.ts`, `PublishToInstagramAction.tsx`
- **Prevents:** Blocking valid edge-case posts or introducing server round-trips for typing feedback.
- **Rule:** `lintCarouselBeforePublish` runs deterministically in the browser with zero network calls, surfaces advisory `warning` entries (including `HASHTAG_LIMIT` strictly at `> 30` and lifted `SLIDE_OVERFLOW`), and never replaces existing hard publish blockers.

## Stack

Verified pinned versions in repo manifests (no new runtime dependencies required except bundled `.woff2` font assets):

| Layer | Name | Version |
| :--- | :--- | :--- |
| `insta-api` | Java | `21` (`JavaLanguageVersion.of(21)`) |
| `insta-api` | Spring Boot | `4.1.0` |
| `insta-api` | Playwright (Java) | `1.44.0` |
| `renderer` | React / ReactDOM | `^18.2.0` |
| `renderer` | Tailwind CSS | `^3.3.2` |
| `renderer` | `tsx` | `^4.0.0` |
| `carousel-maker-ui` | React / ReactDOM | `^19.2.7` |
| `carousel-maker-ui` | Vite | `^8.1.3` |
| `carousel-maker-ui` | `react-syntax-highlighter` | `^16.1.1` |

## Spine impact and deferred

- **Parent `arch-spine` impact:** None (standalone epic design).
- **Spec sync required at build time:** Update [automation_spec.md](../../../docs/specs/automation_spec.md) when each phase lands to record the 3 new `insta-api` endpoints, the 3 new `SlideBlock` types, and Brand Kit SSR forwarding.
- **Deferred to `bmad-agent-dev` (Amelia) at build time:**
  - Exact JSX/CSS layout spacing for `StepCodeSlide`, `VsTableSlide`, and `HookStatSlide` (verify against `carousel-maker-ui/DESIGN.md` and `#slide-N` `1080×1080` overflow).
  - Refactoring `SlideRevisionController` / `CaptionVariantsController` vs. placing endpoints inside `GenerationController` (match `GenerationControllerAdvice` error format `{"error": "..."}`).
  - Updating hardcoded `"6 SlideBlock"` UI copy in `SlideStripBar.tsx` and `App.tsx`.
  - Tracking `F30` (SSE emitter leak) and `F31` (unclosed virtual-thread executors) separately in `_bmad-output/deferred-work.md`.
- **Recommended build phasing:**
  1. Phase 1 (`carousel-maker-ui`): `publishLinter.ts` + lifted parity overflow state.
  2. Phase 2 (all 3 services): Brand Kit SSR parity (`logoDataUrl` header, bundled `.woff2`, `bgStyle`, `ctaFooter`) + `POST /api/v1/carousels/ssr-previews`.
  3. Phase 3 (all 3 services): `STEP_CODE`, `VS_TABLE`, `HOOK_STAT` + deck prompts.
  4. Phase 4 (`insta-api` + `carousel-maker-ui`): `POST /api/v1/carousels/slide-revisions` + `POST /api/v1/carousels/caption-variants`.

## Open questions

- **OQ-C — `ReelRenderingService` Brand Kit parity:** `ReelRenderingService` currently forwards only `handle` to `renderer` (and uses Brand Kit colors in `buildOutroHtml`). Confirm whether Phase 2 also forwards full `brand` + `theme` into `ReelRenderingService` scene HTML frames (low cost once `RenderingService` helper exists). *(Owner: user — optional scope addition for Phase 2.)*
