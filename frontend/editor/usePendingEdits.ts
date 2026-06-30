import { type Ref } from "vue";

import {
  cellsEqual,
  getCell,
  incrementStats,
  setCell,
  type BoardStats,
  type EditorBoard,
  type EditorCell,
} from "./boardModel.ts";
import { appendCellEdits, type CellEdit } from "./editJournal.ts";

type UsePendingEditsOptions = {
  board: Ref<EditorBoard>;
  isDirty: Ref<boolean>;
  boardStats: Ref<BoardStats>;
  isBackendBusy: Ref<boolean>;
  onFlushError: (error: unknown) => void;
};

// The optimistic edit buffer that sits between the brush and the IndexedDB journal. A paint mutates the board
// immediately and is recorded here, coalesced by cell; the batch is flushed to the journal off the paint path.
export function usePendingEdits(options: UsePendingEditsOptions) {
  const pendingEdits = new Map<string, CellEdit>();
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let flushPromise: Promise<void> = Promise.resolve();

  function applyCellEdit(x: number, y: number, cell: EditorCell): boolean {
    if (options.isBackendBusy.value) {
      return false;
    }

    const currentCell = getCell(options.board.value, x, y);
    if (cellsEqual(currentCell, cell)) {
      return false;
    }

    pendingEdits.set(cellEditKey(x, y), { x, y, cell });

    setCell(options.board.value, x, y, cell);
    options.isDirty.value = true;
    options.boardStats.value = incrementStats(options.boardStats.value, currentCell, cell);
    schedulePendingFlush();
    return true;
  }

  async function flushPendingEdits(): Promise<void> {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }

    // Snapshot the current batch, edits made during this flush remain pending.
    const batch = [...pendingEdits.values()];
    if (batch.length === 0) {
      await flushPromise;
      return;
    }
    // The idle timer, stroke completion, and Save can overlap, we queue their writes in order.
    const flush = flushPromise.then(async () => {
      await appendCellEdits(batch);
      for (const edit of batch) {
        const key = cellEditKey(edit.x, edit.y);
        // Do not delete a newer value written to the same cell during the flush.
        if (pendingEdits.get(key) === edit) {
          pendingEdits.delete(key);
        }
      }
    });
    flushPromise = flush.catch(() => undefined);

    try {
      await flush;
    } catch (error) {
      options.onFlushError(error);
      throw error;
    }
  }

  function schedulePendingFlush(): void {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
    }
    flushTimer = setTimeout(() => {
      void flushPendingEdits().catch(() => undefined);
    }, 250);
  }

  function discardPendingEdits(): void {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    pendingEdits.clear();
  }

  return {
    applyCellEdit,
    flushPendingEdits,
    discardPendingEdits,
  };
}

function cellEditKey(x: number, y: number): string {
  return `${x},${y}`;
}
