import {computed, ref, type Ref} from "vue";

import {
    type BoardStats,
    countBoardStats,
    createWallBoard,
    type EditorBoard,
    parseEditorBoard,
    serializeEditorBoard,
    setCell,
} from "./boardModel.ts";
import {type ActiveDraft, type CellEdit, loadActiveDraft, replaceActiveDraft,} from "./editJournal.ts";
import {
    createLevel,
    generateLevel,
    LevelApiError,
    type LevelResponse,
    listLevels,
    loadLevel,
    updateLevel,
} from "./levelApi.ts";
import {usePendingEdits} from "./usePendingEdits.ts";

type UseLevelStateOptions = {
  board: Ref<EditorBoard>;
  requestDraw: () => void;
  resetViewportForBoard: () => void;
};

export function useLevelState({ board, requestDraw, resetViewportForBoard}: UseLevelStateOptions) {
  const levelIds = ref<string[]>([]);
  const selectedLevelId = ref("classic");
  const currentLevelId = ref<string | null>(null);
  const currentVersion = ref<number | null>(null);
  const hasActiveBoard = ref(false);
  const isDirty = ref(false);
  const isBackendBusy = ref(false);
  const loadingMessage = ref("Loading...");
  const backendError = ref<string | null>(null);
  const boardStats = ref<BoardStats>(countBoardStats(board.value));

  const editBuffer = usePendingEdits({
    board,
    isDirty,
    boardStats,
    isBackendBusy,
    onFlushError: (error) => {
      backendError.value = errorMessage(error, "Could not store local changes for recovery");
    },
  });

  const levelLabel = computed(() => currentLevelId.value ?? "Unsaved level");
  const versionLabel = computed(() => (currentVersion.value === null ? "-" : String(currentVersion.value)));
  const saveDisabled = computed(() => (isBackendBusy.value || !isDirty.value));

  async function refreshLevels(): Promise<void> {
    isBackendBusy.value = true;
    backendError.value = null;
    loadingMessage.value = "Loading levels...";

    try {
      levelIds.value = await listLevels();
      if (levelIds.value.includes("classic")) {
        selectedLevelId.value = "classic";
      } else if (levelIds.value[0] !== undefined) {
        selectedLevelId.value = levelIds.value[0];
      }
    } catch (error) {
      backendError.value = errorMessage(error, "Could not load levels");
    } finally {
      isBackendBusy.value = false;
    }
  }

  async function initializeEditor(): Promise<void> {
    await refreshLevels();
    isBackendBusy.value = true;
    loadingMessage.value = "Restoring editor...";

    let draft: ActiveDraft | null = null;

    try {
      draft = await loadActiveDraft();
    } catch (error) {
      backendError.value = errorMessage(error, "Could not restore local changes");
      isBackendBusy.value = false;
      return;
    }
    if (draft === null) {
      isBackendBusy.value = false;
      return;
    }

    if (draft.levelId === null) {
      // Local-only levels have no authoritative backend copy to verify.
      await restoreStoredDraft(draft, false);
      isBackendBusy.value = false;
      return;
    }

    let authoritative: LevelResponse;
    loadingMessage.value = `Loading ${draft.levelId}...`;

    try {
      authoritative = await loadLevel(draft.levelId);
      backendError.value = null;
    } catch (error) {
      // Backend storage resets on restart, while the browser draft survives.
      if (error instanceof LevelApiError && error.status === 404) {
        await restoreStoredDraft(draft, true);
        backendError.value = `${error.message}. Your local work was restored as an unsaved level.`;
      } else {
        await restoreStoredDraft(draft, false);
        backendError.value = errorMessage(error, "Could not verify the saved level with the backend");
      }
      isBackendBusy.value = false;
      return;
    }

    if (draft.edits.length === 0) {
      try {
        await adoptBackendLevel(authoritative, "Stored backend level is not valid ascii2d");
        selectedLevelId.value = authoritative.id;
      } catch (error) {
        backendError.value = errorMessage(error, "Could not restore the saved level");
      }
      isBackendBusy.value = false;
      return;
    }

    if (authoritative.version !== draft.version) {
      try {
        await adoptBackendLevel(authoritative, "Newer backend level is not valid ascii2d");
        selectedLevelId.value = authoritative.id;
        backendError.value = discardedEditsMessage(authoritative.version);
      } catch (error) {
        backendError.value = errorMessage(error, "Could not load the newer backend version");
      }
      isBackendBusy.value = false;
      return;
    }

    try {
      await stageAuthoritativeWithPendingEdits(authoritative, draft.edits);
    } catch (error) {
      backendError.value = errorMessage(error, "Could not restore local changes");
    }
    isBackendBusy.value = false;
  }

  async function loadSelectedLevel(): Promise<boolean> {
    if (selectedLevelId.value.length === 0) {
      return false;
    }

    return await loadLevelById(selectedLevelId.value);
  }

  async function loadLevelById(id: string): Promise<boolean> {
    isBackendBusy.value = true;
    backendError.value = null;
    loadingMessage.value = `Loading ${id}...`;

    try {
      await adoptBackendLevel(await loadLevel(id), `Loaded level ${id} is not valid ascii2d`);
      selectedLevelId.value = id;
      return true;
    } catch (error) {
      backendError.value = errorMessage(error, `Could not load ${id}`);
      return false;
    } finally {
      isBackendBusy.value = false;
    }
  }

  async function saveLevel(): Promise<void> {
    isBackendBusy.value = true;
    backendError.value = null;
    loadingMessage.value = "Saving...";

    try {
      // Give Vue a render turn before serializing a potentially million-cell board.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      await editBuffer.flushPendingEdits();
      const ascii2d = serializeEditorBoard(board.value);
      const saved = currentLevelId.value === null || currentVersion.value === null
        ? await createLevel(ascii2d)
        : await updateLevel(currentLevelId.value, currentVersion.value, ascii2d);
      await adoptBackendLevel(saved, "Saved level response is not valid ascii2d", false);
      selectedLevelId.value = saved.id;
      await refreshLevelsAfterSave(saved.id);
    } catch (error) {
      await handleSaveError(error);
    } finally {
      isBackendBusy.value = false;
    }
  }

  async function createLocalLevel(width: number, height: number): Promise<boolean> {
    if (!isValidBoardDimension(width) || !isValidBoardDimension(height)) {
      backendError.value = "New board size must be between 15 and 1000 cells";
      return false;
    }

    isBackendBusy.value = true;
    backendError.value = null;
    loadingMessage.value = "Creating level...";

    try {
      await adoptLocalBoard(createWallBoard(width, height));
      return true;
    } catch (error) {
      backendError.value = errorMessage(error, "Could not create the local level");
      return false;
    } finally {
      isBackendBusy.value = false;
    }
  }

  async function generateLocalLevel(seed: number, size: number): Promise<boolean> {
    if (!Number.isInteger(seed) || !Number.isInteger(size) || size < 15 || size > 1000) {
      backendError.value = "Generator size must be between 15 and 1000 cells";
      return false;
    }

    isBackendBusy.value = true;
    backendError.value = null;
    loadingMessage.value = "Generating level...";
    try {
      const generated = await generateLevel(seed, size);
      const nextBoard = parseBoardOrThrow(generated.ascii2d, "Generated level is not valid ascii2d",);
      await adoptLocalBoard(nextBoard);
      return true;
    } catch (error) {
      backendError.value = errorMessage(error, "Generation failed");
      return false;
    } finally {
      isBackendBusy.value = false;
    }
  }

  async function adoptLocalBoard(nextBoard: EditorBoard): Promise<void> {
    editBuffer.discardPendingEdits();
    await replaceActiveDraft({
      levelId: null,
      version: null,
      baseAscii2d: serializeEditorBoard(nextBoard),
    });

    board.value = nextBoard;
    currentLevelId.value = null;
    currentVersion.value = null;
    hasActiveBoard.value = true;
    isDirty.value = true;
    boardStats.value = countBoardStats(board.value);
    resetViewportForBoard();
  }

  async function adoptBackendLevel(level: { id: string; version: number; ascii2d: string; }, parseContext: string, resetViewport = true): Promise<void> {
    editBuffer.discardPendingEdits();
    board.value = parseBoardOrThrow(level.ascii2d, parseContext);
    currentLevelId.value = level.id;
    currentVersion.value = level.version;
    hasActiveBoard.value = true;
    isDirty.value = false;
    boardStats.value = countBoardStats(board.value);
    await replaceActiveDraft({
      levelId: level.id,
      version: level.version,
      baseAscii2d: serializeEditorBoard(board.value),
    });
    if (resetViewport) {
      resetViewportForBoard();
    }
    requestDraw();
  }

  async function refreshLevelsAfterSave(savedId: string): Promise<void> {
    try {
      levelIds.value = await listLevels();
      selectedLevelId.value = savedId;
    } catch (error) {
      if (!levelIds.value.includes(savedId)) {
        levelIds.value = [...levelIds.value, savedId];
      }
      backendError.value = (
        `Level ${savedId} was saved, but the level list could not be refreshed: ` +
        errorMessage(error)
      );
    }
  }

  async function handleSaveError(error: unknown): Promise<void> {
    if (error instanceof LevelApiError && error.status === 409 && currentLevelId.value !== null) {
      loadingMessage.value = "Save conflict; loading current server version...";
      try {
        const authoritative = await loadLevel(currentLevelId.value);
        await adoptBackendLevel(authoritative, "Newer backend level is not valid ascii2d");
        selectedLevelId.value = authoritative.id;
        backendError.value = `${error.message}. ${discardedEditsMessage(authoritative.version)}`;
      } catch (conflictError) {
        backendError.value = errorMessage(conflictError, "Could not load the current server version");
      }
      return;
    }

    backendError.value = errorMessage(error, "Save failed");
  }

  function clearBackendError(): void {
    backendError.value = null;
  }

  return {
    applyCellEdit: editBuffer.applyCellEdit,
    boardStats,
    backendError,
    clearBackendError,
    createLocalLevel,
    currentLevelId,
    currentVersion,
    generateLocalLevel,
    hasActiveBoard,
    isBackendBusy,
    isDirty,
    levelIds,
    levelLabel,
    loadingMessage,
    loadSelectedLevel,
    initializeEditor,
    refreshLevels,
    saveDisabled,
    saveLevel,
    selectedLevelId,
    flushPendingEdits: editBuffer.flushPendingEdits,
    versionLabel
  };

  async function restoreStoredDraft(draft: ActiveDraft, asUnsavedLevel: boolean): Promise<void> {
    try {
      const restoredBoard = parseBoardOrThrow(draft.baseAscii2d, "Stored draft base is not valid ascii2d");
      replayCellEdits(restoredBoard, draft.edits);

      if (asUnsavedLevel) {
        // Detach a surviving browser draft from a backend level that no longer exists.
        await replaceActiveDraft({levelId: null, version: null, baseAscii2d: serializeEditorBoard(restoredBoard)});
      }

      board.value = restoredBoard;
      currentLevelId.value = asUnsavedLevel ? null : draft.levelId;
      currentVersion.value = asUnsavedLevel ? null : draft.version;
      hasActiveBoard.value = true;
      isDirty.value = asUnsavedLevel || draft.levelId === null || draft.edits.length > 0;
      boardStats.value = countBoardStats(board.value);
      resetViewportForBoard();
      requestDraw();
    } catch (error) {
      backendError.value = errorMessage(error, "Could not restore local changes");
    }
  }

  async function stageAuthoritativeWithPendingEdits(authoritative: LevelResponse, edits: CellEdit[]): Promise<void> {
    // Keep the fetched backend board as the base and replay only its matching-version overlay.
    const boardWithPendingEdits = parseBoardOrThrow(authoritative.ascii2d, `Level ${authoritative.id} is not valid ascii2d`);
    replayCellEdits(boardWithPendingEdits, edits);
    await replaceActiveDraft({
      levelId: authoritative.id,
      version: authoritative.version,
      baseAscii2d: authoritative.ascii2d,
      edits
    });

    board.value = boardWithPendingEdits;
    currentLevelId.value = authoritative.id;
    currentVersion.value = authoritative.version;
    selectedLevelId.value = authoritative.id;
    hasActiveBoard.value = true;
    isDirty.value = edits.length > 0;
    boardStats.value = countBoardStats(board.value);
    resetViewportForBoard();
    requestDraw();
  }
}

function isValidBoardDimension(value: number): boolean {
  return Number.isInteger(value) && value >= 15 && value <= 1000;
}

function errorMessage(error: unknown, context?: string): string {
  const message = error instanceof Error ? error.message : "Unexpected error";

  return error instanceof LevelApiError || context === undefined ? message : `${context}: ${message}`;
}

function discardedEditsMessage(version: number): string {
  return `Backend version ${version} was loaded. Your unsaved local edits were discarded.`;
}

function parseBoardOrThrow(ascii2d: string, context: string): EditorBoard {
  try {
    return parseEditorBoard(ascii2d);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown parser error";
    throw new Error(`${context}: ${detail}`);
  }
}

function replayCellEdits(board: EditorBoard, edits: CellEdit[]): void {
  for (const edit of edits) {
    setCell(board, edit.x, edit.y, edit.cell);
  }
}
