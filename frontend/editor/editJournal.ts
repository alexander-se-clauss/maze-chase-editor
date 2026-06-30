import { EditorCell } from "./boardModel.ts";

const DATABASE_NAME = "maze-chase-editor";
const DATABASE_VERSION = 1;
const DRAFT_STORE = "drafts";
const ACTIVE_DRAFT_KEY = "active";

export type CellEdit = {
  x: number;
  y: number;
  cell: EditorCell;
};

export type ActiveDraft = {
  key: typeof ACTIVE_DRAFT_KEY;
  levelId: string | null;
  version: number | null;
  baseAscii2d: string;
  edits: CellEdit[];
};

let databasePromise: Promise<IDBDatabase> | null = null;
// Keep each load-merge-write sequence atomic relative to other draft writes.
let writeQueue: Promise<unknown> = Promise.resolve();

export async function loadActiveDraft(): Promise<ActiveDraft | null> {
  const database = await openDatabase();
  return await new Promise((resolve, reject) => {
    const transaction = database.transaction(DRAFT_STORE, "readonly");
    const store = transaction.objectStore(DRAFT_STORE);
    const request = store.get(ACTIVE_DRAFT_KEY);

    request.addEventListener("success", () => {
      const result = (request.result as ActiveDraft | undefined) ?? null;
      resolve(result === null ? null : normalizeDraft(result));
    });
    request.addEventListener("error", () => reject(request.error));
  });
}

export async function replaceActiveDraft(input: {
  levelId: string | null;
  version: number | null;
  baseAscii2d: string;
  edits?: CellEdit[];
}): Promise<ActiveDraft> {
  return await enqueueWrite(async () => {
    const draft: ActiveDraft = {
      key: ACTIVE_DRAFT_KEY,
      levelId: input.levelId,
      version: input.version,
      baseAscii2d: input.baseAscii2d,
      edits: input.edits ?? [],
    };
    await putDraft(draft);
    return draft;
  });
}

export async function appendCellEdits(batch: CellEdit[]): Promise<ActiveDraft> {
  return await enqueueWrite(async () => {
    const draft = await loadActiveDraft();
    if (draft === null) {
      throw new Error("No active draft is available for editing");
    }

    // Rebuild the overlay with last-write-wins semantics for each coordinate.
    const editsByCell = new Map<string, CellEdit>();
    for (const edit of draft.edits) {
      editsByCell.set(cellEditKey(edit), edit);
    }
    for (const edit of batch) {
      const normalizedEdit = normalizeEdit(edit);
      editsByCell.set(cellEditKey(normalizedEdit), normalizedEdit);
    }

    const nextDraft: ActiveDraft = {
      key: ACTIVE_DRAFT_KEY,
      levelId: draft.levelId,
      version: draft.version,
      baseAscii2d: draft.baseAscii2d,
      edits: [...editsByCell.values()],
    };
    await putDraft(nextDraft);
    return nextDraft;
  });
}

function enqueueWrite<T>(operation: () => Promise<T>): Promise<T> {
  // Run after either outcome so one failed write does not permanently block the queue.
  const nextWrite = writeQueue.then(operation, operation);
  writeQueue = nextWrite.catch(() => undefined);
  return nextWrite;
}

async function putDraft(draft: ActiveDraft): Promise<void> {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(DRAFT_STORE, "readwrite");
    const store = transaction.objectStore(DRAFT_STORE);
    store.put(draft);

    transaction.addEventListener("complete", () => resolve());
    transaction.addEventListener("error", () => reject(transaction.error));
    transaction.addEventListener("abort", () => reject(transaction.error));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  databasePromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.addEventListener("upgradeneeded", () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(DRAFT_STORE)) {
        database.createObjectStore(DRAFT_STORE, { keyPath: "key" });
      }
    });

    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error));
  });

  return databasePromise;
}

function normalizeDraft(draft: ActiveDraft): ActiveDraft {
  return {
    key: ACTIVE_DRAFT_KEY,
    levelId: draft.levelId,
    version: draft.version,
    baseAscii2d: draft.baseAscii2d,
    edits: draft.edits.map(normalizeEdit),
  };
}

function normalizeEdit(edit: CellEdit): CellEdit {
  return {
    x: edit.x,
    y: edit.y,
    cell: normalizeCell(edit.cell),
  };
}

function cellEditKey(edit: CellEdit): string {
  return `${edit.x},${edit.y}`;
}

function normalizeCell(cell: unknown): EditorCell {
  if (
    typeof cell === "number" &&
    Number.isInteger(cell) &&
    cell >= EditorCell.Empty &&
    cell <= EditorCell.GhostLeft
  ) {
    return cell;
  }

  throw new Error("Local draft contains an invalid cell edit");
}
