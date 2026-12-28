# AI Reel Studio MVP Architecture

## Scope

Dedicated MVP control plane and UI for Topic/Script, deterministic Educational storyboards, approval snapshots, local/test media stages, normalized MP4 export, and existing Reel queue handoff. MVP uses no live external provider and no live provider credentials.

## Component boundaries

```text
carousel-maker-ui
  AI Reel Studio
    -> versioned project/job REST/SSE client

insta-api
  AI Reel project/snapshot/job/stage/policy resources
  capability catalog and deterministic fixture registry
  approval and stage orchestration
  existing Reel integration adapter
    -> video-renderer
    -> StorageService
    -> existing Reel queue/publishing Job path

PostgreSQL
  AI Reel projects, snapshots, jobs, stages, events, and policy results
```

AI Reel code remains dedicated under `insta-api`; it shall not overload Carousel `Job` payloads or change existing generation/publishing contracts except through narrow integration facades.

## Architecture diagrams

### Service and data flow

```mermaid
flowchart LR
    Creator["Creator"]
    UI["carousel-maker-ui<br/>AI Reel Studio"]
    API["insta-api<br/>AI Reel control plane"]
    Catalog["Capability catalog + fixtures"]
    Orchestrator["Approval + stage orchestration"]
    DB[(PostgreSQL)]
    Adapters["Local/test adapters<br/>storyboard, assets, narration, subtitles, music"]
    Renderer["video-renderer"]
    Storage["Existing Reel storage"]
    Reel["Existing Reel Job<br/>preview, queue, publishing"]

    Creator -->|"Topic/Script + edits"| UI
    UI -->|"REST project/job commands"| API
    API -->|"GET snapshot + SSE updates"| UI
    API --> Catalog
    API --> Orchestrator
    Orchestrator --> Adapters
    Orchestrator --> Renderer
    API --> DB
    Orchestrator --> DB
    Renderer -->|"normalized MP4"| Storage
    Storage --> Reel
    API -->|"export/queue handoff"| Reel
```

The MVP keeps AI Reel Studio isolated from the existing carousel and Reel implementations. Provider/asset work is adapter-driven and local/test-only; `insta-api` remains the authorization, approval, persistence, and orchestration boundary.

### Approval and execution sequence

```mermaid
sequenceDiagram
    actor Creator
    participant UI as AI Reel Studio
    participant API as insta-api
    participant Catalog as Capability/fixture adapters
    participant DB as PostgreSQL
    participant Renderer as video-renderer/storage
    participant Reel as Existing Reel Job

    Creator->>UI: Enter Topic or Script + options
    UI->>API: Create/update project
    API->>Catalog: Validate config + generate storyboard
    Catalog-->>API: Storyboard + capability catalog
    API->>DB: Persist draft/storyboard
    API-->>UI: Storyboard ready
    Creator->>UI: Edit storyboard
    UI->>API: Update project
    API->>DB: Persist draft snapshot
    Creator->>UI: Approve storyboard
    UI->>API: Create immutable approved snapshot
    API->>DB: Persist approval snapshot
    API-->>UI: Approved

    Creator->>UI: Start approved job
    UI->>API: Create/run job
    API->>DB: Persist job/stages
    API->>Catalog: Run storyboard finalization/assets/audio/subtitles
    Catalog-->>API: Stage outputs or recoverable failure
    API->>DB: Persist stage state/events
    API-->>UI: SSE progress + snapshot fallback
    API->>Renderer: Compose/normalize MP4
    Renderer-->>API: Probe-valid MP4 or failure
    API->>DB: Persist export validation/artifacts
    API-->>UI: Preview/download/save ready
    Creator->>UI: Send to queue
    UI->>API: Re-bind account + validate
    API->>Reel: Create/delegate existing Reel Job
```

Storyboard edits that change content, duration, or scene count invalidate approval and require reapproval. Downstream-only changes regenerate affected stages; manual retry preserves completed stages and cancellation makes the job non-resumable.

