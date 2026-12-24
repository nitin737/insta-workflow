# Typst Rendering Engine Setup

This document describes the high-level changes made to integrate **Typst** as the `TYPST` rendering engine in `resume-api`.

## Overview

- Adds `EngineType.TYPST` for fast, high-typography, ATS-friendly PDF generation with native JSON ingestion.
- Runs a pinned static `typst` binary (`typst-x86_64-unknown-linux-musl`) directly inside the `resume-api` container via `ProcessBuilder`.
- Sandboxes every render in an isolated temporary directory using `--root <tempDir>`, writing `template.typ`, `data.json`, and `theme.json`, and always cleaning up the directory in a `finally` block.

## High-Level Changes

- **Dockerfile** (`resume-api/Dockerfile`):
  - Installs pinned Typst `v0.15.1` (`typst-x86_64-unknown-linux-musl.tar.xz`) with SHA-256 verification (`a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c`).
  - Installs the binary to `/usr/local/bin/typst` and removes download utilities (`curl`, `xz-utils`).
- **Configuration** (`resume-api/src/main/resources/application.yml`):
  - `resume.typst.command` (`TYPST_COMMAND`, default `typst`)
  - `resume.typst.timeout` (`TYPST_TIMEOUT`, default `15s`)
- **Application Code**:
  - `TypstCompilationException`: Mapped to HTTP `422 Unprocessable Entity` in `GlobalExceptionHandler` (alongside `LatexCompilationException`).
  - `TypstCompiler` / `TypstCompilerImpl`: Creates isolated temp directory, passes `--root`, captures combined stdout/stderr asynchronously (preventing pipe deadlocks and ensuring timeout enforcement), and deletes the temp directory in `finally`.
  - `TypstRendererStrategy`: Loads `template.typ` via `TemplateProvider.getTemplateContent(templateId, EngineType.TYPST)` and invokes `TypstCompiler`.
  - `TypstHealthIndicator`: Exposes Typst binary availability (`typst --version`) via Spring Boot Actuator.
  - `ResumeService`: Emits Micrometer `resume.render.latency` and `resume.render.errors` metrics tagged by `engine`.
- **Templates**:
  - Added `template.typ` using direct `json("data.json")` and `json("theme.json")` ingestion for `modern` and `corporate`.
  - Updated `metadata.json` `supportedEngines` to include `TYPST`.

## Usage

Generate a PDF via Typst:

```bash
curl -X POST http://localhost:8082/api/v1/resumes \
  -H "Content-Type: application/json" \
  -d '{
    "templateId": "modern",
    "engine": "TYPST",
    "theme": { "primaryColor": "2b5b7a", "pageSize": "LETTER" },
    "data": { ... }
  }' \
  --output resume.pdf
```

## Error Handling & Cleanup

- Compilation errors return HTTP `422` with the captured Typst stderr/stdout diagnostics.
- Timeouts forcibly terminate the `typst` process and return HTTP `422`.
- All temporary render directories (`resume-typst-*`) are deleted in `finally` on success, failure, and timeout.
