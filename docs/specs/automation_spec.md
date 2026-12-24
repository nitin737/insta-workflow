# High-Level Design (HLD) and Low-Level Design (LLD) for Instagram Workflow Automation

## 1. Current Project Analysis (`insta-carousel-maker`)

Your project is an excellent MVP. Here’s what you’ve already solved:

| Component | What it does | Automation Readiness |
| :--- | :--- | :--- |
| `DESIGN.md` | Defines the Go-AI Tech Neon design tokens (colors, fonts, spacing). | **High** – Fully programmatic. |
| `GEMINI_PROMPT.md` | A structured prompt that forces Gemini to output a strict 7-slide JSON schema. | **Critical** – This is your core API contract. |
| `carousel-builder.html` | A visual rendering engine that takes the JSON and draws 1080x1080 slides in the browser. | **Core Asset** – Just needs a headless driver. |

**The Gap**: You manually copy JSON from Gemini, paste it into the HTML, and take screenshots.  
**The Goal**: Automate `JSON Generation → Rendering → Publishing → Analytics`.

---

## 2. High-Level Design (HLD) – The End-to-End System

The system is divided into **4 Core Services**, a centralized **Auth Service**, and **1 Orchestrator**.

```text
                        ┌────────────────────────────────────┐
                        │  auth-service (JWT / JWKS / RBAC)  │
                        │  - Tenants, API keys, roles/scopes │
                        │  - /.well-known/jwks.json          │
                        └─────────────────┬──────────────────┘
                                          │ Bearer JWT (RS256)
┌─────────────────────────────────────────▼────────────────────────────────────────┐
│                        ORCHESTRATOR (Scheduler + State Machine)                │
│                (Triggers at 9:00 AM Mon/Wed/Fri | Manages Retries & Alerts)    │
└───────────────┬──────────────────┬──────────────────┬──────────────────────────┘
                │                  │                  │
                ▼                  ▼                  ▼
┌───────────────────────┐ ┌─────────────────┐ ┌─────────────────────────────────┐
│   1. Content Gen      │ │  2. Rendering   │ │  3. Publishing & Analytics      │
│  (Gemini + Rules)    │──▶ (Headless      │──▶ (Instagram Graph API +        │
│                       │    Browser or     │    PostgreSQL for Feedback Loop) │
│  Input: Topic/Pillar │    Node-Canvas)   │                                 │
│  Output: JSON Slides │  Output: 7 PNGs   │  Output: Live Post + Insights    │
└───────────────────────┘ └─────────────────┘ └─────────────────────────────────┘
```

### Authentication & Authorization (`auth-service`)
- Dedicated Spring Boot service (`auth-service/`, port `8083`) owns tenants, hashed API keys (`api_keys`), roles, and scopes.
- Issues short-lived **RS256 JWTs** at `POST /api/v1/auth/token`, exposes public keys at `GET /.well-known/jwks.json`, and provides fail-closed introspection at `POST /api/v1/auth/introspect` (requires `X-INTERNAL-SERVICE-KEY` matching `AUTH_INTERNAL_SERVICE_KEY`).
- Both `insta-api` and `resume-api` act as stateless OAuth2 JWT resource servers validating tokens locally with zero per-request database coupling to `tenants`.
- See `docs/auth-service-setup.md` for full setup, claims contract, and legacy `X-API-KEY` migration details.

### The Orchestrator (State Machine)
Each content piece moves through 5 states:
1. **Draft** – Topic selected.
2. **Generated** – JSON validated against your schema.
3. **Rendered** – PNGs generated and uploaded to a CDN (e.g., Cloudinary).
4. **Published** – Live on Instagram (or scheduled).
5. **Analyzed** – Engagement data pulled back to influence future topic selection.

---

## 3. Low-Level Design (LLD) – Deep Dive into Modules

### A. Content Generation Module (Java/Spring Boot)

Implemented in `insta-api` using Spring AI (`ChatModel`), `GitHubMetadataService`, and stateless JWT authentication (`SecurityConfig` validating against `auth-service` JWKS URI).