### Persistence relationships

```mermaid
erDiagram
    AI_REEL_PROJECTS ||--o{ AI_REEL_PROJECT_SNAPSHOTS : has
    AI_REEL_PROJECTS ||--o{ AI_REEL_JOBS : creates
    AI_REEL_PROJECT_SNAPSHOTS ||--o{ AI_REEL_JOBS : approves
    AI_REEL_JOBS ||--o{ AI_REEL_JOB_STAGES : contains
    AI_REEL_JOBS ||--o{ AI_REEL_PROGRESS_EVENTS : emits
    AI_REEL_JOBS ||--o{ AI_REEL_POLICY_RESULTS : checks
    AI_REEL_PROJECTS ||--o{ AI_REEL_ARTIFACTS : owns
    AI_REEL_JOBS ||--o{ AI_REEL_ARTIFACTS : produces
    AI_REEL_JOB_STAGES ||--o{ AI_REEL_ARTIFACTS : produces
    AI_REEL_JOBS }o--o| EXISTING_REEL_JOB : hands_off

    AI_REEL_PROJECTS {
        uuid id PK
        uuid tenant_id
        uuid owner_id
        uuid account_id
        uuid brand_kit_id
        jsonb draft_configuration
        integer version
    }
    AI_REEL_PROJECT_SNAPSHOTS {
        uuid id PK
        uuid project_id FK
        jsonb payload
        string storyboard_hash
        string approval_state
    }
    AI_REEL_JOBS {
        uuid id PK
        uuid project_id FK
        uuid approved_snapshot_id FK
        string status
        string idempotency_key
    }
    AI_REEL_JOB_STAGES {
        uuid id PK
        uuid job_id FK
        string stage
        integer sequence
        string state
        integer attempt
        string redacted_error
    }
    AI_REEL_PROGRESS_EVENTS {
        uuid id PK
        uuid job_id FK
        integer sequence
        string stage
        string state
        integer progress
    }
    AI_REEL_POLICY_RESULTS {
        uuid id PK
        uuid job_id FK
        string area
        string status
        string code
        string action
    }
    AI_REEL_ARTIFACTS {
        uuid id PK
        uuid project_id FK
        uuid job_id FK
        uuid stage_id FK
        string kind
        string storage_reference
        string hash
    }
    EXISTING_REEL_JOB {
        uuid id PK
        string status
        string account_binding
    }
```

## Control-plane resources

Base `/api/v1/ai-reels`, versioned and separate from `/api/v1/carousels`.

- capability catalog and fixture discovery
- projects and snapshots
- approved snapshot creation
- jobs and stage snapshots
- job events (SSE with HTTP snapshot fallback)
- manual stage retry
- cancellation
- export/queue handoff

The API repeats catalog/configuration validation so the UI cannot bypass it. All project/job operations enforce tenant/user ownership, account compatibility, and account-compatible Brand Kit rules.

## Persistence

Use additive Flyway migrations; the next migration name requires branch/current-migration confirmation before implementation.

Recommended tables/entities:

- `ai_reel_projects`: owner/tenant, account binding, Brand Kit, draft/configuration, version, timestamps.
- `ai_reel_project_snapshots`: project, immutable approved/draft payload, catalog/provider/fixture versions, storyboard hash, approval state, timestamp.
- `ai_reel_jobs`: project and approved snapshot, account/Brand Kit context, status, idempotency key, timestamps.
- `ai_reel_job_stages`: job/stage sequence, state, attempt, input/output references, progress, redacted error, retryability, timestamps.
- `ai_reel_progress_events`: job sequence, stage/event, state/progress/redacted payload, timestamp.
- `ai_reel_policy_results`: check version, area/status/code/action, scope/snapshot/job, redacted details.
- `ai_reel_artifacts`: project/job/stage lineage, kind, storage reference, hash and media metadata.

