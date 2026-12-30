---
id: 4
type: story
title: "Per-slide AI revisions and 3 caption/hook variants"
parent: "epic-studio-parity-and-ai"
covers: ["REQ-15", "REQ-16", "REQ-17", "REQ-18"]
okrs: ["OKR-4"]
invariants: ["INV-6"]
context:
  - carousel-maker-ui/DESIGN.md
  - insta-api/src/main/java/com/instaworkflow/api/controller/GenerationController.java
  - insta-api/src/main/java/com/instaworkflow/api/dto/SlideBlock.java
  - insta-api/src/main/java/com/instaworkflow/api/service/CodeValidationService.java
  - carousel-maker-ui/src/components/TabbedSlideEditor.tsx
  - _bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml
  - docs/specs/automation_spec.md
after: [3]
refined: true
hitl: false
risk: medium
---

# Per-slide AI revisions and 3 caption/hook variants

## Description

Let creators polish weak slides and test caption hooks without regenerating the entire deck.

- **Synchronous slide revision API:** `POST /api/v1/carousels/slide-revisions` runs `REGENERATE` or `SHORTEN` on one `SlideBlock` wrapped in `SingleSlidePayload`, locked to the request's `SlideBlock.type` across all 9 types.
- **Caption variants API:** `POST /api/v1/carousels/caption-variants` returns exactly 3 distinct `{ angle, hook, caption, hashtags }` options built from compact slide headlines/takeaways.
- **Studio controls:** Add `"Regenerate this slide"`, `"Shorten to fit"`, and `"Generate 3 caption/hook variants"` actions in `TabbedSlideEditor` / caption UI that preserve current state if an error occurs.

## Requirements

- **REQ-15 (OKR-4) — Per-slide AI revision endpoint:** WHEN Studio calls `POST /api/v1/carousels/slide-revisions` with `mode` (`REGENERATE` or `SHORTEN`), `slide`, and `topic`, `insta-api` shall run synchronously on the request thread using `SingleSlidePayload`, sanitize with `CodeValidationService.sanitizeBlock`, retry at most once if LLM output is malformed or changes `SlideBlock.type`, and return `502 Bad Gateway` if `type` still mismatches.
- **REQ-16 (OKR-4) — Caption variants endpoint:** WHEN Studio calls `POST /api/v1/carousels/caption-variants` with `topic` and `slides` (`1..10`), `insta-api` shall extract slide headlines/takeaways (`<= 2,500` chars prompt context) and return `200 OK` with exactly `3` variants (`angle`, `hook`, `caption <= 2200`, `hashtags 5..8`).
- **REQ-17 (OKR-4) — Studio per-slide AI UI:** WHEN a creator triggers `"Regenerate this slide"`, `"Shorten to fit"`, or `"Generate 3 caption/hook variants"`, Studio shall replace only the targeted slide (or apply the chosen caption/hashtags variant) on `200 OK`, and on `400`/`502` error shall keep existing slide/caption state untouched while displaying the error message.
- **REQ-18 (OKR-4) — Request validation bounds:** IF `slide-revisions` or `caption-variants` receives invalid `mode`, unsupported `SlideBlock.type`, missing `topic`/`slides`, or strings exceeding caps (`topic > 200`, `instruction > 400`, `neighborContext > 140`, `currentCaption > 2200`), THEN `insta-api` shall return `400 Bad Request` with `{"error": "..."}` without calling `ChatModel`.

## Invariants & Boundaries

- Binding invariants: `INV-6` (synchronous execution, zero virtual-thread executors, zero `Job` rows persisted, type-locked `REGENERATE`, max 1 retry, localhost/private-only until `auth-service` JWT lands).
- Must not change: Full-deck `POST /api/v1/carousels` generation flow or `F31` deferred executor cleanup.
- Doc sync: Update `docs/specs/automation_spec.md` with both new endpoints and localhost/private-only exposure note.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| REQ-15 | Mock `ChatModel` returns wrong `SlideBlock.type` twice | Retries once, then returns `502 {"error": "..."}` | `insta-api` `fastTest --offline` |
| REQ-15 | Mock `ChatModel` returns matching `STEP_CODE` with fenced Go | Sanitizes code and returns `200` with `warnings[]` | `insta-api` `fastTest --offline` |
| REQ-16 | Valid `topic` + `6` slides | Returns `200` with `variants.length === 3`, captions `<= 2200`, hashtags `5..8` | `insta-api` `fastTest --offline` |
| REQ-18 | `topic` of `201` chars or invalid `mode` | Returns `400 {"error": "..."}`; `ChatModel` invoked `0` times | `insta-api` `fastTest --offline` |
| REQ-17 | Error returned from `slide-revisions` in Studio | Current slide content remains unchanged; error banner displays message | Live Studio check + `npm run lint` |

Verify: Run `.\gradlew.bat fastTest --offline` in `insta-api` and `npm test && npm run lint && npm run typecheck && npm run build` in `carousel-maker-ui`, then verify both actions update a single slide or caption in Studio (leaving other slides untouched).

## References

- parent — `_bmad-output/epic-studio-parity-and-ai/epic-studio-parity-and-ai.md`, section Requirements
- design — `carousel-maker-ui/DESIGN.md`
- architecture — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/arch-epic-contracts.md` (`AD-7`)
- contract — `_bmad-output/epic-studio-parity-and-ai/arch-epic-contracts/contract.yaml`
- spec — `docs/specs/automation_spec.md`
