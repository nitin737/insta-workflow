---
title: "E03 — Single-Image & Story Export/Publish: Epic UX Design"
template: ux-epic
label: "Epic UX Design"
version: 1.1.0
status: final
created: "2026-12-27"
updated: "2026-12-27"
epic: epic-single-image-story-formats
sources:
  - carousel-maker-ui/DESIGN.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-single-image-story-formats/epic-single-image-story-formats.md
  - _bmad-output/initiative-carousel-studio-v2/tickets/epic-multi-account-publishing/ux-epic-multi-account-publishing/EXPERIENCE.md
  - docs/specs/automation_spec.md
companions:
  - EXPERIENCE.md
---

# E03 — Single-Image & Story Export/Publish: Epic UX Design

## Table of Contents

- [Context and inherited system](#context-and-inherited-system)
- [Screens and IA](#screens-and-ia)
- [Flows and journeys](#flows-and-journeys)
- [States and edge cases](#states-and-edge-cases)
- [Component and visual deltas](#component-and-visual-deltas)
- [Microcopy and accessibility](#microcopy-and-accessibility)
- [Mockups and visual references](#mockups-and-visual-references)
- [System impact and deferred](#system-impact-and-deferred)

## Context and inherited system

- **Epic ticket:** [epic-single-image-story-formats.md](../epic-single-image-story-formats.md) (`E03`, refined, `OQ-3` resolved).
- **Inherited design system:** [carousel-maker-ui/DESIGN.md](../../../../../carousel-maker-ui/DESIGN.md) (`Go-AI Tech Neon` `0.2.0-alpha`) — read-only; no `{run}/DESIGN.md` delta needed.
- **Inherited UX:** [E02 EXPERIENCE.md](../../epic-multi-account-publishing/ux-epic-multi-account-publishing/EXPERIENCE.md).
- **Full builder contract:** [EXPERIENCE.md](EXPERIENCE.md).

## Screens and IA

See [EXPERIENCE.md#information-architecture](EXPERIENCE.md#information-architecture) (`/#/auto` format selector, `9:16` safe-zone toggle + JPEG export, `PublishToInstagramAction` format summary, `/queue` badges + `sourceJobId` lineage, and Option B `RepurposeModal`).

## Flows and journeys

See [EXPERIENCE.md#key-flows](EXPERIENCE.md#key-flows) (Story `9:16` creation & JPEG export, Single-Image `4:5`/`1:1` publish, and `RepurposeModal` 1-click batch with partial-failure retry).

## States and edge cases

See [EXPERIENCE.md#state-patterns](EXPERIENCE.md#state-patterns) (`Safe Zone: ON` default for `9:16`, always stripped on export, `> 8 MB` JPEG block, partial batch retry without duplicating succeeded job, offline local-export preservation).

## Component and visual deltas

See [EXPERIENCE.md#component-patterns](EXPERIENCE.md#component-patterns) (Neural Violet `STORY` chip, `250px` hatched amber safe-zone overlay, `RepurposeModal` 5-col / 3-col slide picker, `sourceJobId` lineage callout).

## Microcopy and accessibility

See [EXPERIENCE.md#microcopy-and-accessibility](EXPERIENCE.md#microcopy-and-accessibility).

## Mockups and visual references

- **Promoted prototype:** [mockups/single-image-story-prototype.html](mockups/single-image-story-prototype.html) (linked from `EXPERIENCE.md#mockups`).
- **Iteration artifact:** `.working/e03-lofi-wireframes.html` (approved lo-fi layout pass; kept for history).

## System impact and deferred

- **Global `DESIGN.md` impact:** None required for E03; the Neural Violet `STORY` chip and `250px` `9:16` safe-zone overlay reuse existing `{colors.neon-ai}` and `{colors.status-warning}` tokens. Promote `STORY`/`REEL` chip semantics into `DESIGN.md` only if `E04` adds additional vertical video tokens.
- **Deferred:** Instagram Story `user_tags` UI (parked in parent epic Notes).
