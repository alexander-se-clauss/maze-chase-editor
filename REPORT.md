# Maze Chase Editor Report

## Technical Decisions

### Architecture

The editor uses the existing Vue, TypeScript, Bun, FastAPI, and game engine code.

- `App.vue` connects the components and composables, while dialogs own their form state.
- `boardModel.ts` owns the typed cell array and `ascii2d` conversion.
- `canvasRenderer.ts` draws visible cells, and `useCanvasController.ts` handles painting and the viewport.
- `usePendingEdits.ts` applies and coalesces edits, while `editJournal.ts` stores the IndexedDB recovery draft.
- `useLevelState.ts` coordinates loading, saving, recovery, and backend versions.

### Data and Performance

The board is a row-major `Uint8Array`, so a 1000x1000 board uses about 1 MB for its cells and does not require deep Vue reactivity. Painting changes the array directly, updates counts, and requests a canvas frame. Rendering calculates visible bounds and visits only cells inside the viewport.

The engine parser validates imported `ascii2d`. Its serializer only preserves walls, so the editor has a serializer for every editable cell. A round-trip test parses editor output with the engine parser to ensure both formats remain compatible.

### Persistence and Reconciliation

The backend is the authority for committed state. Saves send the full board with `base_version`; a stale version receives `409`. Unsaved work is an IndexedDB draft containing a base board and coalesced per-cell set operations. Replaying a set operation is idempotent by design.

Painting updates memory first. Edits flush after 250 ms of idle time, at the end of a stroke, before save, and when the page is hidden. An abrupt process death can lose the latest edits until their IndexedDB transaction completes. Writing every edited cell synchronously would reduce that window but would make large-board painting less responsive.

A continuous stroke normally produces one draft write rather than one write per cell; pausing can trigger an earlier idle flush. After 10,000 different cells have been edited, another write still contains the base and those 10,000 edits. This stays outside the paint path, but a larger editor could append batches separately or periodically compact the draft.

On reload, a backend-backed draft fetches the backend level first, while a new unsaved level restores locally. Matching versions replay local edits. If the backend version changed, or save returns `409`, the editor loads the backend board, clears stale edits, and tells the user. Replacing dirty work requires an explicit discard action in the existing dialog.

## What I Read and Did Not Change

I read the game engine for cells, parsing, movement, and directions; the game frontend for Vue and canvas conventions; the backend for ids, versions, errors, and its stale-save version check; and the generator for topology and size limits.

I did not change game mechanics, the backend API, backend storage, or the two-character `ascii2d` format. The backend's in-memory store already has a durability TODO, so I left that as a backend concern.

## AI Usage

I used Claude for planning, a step-by-step implementation plan for Codex, and code review. I recorded decisions, completed steps, challenges, and deviations in that plan. I used Codex to inspect the repository, implement changes, and run tests, builds, and type checks. An early pass put too much logic in `App.vue`, so I directed the current separation of responsibilities.

AI first made every edit wait for a large IndexedDB write before rendering. That protected each edit immediately but made the brush lag on large boards. I changed it to an optimistic memory update with coalesced writes after idle time or stroke completion.

AI also added a safeguard that rebuilt a missing draft base before each flush. The editor already creates or loads the draft before enabling editing, so this duplicated an existing guarantee and coupled the edit buffer to ids, versions, and serialization. I removed it and kept the visible persistence error if that guarantee breaks.

## Follow-up

**Undo and redo.** Store per-stroke batches with old and new values. Undo must persist the resulting board state in the recovery draft; the open question is whether the history itself should also survive reloads.

**Conflict review.** Preserve stale edits temporarily so the user can compare them with the backend board and recover selected changes.

**Advanced editing tools.** Add lines, rectangles, flood fill, selection, copy/paste, and symmetry while producing the same per-cell operations.

**Constraint-aware editing.** Warn about unreachable shapes or restrict fills using rules shared with the engine and generator.
