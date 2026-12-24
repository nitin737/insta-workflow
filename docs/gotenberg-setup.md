# Gotenberg (Chromium HTML5) Setup

This document describes the high-level changes made to integrate **Gotenberg 8 (HTML5/CSS + Chromium)** as the `CHROMIUM` rendering engine in `resume-api`.

## Overview

- Adds `EngineType.CHROMIUM` alongside existing `HTML` (Flying Saucer) and `LATEX` (`pdflatex`) engines.
- Uses a dedicated non-strict HTML5 Thymeleaf template engine (`resumeHtml5TemplateEngine`, `TemplateMode.HTML`) resolving `templates/<templateId>/template-html5.html`.
- Calls the Gotenberg sidecar (`gotenberg/gotenberg:8`) via Spring `WebClient` using `multipart/form-data` `POST /forms/chromium/convert/html`.
- Keeps `HTML` as the default engine during rollout (`resume.default-engine: HTML`).

## High-Level Changes

- **Docker Compose** (`docker-compose.yml`): Added `gotenberg/gotenberg:8` service with:
  - `--api-timeout=30s`
  - `--chromium-disable-javascript=true` (prevents untrusted JS execution)
  - `--chromium-deny-list=...` (blocks `file://`, loopback, link-local, and RFC1918 SSRF targets)
  - `mem_limit: 512m`
  - `/health` check and `GOTENBERG_URL` / `GOTENBERG_ENABLED` wired to `resume-api`.
- **Configuration** (`resume-api/src/main/resources/application.yml`):
  - `resume.default-engine` (`RESUME_DEFAULT_ENGINE`, default `HTML`)
  - `resume.gotenberg.enabled` (`GOTENBERG_ENABLED`, default `false`)
  - `resume.gotenberg.url` (`GOTENBERG_URL`, default `http://localhost:3000`)
  - `resume.gotenberg.timeout` (`GOTENBERG_TIMEOUT`, default `30s`)
- **Application Code**:
  - `GotenbergPdfRenderer`: Handles multipart conversion, paper size mapping (`A4` vs `LETTER`), timeouts, error mapping to `PdfRenderException` (HTTP `422`), and `/health` probing.
  - `ChromiumHtmlRendererStrategy`: Implements both `render(...)` and `renderHtml(...)`.
  - `ResumeController`: Added optional `engine` query parameter on `POST /api/v1/resumes/preview`.
  - `GotenbergHealthIndicator`: Exposes Gotenberg status via Spring Boot Actuator.
  - `ResumeService`: Emits Micrometer `resume.render.latency` and `resume.render.errors` metrics tagged by `engine`.
- **Templates**:
  - Added `template-html5.html` (CSS Grid/Flexbox + CSS custom properties) for `modern` and `corporate`.
  - Updated `metadata.json` `supportedEngines` to include `CHROMIUM`.

## Usage

Generate a PDF via Chromium:

```bash
curl -X POST http://localhost:8082/api/v1/resumes \
  -H "Content-Type: application/json" \
  -d '{
    "templateId": "modern",
    "engine": "CHROMIUM",
    "theme": { "primaryColor": "2b5b7a", "pageSize": "A4" },
    "data": { ... }
  }' \
  --output resume.pdf
```

Preview HTML5 without compiling PDF:

```bash
curl -X POST "http://localhost:8082/api/v1/resumes/preview?engine=CHROMIUM" \
  -H "Content-Type: application/json" \
  -d '{ "templateId": "modern", "data": { ... } }'
```
