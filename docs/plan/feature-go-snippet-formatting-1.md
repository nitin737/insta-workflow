---
goal: Format and preserve Go code correctly in the attached carousel slide
version: 1.0
date_created: 2027-01-01
last_updated: 2027-01-01
owner: insta-workflow
status: 'Planned'
tags: [feature, carousel, go, formatting]
---

# Introduction

![Status: Planned](https://img.shields.io/badge/status-Planned-blue)

This plan updates the Go code shown on the attached Slide 5-style Get Started carousel to use gofmt-compatible whitespace, indentation, alignment, import grouping, and rendering behavior.

## 1. Requirements & Constraints

- **REQ-001**: The affected slide must render Go source with tabs for indentation and gofmt-compatible alignment.
- **REQ-002**: The affected slide must preserve leading and embedded whitespace in `minimalSetup`.
- **REQ-003**: The affected Go snippet must be valid Go source and must compile when saved as `main.go`.
- **REQ-004**: The code block must remain readable at all supported carousel aspect ratios.
- **CON-001**: Formatting changes must remain limited to the affected Go snippet and directly related rendering behavior.
- **CON-002**: The implementation must not invoke external services or require a new runtime dependency.
- **GUD-001**: Follow the existing `carousel-maker-ui` React and test patterns documented in `carousel-maker-ui/AGENTS.md`.
- **PAT-001**: Use gofmt output as the source of truth for Go indentation and alignment.

## 2. Implementation Steps

### Implementation Phase 1

- GOAL-001: Identify the exact attached slide data source and replace the malformed Go snippet with deterministic gofmt output.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-001 | Search `carousel-maker-ui/src/constants/presets.ts`, `carousel-maker-ui/src/utils/slideBlockAdapter.ts`, and any active sample or template data for the attached slide headline and Go snippet; select the single authoritative `minimalSetup` source to change. | | |
| TASK-002 | Replace the selected `minimalSetup` string with gofmt-formatted source using `package main`, grouped standard-library and third-party imports, aligned struct fields, and tab indentation. | | |
| TASK-003 | Confirm the resulting string contains real newline escapes and tab escapes or source indentation that survive TypeScript string parsing without visible `\n`, `\t`, or literal backslashes. | | |

### Implementation Phase 2

- GOAL-002: Ensure the code block renderer preserves Go whitespace and does not flatten indentation.

| Task | Description | Completed | Date |
|------|-------------|-----------|------|
| TASK-004 | Review `carousel-maker-ui/src/components/Slides/CodeBlock.tsx` and `carousel-maker-ui/src/styles` for CSS or parsing behavior that could collapse or alter `minimalSetup`; update only if whitespace preservation is not already guaranteed. | | |
| TASK-005 | Add or update focused tests proving that the affected Go snippet retains `package main`, newline boundaries, tab indentation, aligned fields, and import grouping after render or helper processing. | | |
| TASK-006 | Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` in `carousel-maker-ui/`; resolve only failures caused by this change. | | |

## 3. Alternatives

- **ALT-001**: Render the Go snippet as a preformatted HTML image. Rejected because it prevents text selection, accessibility, responsive scaling, and reliable editing.
- **ALT-002**: Add a general-purpose Go formatter to the browser. Rejected because it adds unnecessary runtime complexity and dependency weight for a single slide-content fix.
- **ALT-003**: Convert the Go snippet to plain text with only visual spacing. Rejected because it does not preserve gofmt-compatible source semantics or make the code valid and editable.

## 4. Dependencies

- **DEP-001**: Access to the authoritative data source for the attached slide.
- **DEP-002**: Go toolchain available locally for `gofmt` verification.
- **DEP-003**: Existing `carousel-maker-ui` test, typecheck, lint, and build commands.

## 5. Files

- **FILE-001**: `carousel-maker-ui/src/constants/presets.ts` - Candidate authoritative slide preset data.
- **FILE-002**: `carousel-maker-ui/src/utils/slideBlockAdapter.ts` - Candidate fallback or adapter source for Slide 5 data.
- **FILE-003**: `carousel-maker-ui/src/components/Slides/CodeBlock.tsx` - Code block rendering and whitespace behavior.
- **FILE-004**: `carousel-maker-ui/tests/slideHelpers.test.ts` - Candidate focused tests for code metadata and formatting behavior.

## 6. Testing

- **TEST-001**: Save the affected `minimalSetup` value to a temporary `main.go` file and run `gofmt -d` with zero diff.
- **TEST-002**: Run `go test` or `go build` on the temporary Go source and require a successful exit without changing the repository.
- **TEST-003**: Run the focused carousel UI tests and require assertions for preserved Go indentation and newlines.
- **TEST-004**: Open the affected slide at 1:1, 4:5, and 9:16 ratios and visually verify aligned imports, struct fields, and function indentation without overflow.

## 7. Risks & Assumptions

- **RISK-001**: The attached slide may originate from an untracked or external generator input rather than the repository preset. Mitigate by completing TASK-001 before editing.
- **RISK-002**: The Go snippet may be shortened or cropped by the code block at narrow aspect ratios. Mitigate by validating the exact final snippet at all supported ratios.
- **ASSUMPTION-001**: The attached slide's intended Go source is the `httprouter` server example shown in the image.
- **ASSUMPTION-002**: The user wants the attached slide fixed, not a general Go formatter added to every code block.

## 8. Related Specifications / Further Reading

- [Carousel UI quick wins specification](../specs/automation_spec.md)
- [Carousel maker UI agent instructions](../../carousel-maker-ui/AGENTS.md)
- [Go formatting documentation](https://go.dev/blog/gofmt)
