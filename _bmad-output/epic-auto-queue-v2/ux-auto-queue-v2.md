# Daily Auto-Queue v2 — UX & Interaction Contract

**Owner:** Sally (`bmad-agent-ux-designer`)
**Epic:** [epic-auto-queue-v2.md](epic-auto-queue-v2.md)
**Design System:** [carousel-maker-ui/DESIGN.md](../../carousel-maker-ui/DESIGN.md)

---

## 1. Information Architecture (Flattened)

```text
Top Route Nav:  Classic Studio (/) | Auto-Generate (/auto) | Auto-Queue (/auto-queue) | Publish Queue (/queue) | Insights (/insights) | [Accounts ●]
                                                                │
   URL state: /auto-queue?tab=inbox|backlog|schedule&layout=desk|grid&account=ALL|<id>&slot=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD
                                                                │
   Legacy redirect: /auto?tab=auto-queue  ──►  /auto-queue  (preserves extra query params if present)
```

- Removing the nested `Manual Generator | Daily Auto-Queue` switch cuts one full click-layer from daily triage.
- If a user visits `/auto?tab=auto-queue`, redirect immediately with `replace: true`. Keep `Manual Generator` clean on `/auto` (optional one-line link: `"Manage daily schedule in Auto-Queue →"`).

## 2. Visual & Token Contract (`DESIGN.md` Parity)

- **Consume `src/index.css` shell & status tokens** (`--color-primary`, `--color-secondary`, `--color-tertiary`, `--color-shell-*`, `--color-status-*`) instead of duplicating raw hex values in a private `--aq-*` palette.
- **Derived `Scheduled` status badge clarity:** Whenever a slot's job has `status === 'APPROVED'` and `scheduledAt != null`:
  - Compact pill label: **`APPROVED · Scheduled*`** (or `APPROVED` pill + subtle purple `Scheduled*` tag when tight on narrow grid cells).
  - Tooltip & review pane note: *"Derived: raw status is `APPROVED` with `scheduledAt` set."*
- **Timezone honesty:** Every displayed time uses **that account schedule's `timezone` short label** (e.g., `IST`, `EST`, `UTC`), never hardcoded `"IST"`. When the browser's timezone differs from the schedule's timezone, show a secondary muted local clock (`your time: …`).
- **Accessibility & keyboard contract:**
  - All overlays (`GridDrawer`, `MobileReviewSheet`, `InventPreviewModal`) share `useDialogFocus` (`role="dialog"`, `aria-modal="true"`, `Tab` trap, `Escape` close, restore focus to trigger).
  - `BroadcastGrid` supports `J`/`K`/`ArrowDown`/`ArrowUp` (move focus across slot cards), `Enter` (open drawer), `A` (approve focused `COMPLETED` slot), and `Escape` (close drawer).
  - Touch targets `>= 44px` at `<= 900px` / `390×844` viewport.
  - Honor `@media (prefers-reduced-motion: reduce)` globally.

## 3. Target Component Decomposition (from `AutoQueuePanel.tsx` monolith)

```text
carousel-maker-ui/src/
  pages/AutoQueuePage.tsx                 # Route shell, URL query-param sync, sub-tabs
  components/auto-queue/
    AutoQueueToolbar.tsx                  # Layout toggle, window Prev/Today/Next, account filter, Refresh, Trigger
    StockStrip.tsx                        # Pending stock pills + Invent quick action
    InboxFiltersBar.tsx                   # Status chips, format select, search, Batch Actions bar
    ReviewDesk.tsx                        # Day-grouped list + sticky SlotReviewPane
    BroadcastGrid.tsx                     # Multi-account matrix + keyboard focus + empty-cell trigger
    SlotReviewPane.tsx                    # Shared review content + footer (desktop pane, grid drawer, mobile sheet)
    TopicBacklogTab.tsx                   # Bulk add, inline edit, priority reorder, filter bar
    InventTopicsPreviewModal.tsx          # persist: false checklist + inline edit + confirm save
    ScheduleEditorTab.tsx                 # Account pills, dirty-safe toggle, IANA timezone select, time chips, rotation
  hooks/useAutoQueueController.ts         # TanStack queries, dirty-state guard, quota countdown, action mutations
  styles/auto-queue.css                   # Slim layout CSS consuming DESIGN.md / src/index.css tokens
```

