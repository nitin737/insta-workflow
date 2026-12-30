# AI Reel Studio MVP UX Contract

## Scope

This contract applies only to MVP `/#/ai-reel-studio`: Topic/Script creation, Educational storyboard review/edit/approval, deterministic local fixtures/providers, independent generation stages, normalized MP4 preview/download/save/reopen, and account-bound queue handoff.

Out of MVP UX:

- Prompt/Images creation modes
- Viral-style and Storytelling storyboard variants
- text-to-video and image-to-video routes
- voice cloning, dubbing, avatar/lip-sync
- social analytics, calendars, batch scheduling, or social publishing UI

## Navigation and shell

- Add one distinct route/nav entry for AI Reel Studio; preserve existing Classic, `/auto`, `/queue`, and Insights routes and account controls.
- Use the workspace route nav and Go-AI Tech Neon shell tokens in [DESIGN.md](../../carousel-maker-ui/DESIGN.md).
- Use [AI Reel Studio MVP Wireframe V2](ai-reel-studio-mvp-wireframe-v2.svg) as the primary visual reference: persistent project-flow rail, central work panel, contextual storyboard/approval preview, and bottom next-action/readiness region.
- [AI Reel Studio MVP Wireframe V1](ai-reel-studio-mvp-wireframe.svg) remains an alternate MVP overview. The broader-source original wireframe is reference-only and shall not expand MVP scope.
- Desktop: contextual rail plus main work panel. Mobile/tablet: stacked flow with horizontally scrollable steps and a sticky primary action that does not obscure content.

## Flow

1. **Create:** choose Topic or Script.
2. **Brief:** collect mode-specific source content and required Educational storyboard fields.
3. **Style:** show only capability-catalog values for assets, narration, subtitles, music, duration, aspect ratio, resolution, FPS, transitions, and scene count.
4. **Storyboard:** show hook, scene outline, estimated duration, and script summary; support supported scene reorder/add/remove/duration/narration/visual prompt edits and scene regeneration.
5. **Approval:** require explicit approval. Storyboard-affecting edits revoke approval; downstream-only setting changes preserve it.
6. **Generate:** show independent stage states and manual retry.
7. **Review & Export:** preview 9:16 output, download normalized MP4, save project, and hand off to queue.

## Capability and policy states

- Unsupported catalog values are disabled or unavailable with a reason; the UI shall not silently substitute.
- Unknown or unavailable provider capabilities are not selectable.
- Required policy failures block affected asset/export work and show code, remediation, and retry/reopen action.
- Inconclusive required checks show `POLICY_REVIEW_REQUIRED` and block affected work.
- TTS appears only when an authoritative deterministic local TTS adapter is configured; otherwise hide or disable it.

## Storyboard approval

- No expensive asset, voice, or composition action is enabled before approval.
- Approval stores an immutable approved snapshot and explicit approval version.
- Editing storyboard content, duration, or scene count revokes approval and requires reapproval.
- Brand Kit, narration, subtitle, or music changes do not revoke storyboard approval unless they change storyboard scene count/duration/content.
- A downstream change shows which stages will regenerate and preserves unrelated completed stages.

## Stage progress

Stages: storyboard finalization, assets, narration, subtitles, composition, export validation. Optional narration/subtitles/music stages follow catalog support.

- States: pending/running/completed/failed/cancelled/blocked.
- Failed stages show redacted actionable error and a **Retry stage** action only for retryable failures.
- Retry manual; no automatic retry in MVP.
- Cancellation cancels pending/running work and requires a fresh approved run.
- Reopen restores state but never automatically resumes interrupted/cancelled jobs.

## Save, account, and queue

- Draft autosave plus explicit save snapshot before approval.
- Concurrent write conflict requires reload; never merge or last-write-win.
- Reopening preserves tenant-visible projects across account switches.
- Preview/download requires no active account binding.
- Queue/publish handoff requires re-binding to a valid account and account-compatible Brand Kit.
- Account/Brand Kit changes are explicit and show affected downstream stages.

## States and accessibility

- Empty/loading/populated/validation/provider-unavailable/approval-required/policy-blocked/stage-failed/save-conflict/offline/no-MP4 states.
- Semantic headings and live regions; focus moves to step heading/panel.
- Keyboard-operable mode cards, reorder, upload, dialogs, and approval.
- Reorder drag is supplementary to up/down and menu alternatives.
- Inline errors use text and `aria-describedby`, not color alone.
- 44px touch targets, visible focus, non-color status cues, 320px minimum layout support.
- Respect `prefers-reduced-motion`.

## MVP acceptance checks

1. Topic and Script enter mode-specific briefs.
2. Unsupported catalog values cannot be selected or sent.
3. No expensive stage starts before approval.
4. Storyboard-affecting edits revoke approval.
5. Completed stages survive manual failed-stage retry.
6. Cancel/interruption restore only project state and require a fresh run.
7. Preview/download work without active account binding.
8. Queue handoff requires valid account re-binding.
9. Existing `/auto`, `/queue`, and repurpose flows remain unchanged.
10. Mobile and keyboard flows have no clipped primary action or drag-only operation.