- **Endpoints** (protected by Bearer JWT scopes `carousel:read` / `carousel:generate` / `analytics:read` / `analytics:write` / `discovery:write` / `ROLE_ADMIN` and scoped by `tenant_id`):
  - `POST /api/v1/carousels` (`202 Accepted` async by default, or `?sync=true`)
  - `GET /api/v1/carousels/{jobId}` (job status, `imageUrls`, `caption`, `hashtags`)
  - `GET /api/v1/carousels/{jobId}/events` (SSE real-time status stream)
  - `POST /api/v1/carousels/{jobId}/approve` (approval gate + optional `scheduledAt`)
  - `GET /api/v1/carousels/json` (preview generated JSON; requires `carousel:generate` or `ROLE_ADMIN`)
  - `GET /api/v1/analytics/**`, `POST /api/v1/analytics/**`, `POST /api/v1/discovery/trigger`
- **Request Body**:
  ```json
  {
    "topic": "spf13/cobra",
    "pillar": "Go Bites",
    "tone": "educational",
    "targetDate": "2026-07-01T09:00:00Z",
    "templateName": "v1"
  }
  ```
- **Internal Logic**:
  1. Ground `owner/repo` topics against the GitHub REST API (`GitHubMetadataService`) for verified stars, forks, watchers, license, latest release, and language breakdown.
  2. Inject `topic`, `pillar`, `tone`, and `githubContext` into `prompts/carousel-generation-prompt.st`.
  3. Call Gemini via Spring AI `ChatModel` and convert to `CarouselData` (5-slide schema + polymorphic `SlideBlock` support + `caption` and `hashtags`).
  4. Persist the job and enriched JSON to PostgreSQL (`Job` entity, ordered `imageUrls` via `@OrderColumn`).

---

### B. Carousel Rendering Module (`renderer` SSR Sidecar + Playwright)

**Current Approach: Live React SSR Sidecar + Warm Playwright Browser**
- `renderer` runs as a Node.js SSR HTTP service (`POST /render` on port `3001`, plus `GET /studio` review UI and `GET /health`) using `ReactDOMServer.renderToStaticMarkup` with live Prism syntax highlighting (`Slide3`, `Slide5`), sanitized pillar/tone CSS theme tokens, SVG architecture diagrams (`DiagramSlide`), Slide 5 QR codes, `format: "carousel" | "pdf" | "reel"`, and inlined base64 background assets.
- `RenderingService` in `insta-api` requests the single-pass multi-slide HTML from `renderer` (falling back to Thymeleaf templates in `src/main/resources/templates/v1` if the sidecar is unreachable).
- A warm, synchronized headless Chromium `Browser` instance loads the HTML, runs a DOM overflow QA check (`scrollHeight > clientHeight`) that auto-scales `--code-font-size` / `--body-font-scale` if needed, screenshots each `#slide-i` locator at `1080x1080`, and uploads PNGs in parallel on Java 21 virtual threads via `StorageService` (Cloudinary or local disk).

---

### C. Publishing Pipeline Module (Instagram Graph API)

Instagram does not allow direct binary uploads; it requires **public HTTP(S) URLs**. All Graph API calls authenticate via `Authorization: Bearer <access_token>` and send form-encoded POST bodies.

- **Step 1: Create Containers** (For each slide):
  ```http
  POST /<ig-user-id>/media
  Authorization: Bearer <access_token>
  Content-Type: application/x-www-form-urlencoded

  image_url=https://cdn.yourdomain.com/slide_1.png&is_carousel_item=true
  ```
  *Response*: `container_id_1`, `container_id_2`... `container_id_5`.

- **Step 2: Create Carousel Container**:
  ```http
  POST /<ig-user-id>/media
  Authorization: Bearer <access_token>
  Content-Type: application/x-www-form-urlencoded

  media_type=CAROUSEL&children=id_1,id_2,...,id_5&caption=...
  ```
  *Response*: `carousel_container_id`.

