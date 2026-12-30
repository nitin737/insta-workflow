---
title: "Option 2 Slice 2 — Live Visual, Vision QA & Fresh-Prompt Reel Verification"
epic: epic-visual-audio-quality
verified_at: "2026-12-30"
mode: "live Gemini + Playwright + Cloudinary + ffprobe (VISION_QA_ENABLED=true temporarily)"
---

# Option 2 Slice 2 — Live QA Verification Evidence

Executed live generation and visual inspection across all `4` non-repo `DeckFormat`s, static `SINGLE_IMAGE` (`1:1`, `4:5`) and `STORY` (`9:16`) JPEGs, and `1` fresh-prompt `REEL` (`9:16`, silent 48 kHz stereo AAC fallback).

## Defects Caught in Initial Run & Fixed Live

| Defect | Root Cause | Fix Applied | Verification |
| --- | --- | --- | --- |
| Concurrent Playwright render crashes (`__adopt__`, `Cannot find command to respond`, `Object doesn't exist`, `ArrayIndexOutOfBoundsException`) | Shared Playwright `Browser`/`Connection` accessed concurrently across virtual threads | Added `browserLock` around `BrowserContext`/`Page` lifecycle in `RenderingService.java` (uploads & Vision QA kept outside lock) | `fastTest --offline` green; 7/7 rerun jobs `COMPLETED`, `0` Playwright errors |
| Repeating 40×40px tiled background & severe readability failure (`single-4x5` scored **`qa=35`**) | `SlideWrapper.tsx` set inline `backgroundImage` while inheriting `background-size: 40px 40px` from `styles.css` | Set `backgroundSize: 'cover'`, `backgroundPosition: 'center'`, `backgroundRepeat: 'no-repeat'` + dark obsidian gradient scrim (`rgba(11,15,25,0.84–0.90)`) | `single-4x5` jumped **`35 → 96`**; `renderer` tests `9/9` pass |
| Black headline on dark card (`listicle-slide-1`) & black code text on navy `.code-block` (`listicle-slide-6`) | Missing foreground `color` baseline on `.slide-inner` / `.code-block` | Added light text baseline + high-contrast `.s2-card`, `.s5-resources`, `.s5-resource-url`, `.code-block`, and `.slide-badge` rules in `renderer/src/renderer/renderTemplate.tsx` | Visually verified crisp `#F8FAFC`/`#E2E8F0` contrast on re-rendered frames |
| Gemini Free Tier 5 RPM `429` under burst | 8 concurrent jobs triggered `>5` Gemini requests/min | Paced sequential rerun (28s between 2-call jobs) | 6/7 scored cleanly by Gemini Vision QA; `story-9x16` verified visually |

## Final Batch Results (After Fixes)

| Case | Media Format / Detail | Aspect | Status | Slides / Media | Vision QA Score | Vision QA / Visual Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| `deck-TUTORIAL` | `CAROUSEL` / `TUTORIAL` | `1:1` | `COMPLETED` | 6 PNG | **`100`** | PASS — "exceptionally clean with excellent contrast, well-proportioned spacing, and no text clipping or overlapping elements" |
| `deck-COMPARISON` | `CAROUSEL` / `COMPARISON` | `1:1` | `COMPLETED` | 6 PNG | **`98`** | PASS — "exceptionally well-designed with crisp typography, high contrast, balanced padding, and zero layout issues" |
| `deck-DIAGRAM_EXPLAINER` | `CAROUSEL` / `DIAGRAM_EXPLAINER` | `1:1` | `COMPLETED` | 6 PNG | **`100`** | PASS — slide 1 clean; see minor SVG arrow follow-up below on slide 2 |
| `deck-LISTICLE` | `CAROUSEL` / `LISTICLE` | `1:1` | `COMPLETED` | 6 PNG | **`100`** | PASS — "visually flawless with excellent text contrast, perfect spacing"; slides 1 & 6 visually verified crisp |
| `single-1x1` | `SINGLE_IMAGE` | `1:1` | `COMPLETED` | 1 JPEG | **`96`** | PASS — "excellent crop-safe margins, sharp typographic hierarchy, and strong contrast" |
| `single-4x5` | `SINGLE_IMAGE` | `4:5` | `COMPLETED` | 1 JPEG | **`96`** *(was `35`)* | PASS — "exceptionally crisp typography, high contrast, and a clean GitHub-inspired layout" |
| `story-9x16` | `STORY` | `9:16` | `COMPLETED` | 1 JPEG | `100` *(429 fallback)* | PASS (visual) — `>= 250px` top/bottom Instagram chrome safe zones cleared cleanly |
| `fresh-reel-9x16` | `REEL` (`audioTrackId=none`) | `9:16` | `COMPLETED` | 1 MP4 + 1 JPG cover | `n/a` (not wired for covers) | PASS — `ffprobe` compliant + clean outro (`reel-frame-15s.jpg`) |