Use tenant/project/job/status/stage indexes and `(job_id, sequence)` event ordering. Use optimistic project/snapshot versions and never silently merge concurrent writes.

## Approval and stage state

Project:

`DRAFT -> STORYBOARD_READY -> APPROVAL_REQUIRED -> APPROVED`

Job:

`CREATED -> RUNNING -> COMPLETED | PARTIAL_FAILED | POLICY_BLOCKED | CANCELLED | FAILED`

Stage:

`QUEUED -> RUNNING -> COMPLETED | FAILED | CANCELLED | BLOCKED`

MVP stages:

1. storyboard finalization
2. assets
3. narration (optional)
4. subtitles (optional)
5. composition
6. export validation

Storyboard content/duration/scene-count changes revoke approval and require reapproval. Downstream-only changes regenerate affected stages and preserve unrelated completed stages.

Manual retry only. A retry may create a new attempt for the failed retryable stage and invalidate/re-run dependent downstream stages. Cancellation preserves completed stage records and makes the job non-resumable. Interrupted/cancelled jobs require explicit start of a fresh approved run.

## Provider capability boundary

A versioned capability catalog is source of truth for:

- `TOPIC_TO_REEL` / `SCRIPT_TO_REEL`
- `EDUCATIONAL`
- 9:16/1080×1920
- duration, scene count, FPS, transitions, camera motion
- asset source and fallback precedence
- narration, subtitles, and music
- renderer/export constraints

MVP adapter registrations:

- deterministic local storyboard fixture adapter
- bundled image/deterministic background/HTML fixture adapter
- silent/bundled narration adapter
- local subtitle preset adapter
- silent/bundled licensed track adapter
- existing Reel composition adapter

TTS is exposed only if an authoritative deterministic local TTS adapter is registered. External providers and provider text/image-to-video routes are deferred.

Asset fallback is catalog-validated: bundled 9:16 image, deterministic background, then HTML scene. Selected source and fallback reason are recorded.

## Existing Reel integration

Composition uses existing `video-renderer`/storage/publishing capabilities:

- 9:16 and 1080×1920
- existing 3–8 scene and 3–60 second limits
- 23–60 FPS as exposed by the catalog/renderer
- H.264/AAC, yuv420p, 48 kHz stereo, faststart
- existing 50 MB and probe constraints
- existing concurrency/error behavior

The existing Reel storage/queue/publishing `Job` remains the queue authority. AI Reel export creates or delegates to that existing integration rather than overloading existing Carousel/AI payloads.

## Progress and durability

Persist stage state before dispatch. Durable events provide replay and SSE catch-up. `GET /jobs/{id}` is the authoritative snapshot/poll fallback. SSE progress is not inferred from elapsed time or fake percentages.

Use idempotency keys derived from approved snapshot/job/stage/attempt/input fingerprint. Stage executors use lease/heartbeat when recoverable dispatch is implemented.

## Policy

Pre-asset and pre-export policy checks cover moderation, music licensing, consent/rights, account, and Brand Kit compatibility.

- deterministic/local policy fixture adapters may provide MVP test behavior.
- inconclusive required checks produce `POLICY_REVIEW_REQUIRED` and block affected work.
- failed/blocked checks are editable/retryable and do not imply moderation/licensing/legal certification.
- real moderation/rights/licensing engines remain implementation decisions unless an authoritative adapter is registered.

## Security and redaction

- No credentials/raw provider authorization or secret-like configuration in project payloads, persistence, logs, events, or artifacts.
- Resolve server-side secrets only in adapter runtime.
- Every API response/event is tenant/user/account authorized and redacted.
- Download/preview may be available to the tenant owner without active account binding.
- Queue/publish requires valid re-bound account and compatible Brand Kit.

## Implementation sequence

1. persistence, authorization, conflict/version handling
2. capability catalog and deterministic fixtures
3. Studio route/storyboard approval
4. local media adapters
5. stage orchestration/retry/cancellation
6. existing renderer/storage/queue integration
7. policy adapters and release verification