- **Step 3: Poll Readiness & Publish**:
  Poll `GET /<container-id>?fields=status_code` until `FINISHED`, then:
  ```http
  POST /<ig-user-id>/media_publish
  Authorization: Bearer <access_token>
  Content-Type: application/x-www-form-urlencoded

  creation_id=carousel_container_id
  ```
- **Scheduling**: The Graph API doesn't support native scheduling for Creators. You must implement a **Cron Scheduler** (e.g., Spring `@Scheduled` or `Quartz`) that holds the job until the `target_date` and then executes Steps 1-3 exactly at that time.

---

### D. Analytics & Feedback Loop Module

- **Data Collection**: Every 24 hours, hit the Graph API `/{media_id}/insights` to get `impressions`, `reach`, `engagement`, and `saved`.
- **Store**: Keep a PostgreSQL table:
  ```sql
  CREATE TABLE posts (
    id UUID PRIMARY KEY,
    topic TEXT,
    pillar TEXT, -- "Go Bites", "Project Spotlight", etc.
    post_time TIMESTAMP,
    views INT,
    saves INT,
    shares INT
  );
  ```
- **The Loop**: Run a weekly aggregation. If `pillar = "Go Bites"` has a 40% higher save rate than `pillar = "Ecosystem"`, the Orchestrator will prioritize generating "Go Bites" content for the next week. This closes the feedback loop.

---

## 4. Roadmap for Your Repository (`insta-carousel-maker`)

### Phase 1: The "Glue" Layer (Week 1)
**Goal**: Go from manual to semi-automated (Generate + Screenshot).

1. Create a `/insta-api` folder and initialize a Spring Boot project.
2. Write a `GenerationService.java` that calls the Gemini API exactly as your prompt instructs.
3. Write a `render.js` using Puppeteer that launches your HTML and screenshots all 7 slides.
4. *Success Metric*: You run `./mvnw spring-boot:run -Dspring-boot.run.arguments="--topic=Channels"` and get 7 PNGs on your desktop automatically.

### Phase 2: The API & Database (Week 2)
**Goal**: Go from local to a web service.

1. Wrap the Java logic in a **Spring Boot** REST Controller.
2. Add a lightweight SQLite/H2 database (with Spring Data JPA) to track the `state` of each job.
3. Instead of saving PNGs locally, upload them to **Cloudinary** (their upload API gives you the public URL instantly).
4. *Success Metric*: You hit `POST /generate` via Postman, and it returns a JSON with `{"status": "rendered", "image_urls": [...]}`.

### Phase 3: The Publisher (Week 3)
**Goal**: Full automation.

1. Implement the Instagram Graph API steps in Java (`publishCarousel` method).
2. Set up a simple scheduler (using Spring `@Scheduled`) to check for pending posts every 5 minutes.
3. Add an alert system: if the API returns a rate-limit error, automatically back off for 15 minutes.
4. *Success Metric*: A post goes live on Instagram completely unattended at 9:00 AM.

### Phase 4: The Brain (Week 4+)
**Goal**: Self-improving system.

1. Hook up the Analytics endpoint.
2. Build a simple dashboard (or use Streamlit) that visualizes which pillars are winning.
3. Feed the winning topics back into the "Topic Enrichment" step of the Content Generation.

---

## 5. Recommended Tech Stack Summary

| Layer | Technology | Why |
| :--- | :--- | :--- |
| **insta-api** | Java + Spring Boot | Enterprise-grade, robust ecosystem with Spring Web and strong type safety. |
| **Queue** | Redis + RQ (or BullMQ) | Handles concurrent renders without dropping requests. |
| **Rendering** | Puppeteer (Node) | Reuses your HTML/CSS perfectly. |
| **Image Hosting** | Cloudinary | Converts PNGs to WebP automatically, provides instant CDN links required by Instagram. |
| **Database** | Supabase (PostgreSQL) | Built-in REST API, easy for future dashboarding. |
| **Deployment** | Docker + Fly.io | Simple, supports Puppeteer dependencies well. |
