---
title: Carousel Maker UI Docker live reload
source: User request
references:
  - docs/carousel-maker-ui-setup.md
  - carousel-maker-ui/Dockerfile
  - docker-compose.yml
---

## Intent & Invariants

Run `carousel-maker-ui` in Docker with Vite development mode so source changes update the browser without rebuilding the image.

- INV-1: The container shall serve the UI through Vite on the existing host port.
- INV-2: The container shall preserve the production nginx build path.
- INV-3: The container shall not overwrite source files or persist untracked build state on the host.

Out of scope: production deployment changes, backend live reload, and automatic browser refresh for files outside `carousel-maker-ui/`.

## Requirements

- REQ-01: WHEN `docker compose up --build carousel-maker-ui` starts, the service shall run Vite in development mode.
- REQ-02: WHEN a file under `carousel-maker-ui/src/` or `carousel-maker-ui/public/` changes, Vite shall detect it and update the running browser session.
- REQ-03: WHERE a host uses the default Compose port, the UI shall remain available at `http://localhost:3000`.
- REQ-04: WHEN a production image is built, the image shall still compile the app and serve it with nginx.
- REQ-05: WHEN dependencies change, the container shall detect the manifest change and rebuild/install dependencies.

## Verification

- Run `docker compose config` and confirm the development target, source bind mount, and host port.
- Run `docker compose up --build carousel-maker-ui`, open `http://localhost:3000`, change a source file, and observe Vite HMR update the browser.
- Build the production Docker target and confirm nginx serves the built app.
