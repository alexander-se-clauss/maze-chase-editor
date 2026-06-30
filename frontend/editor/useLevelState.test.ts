import { beforeEach, describe, expect, mock, test } from "bun:test";
import { ref } from "vue";

import {
  EditorCell,
  createWallBoard,
  getCell,
  serializeEditorBoard,
  type EditorBoard,
} from "./boardModel.ts";
import type { ActiveDraft, CellEdit } from "./editJournal.ts";
import type { LevelResponse } from "./levelApi.ts";

class MockLevelApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.status = status;
  }
}

let activeDraft: ActiveDraft | null = null;
let serverLevel: LevelResponse;
let clearDraftCalls = 0;
let updateCalls: Array<{ id: string; baseVersion: number; ascii2d: string }> = [];
let updateLevelResult: () => Promise<LevelResponse>;
let appendGate: Promise<void> | null = null;
let onAppendStarted: (() => void) | null = null;
let operationOrder: string[] = [];

mock.module("./editJournal.ts", () => ({
  appendCellEdits: async (batch: CellEdit[]) => {
    operationOrder.push("draft:start");
    onAppendStarted?.();
    await appendGate;
    if (activeDraft === null) {
      throw new Error("No active draft");
    }
    const edits = new Map(activeDraft.edits.map((edit) => [editKey(edit), edit]));
    for (const edit of batch) {
      edits.set(editKey(edit), edit);
    }
    activeDraft = { ...activeDraft, edits: [...edits.values()] };
    operationOrder.push("draft:complete");
    return activeDraft;
  },
  loadActiveDraft: async () => activeDraft,
  replaceActiveDraft: async (input: DraftInput) => {
    if (input.edits === undefined) {
      clearDraftCalls += 1;
    }
    return replaceDraft(input);
  },
}));

mock.module("./levelApi.ts", () => ({
  LevelApiError: MockLevelApiError,
  createLevel: async (ascii2d: string) => ({ id: "created", version: 1, ascii2d }),
  generateLevel: async () => {
    throw new Error("Not used by these tests");
  },
  listLevels: async () => ["level-1"],
  loadLevel: async () => serverLevel,
  updateLevel: async (id: string, baseVersion: number, ascii2d: string) => {
    operationOrder.push("backend");
    updateCalls.push({ id, baseVersion, ascii2d });
    return await updateLevelResult();
  },
}));

const { useLevelState } = await import("./useLevelState.ts");