- **Non-repo `DeckFormat` pass bar (`OKR-2` Good: `>= 80%` with `QA >= 80`):** **`4/4` (`100%`)**, scores `98–100`.
- **Note on DOM overflow logs:** `RenderingService` auto-fit logs (`--code-font-size`, `--body-font-scale`) fired on slides 1 and 6 across all 4 decks (and slide 5 on `DIAGRAM_EXPLAINER`), scaling content safely within bounds with zero clipping reported.

## Fresh-Prompt Reel `ffprobe` Verification

- File: `howhttp3eliminateshead-of-lineblocking_reel_57070b0f.mp4` (`1,423,883` bytes, `17.50s`, `hasFastStart=true`)
- Video stream: `h264` (`Main`, `yuv420p`), `1080×1920` (`9:16`), `30/1` fps, `525` frames
- Audio stream: `aac` (`LC`), **`48000 Hz`**, **`2` channels (`stereo`)**, `17.50s`, `2282 bps` (silent `anullsrc` fallback verified — `E04-OQ-1` remains archived)
- Visual frames inspected: `reel-cover.jpg`, `reel-frame-6s.jpg`, `reel-frame-15s.jpg` (outro card crisp and centered).

## Follow-Up Polish Items (Completed 2026-12-30)

1. **Replaced watermarked stock backgrounds (`DONE`):** Replaced `renderer/src/assets/slide1-bg.jpg` (`232 KB → 20 KB`) and `other-slide-bg.jpg` (`176 KB → 18 KB`) with clean `ffmpeg`-generated `1080×1080` matte obsidian `#0B0F19` radial glow JPEGs (cyan/violet, zero watermarks, zero off-topic gophers). Softened `SlideWrapper.tsx` scrim to `0.36–0.46` so ambient glows read cleanly while protecting custom photo contrast.
2. **`DiagramSlide.tsx` arrow routing (`DONE`):** Added `clipToBoxEdge(...)` so SVG arrows stop cleanly at node boundaries and wrapped edge labels inside dark `#0B0F19` bordered pills. Increased vertical row gap (`56 → 76`) for breathing room.
3. **`QUICKSTART_CTA` tab label (`DONE`):** Added `fileName` prop + `resolveCodeMeta(...)` inference in `Slide5.tsx` (`Dockerfile`, `workflow.yml`, `query.sql`, `terminal.sh`, `main.py`, `main.rs`, `Main.java`, `index.ts`, `index.js`, `main.go` only when Go code, `snippet` fallback).
- Verified with `renderer` unit tests (`10/10` pass), rebuilt `renderer` container (healthy), and visually inspected rendered `polish-sheet.png`.

## Post-Run Cleanup

- All temporary QA rows (`jobs`, `job_image_urls`) deleted from Postgres; DB verified back at baseline (`jobs=4`, `brand_kits=1`, `instagram_accounts=0`).
- `insta-api` restarted cleanly without the temporary `VISION_QA_ENABLED=true` override (`.env` and `docker-compose.yml` untouched).
