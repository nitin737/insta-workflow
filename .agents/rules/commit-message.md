---
trigger: model_decision
description: Template and rules for generating Git commit messages in the Source Control panel or via agents.
---

# Commit Message Template

Use Conventional Commits for all generated commit messages in this repository:

```text
<type>(<scope>): <short imperative summary>

<optional body: what changed and why, wrapped at 72 chars>

<optional footer: BREAKING CHANGE: ..., Closes #...>
```

## Rules

- **Header length:** Keep the first line at or under 72 characters.
- **Mood & casing:** Use lowercase imperative mood (e.g. `add`, `fix`, `update`, `remove`), with no trailing period.
- **Single-line default:** Omit the body for small, self-explanatory changes. Include concise bullet points only when explaining *why* or listing notable multi-file changes.
- **Breaking changes:** Add `!` after type/scope (e.g. `feat(insta-api)!: ...`) and/or a `BREAKING CHANGE:` footer.

## Allowed Types

- `feat`: New feature or capability
- `fix`: Bug fix
- `refactor`: Code change that neither fixes a bug nor adds a feature
- `perf`: Performance improvement
- `test`: Adding or updating tests
- `docs`: Documentation, specs, plans, or research updates
- `chore`: Maintenance, dependencies, epic closure, or tooling
- `ci`: CI/CD workflow changes (`.github/workflows/`)
- `build`: Build system or Docker configuration changes
- `style`: Formatting or lint-only changes (no logic change)

## Common Scopes (optional when repo-wide)

- Services: `auth-service`, `insta-api`, `resume-api`, `carousel-maker-ui`, `renderer`, `video-renderer`
- Infra / Docs: `docker`, `compose`, `supabase`, `docs`, `ci`, `bmad`
- Or an active epic/story slug (e.g. `story-4`, `epic-studio-parity-and-ai`)

## Examples

- `feat(carousel-maker-ui): add single-file ZIP and PDF export bundle`
- `fix(insta-api): baseline Flyway at v0 so V1 runs on shared DBs`
- `docs: add research brief for Mantine cleanup`
- `chore(epic-studio-parity-and-ai): close epic and sync closure docs`