describe("level recovery and save reconciliation", () => {
  beforeEach(() => {
    const baseAscii2d = boardAscii(EditorCell.Wall, EditorCell.Wall);
    activeDraft = makeDraft(baseAscii2d, [
      { x: 0, y: 0, cell: EditorCell.Pellet },
    ]);
    serverLevel = { id: "level-1", version: 1, ascii2d: baseAscii2d };
    clearDraftCalls = 0;
    updateCalls = [];
    appendGate = null;
    onAppendStarted = null;
    operationOrder = [];
    updateLevelResult = async () => ({
      id: "level-1",
      version: 2,
      ascii2d: boardAscii(EditorCell.Pellet, EditorCell.Wall),
    });
  });

  test("replays pending draft edits when the server version is unchanged", async () => {
    const state = createState();

    await state.initializeEditor();

    expect(state.currentLevelId.value).toBe("level-1");
    expect(state.currentVersion.value).toBe(1);
    expect(state.isDirty.value).toBe(true);
    expect(getCell(state.board.value, 0, 0)).toBe(EditorCell.Pellet);
    expect(activeDraft?.edits).toEqual([{ x: 0, y: 0, cell: EditorCell.Pellet }]);
  });

  test("takes a newer backend version on reload and reports discarded edits", async () => {
    serverLevel = {
      id: "level-1",
      version: 2,
      ascii2d: boardAscii(EditorCell.Wall, EditorCell.PowerPellet),
    };
    const state = createState();

    await state.initializeEditor();

    expect(state.currentVersion.value).toBe(2);
    expect(state.isDirty.value).toBe(false);
    expect(getCell(state.board.value, 0, 0)).toBe(EditorCell.Wall);
    expect(getCell(state.board.value, 1, 0)).toBe(EditorCell.PowerPellet);
    expect(activeDraft?.version).toBe(2);
    expect(activeDraft?.edits).toEqual([]);
    expect(clearDraftCalls).toBe(1);
    expect(state.backendError.value).toBe("Backend version 2 was loaded. Your unsaved local edits were discarded.");
  });

  test("clears draft edits after a successful save", async () => {
    const state = createState();
    await state.initializeEditor();
    const viewportResetsBeforeSave = state.viewportResetCount();

    await state.saveLevel();

    expect(updateCalls).toEqual([{
      id: "level-1",
      baseVersion: 1,
      ascii2d: boardAscii(EditorCell.Pellet, EditorCell.Wall),
    }]);
    expect(clearDraftCalls).toBe(1);
    expect(activeDraft?.version).toBe(2);
    expect(activeDraft?.edits).toEqual([]);
    expect(state.currentVersion.value).toBe(2);
    expect(state.isDirty.value).toBe(false);
    expect(state.viewportResetCount()).toBe(viewportResetsBeforeSave);
  });

  test("flushes an in-memory edit before starting the backend save", async () => {
    const baseAscii2d = boardAscii(EditorCell.Wall, EditorCell.Wall);
    activeDraft = makeDraft(baseAscii2d, []);
    const state = createState();
    await state.initializeEditor();
    clearDraftCalls = 0;
    operationOrder = [];

    let releaseAppend!: () => void;
    appendGate = new Promise<void>((resolve) => {
      releaseAppend = resolve;
    });
    const appendStarted = new Promise<void>((resolve) => {
      onAppendStarted = resolve;
    });

    expect(state.applyCellEdit(0, 0, EditorCell.Pellet)).toBe(true);
    const save = state.saveLevel();
    await appendStarted;

    expect(updateCalls).toEqual([]);
    expect(operationOrder).toEqual(["draft:start"]);

    releaseAppend();
    await save;

    expect(operationOrder).toEqual(["draft:start", "draft:complete", "backend"]);
    expect(updateCalls).toEqual([{
      id: "level-1",
      baseVersion: 1,
      ascii2d: boardAscii(EditorCell.Pellet, EditorCell.Wall),
    }]);
    expect(clearDraftCalls).toBe(1);
    expect(activeDraft?.edits).toEqual([]);
  });

  test("takes the backend version and reports discarded edits after a 409", async () => {
    const state = createState();
    await state.initializeEditor();
    serverLevel = {
      id: "level-1",
      version: 2,
      ascii2d: boardAscii(EditorCell.Wall, EditorCell.PowerPellet),
    };
    updateLevelResult = async () => {
      throw new MockLevelApiError("Version conflict", 409);
    };

    await state.saveLevel();

    expect(state.currentVersion.value).toBe(2);
    expect(state.isDirty.value).toBe(false);
    expect(getCell(state.board.value, 0, 0)).toBe(EditorCell.Wall);
    expect(getCell(state.board.value, 1, 0)).toBe(EditorCell.PowerPellet);
    expect(activeDraft?.version).toBe(2);
    expect(activeDraft?.edits).toEqual([]);
    expect(clearDraftCalls).toBe(1);
    expect(state.backendError.value).toBe("Version conflict. Backend version 2 was loaded. Your unsaved local edits were discarded.");
  });
});

type DraftInput = {
  levelId: string | null;
  version: number | null;
  baseAscii2d: string;
  edits?: CellEdit[];
};

function createState() {
  const board = ref<EditorBoard>(createWallBoard(1, 1));
  let viewportResets = 0;
  const levels = useLevelState({
    board,
    requestDraw: () => undefined,
    resetViewportForBoard: () => {
      viewportResets += 1;
    },
  });
  return {
    ...levels,
    board,
    viewportResetCount: () => viewportResets,
  };
}

function makeDraft(baseAscii2d: string, edits: CellEdit[]): ActiveDraft {
  return {
    key: "active",
    levelId: "level-1",
    version: 1,
    baseAscii2d,
    edits,
  };
}

function replaceDraft(input: DraftInput): ActiveDraft {
  activeDraft = {
    key: "active",
    levelId: input.levelId,
    version: input.version,
    baseAscii2d: input.baseAscii2d,
    edits: input.edits ?? [],
  };
  return activeDraft;
}

function boardAscii(...cells: EditorCell[]): string {
  return serializeEditorBoard({
    width: cells.length,
    height: 1,
    cells: Uint8Array.from(cells),
  });
}

function editKey(edit: CellEdit): string {
  return `${edit.x},${edit.y}`;
}
