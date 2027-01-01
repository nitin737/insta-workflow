---
title: "Preserve Go code indentation in carousel code blocks"
ticket: ""
source: "docs/plan/feature-go-snippet-formatting-1.md"
status: built
interactive: true
review: "medium"
baseline_revision: "cf8f076dd896e1919d7aadd34285c69155ca53e8"
---

# Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
|----|-----------------------------|------------------------|-----------------|
| REQ-001 | [carousel-maker-ui/src/styles/base-slide.css](../../carousel-maker-ui/src/styles/base-slide.css):1205-1217 and [renderer/src/templates/shared/base-slide.css](../../renderer/src/templates/shared/base-slide.css):1205-1217 | `npm test`; live Vite + Playwright DOM check | Code blocks render tabs at a 4-column width and preserve pre-wrapped whitespace. |
| REQ-002 | [carousel-maker-ui/src/styles/base-slide.css](../../carousel-maker-ui/src/styles/base-slide.css):1295-1304 | `npm test`; live Vite + Playwright DOM check | Code lines retain `white-space: pre-wrap` and `tab-size: 4`. |
| REQ-003 | Not applicable: the repository contains no authoritative attached `httprouter` slide source to compile. | Source inspection | The implementation avoids modifying or inventing source data. |
| REQ-004 | [carousel-maker-ui/src/styles/base-slide.css](../../carousel-maker-ui/src/styles/base-slide.css):1205-1217 | `npm test`; `npm run build`; live Vite boundary | Code-block CSS remains responsive and the build succeeds. |

# Review

Executed medium-depth independent review. The reviewer found no significant issues after the final change. The earlier source-normalization approach was rejected because it could corrupt raw strings and lexical contexts; the final implementation preserves source text and fixes only tab rendering.