## 4. Key Screen States & Edge Cases

| Surface | Populated | Empty | Loading | Error / Edge Case |
| --- | --- | --- | --- | --- |
| **Review Inbox** | Day-grouped slots (Desk) or matrix (Grid) + KPI row + batch bar. | Step 1: no accounts → `Manage Accounts`. Step 2: no schedule → `Configure Schedule`. Filtered empty → `Clear filters`. Window empty → `All caught up` + next night-before run time. | Skeleton shimmer cards matching layout height (no spinner-only jump). | Unreachable API → non-blocking inline banner keeping last cached view visible. Gemini 429 → countdown badge disables AI buttons with `Retry in Xm Ys`. |
| **Slot Review Pane & Mobile Sheet** | Slide scrubber, topic, caption/hashtags copy, pre-publish lint chips (`publishLinter.ts`), `Reopen in Studio`, `Repurpose…`, `Regenerate`, `Skip` (inline confirm), `Approve`. | No linked job → clear `NO PREVIEW` card with `Invent Topic & Generate` / `Regenerate`. | `IN_FLIGHT` skeleton + `"Smart 10s poll active"` badge. | `APPROVED`/`PUBLISHING`/`PUBLISHED` slot disables `Skip`/`Regenerate` with tooltip explaining why (`409` invariant guard also enforced server-side). Overdue `COMPLETED` shows amber warning + `Approve & Publish Now`. |
| **Broadcast Grid** | Sticky column heads showing `@handle`, health dot, `ON/PAUSED`, `generateAtTime` + zone short label, cursor step. | Past-date empty rows collapsed by default behind a `"Show past empty slots"` toggle. | Matrix shimmer cells. | Multiple schedules with different `generateAtTime` → corner says `"Per-account runs"` instead of `"Night-before @ 20:00"`. |
| **Topic Backlog** | Editable rows with inline edit (save/cancel), ↑/↓ priority buttons (`sortOrder`), status badge, restore/delete (inline confirm). | Filtered empty shows `Clear filter`; empty backlog notes non-repo slots alert loudly. | Shimmer rows. | Inline validation prevents saving blank topic or out-of-range slide count (`3–10`). Insights failure silently hides recommendation badge (never blocks backlog). |
| **Invent Topics Preview Modal** | Checkboxes (all pre-checked), editable topic inputs, format/pillar/tone summary, `Save N Selected Topics` / `Regenerate` / `Cancel`. | API returned 0 unique suggestions → inline notice with `Try again`. | Disabled buttons + spinner inside modal. | `429` quota shows countdown + keeps modal open so user doesn't lose context. Closing modal discards unconfirmed suggestions (nothing saved). |
| **Schedule Editor** | Account health pills, dirty-safe `Enabled` toggle, searchable IANA dropdown + live UTC preview, time-chip input (`09:00 ×`, `18:00 ×`, `+ Add`), rotation rows with stable client IDs + Insights winning-pillar chip. | No account → `Manage Accounts` CTA. | Skeleton form. | Toggle `PATCH /enabled` only updates the baseline `enabled` boolean — never resets unsaved edits in other fields. Unsaved-change guard prompts inline before switching tab or account. |

## 5. Batch Triage Rules
- **`Approve Ready (N)`**: Appears when `N >= 2` non-overdue `COMPLETED` slots match current filters. Clicking opens an inline confirmation strip (`"Approve N scheduled slots? Overdue, error, and already-approved slots are excluded."`). Runs sequentially or bounded-concurrency, shows progress `X / N`, and summarizes any failures per slot handle/time without rolling back successful approvals.
- **`Retry Failed (N)`**: Appears when `N >= 1` failed slots (`ERROR` or `FAILED`/`PUBLISH_FAILED` job) match current filters. Re-queues via `regenerateAutoQueueSlot` and reports per-slot results.
