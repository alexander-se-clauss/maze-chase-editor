<script setup lang="ts">
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  watch,
  type ComponentPublicInstance,
} from "vue";

import { Direction } from "../game/engine/board.ts";
import { createWallBoard } from "./boardModel.ts";
import CreateLevelDialog from "./CreateLevelDialog.vue";
import EditorFooter from "./EditorFooter.vue";
import EditorToolbar from "./EditorToolbar.vue";
import LoadLevelDialog from "./LoadLevelDialog.vue";
import { toolToCell, type ToolId } from "./editorTools.ts";
import { useCanvasController } from "./useCanvasController.ts";
import { useLevelState } from "./useLevelState.ts";

const board = ref(createWallBoard(1, 1));
const selectedTool = ref<ToolId>("pellet");
const selectedPlayerDirection = ref<Direction>(Direction.RIGHT);
const selectedGhostDirection = ref<Direction>(Direction.RIGHT);
const isCreateDialogOpen = ref(false);
const isLoadDialogOpen = ref(false);
const selectedCell = computed(() => toolToCell(
  selectedTool.value,
  selectedTool.value === "ghost"
    ? selectedGhostDirection.value
    : selectedPlayerDirection.value,
));

const canvas = useCanvasController({
  board,
  selectedCell,
  applyCellEdit: (...args) => levels.applyCellEdit(...args),
  flushCellEdits: () => {
    void levels.flushPendingEdits().catch(() => undefined);
  },
});

const levels = useLevelState({
  board,
  requestDraw: canvas.requestDraw,
  resetViewportForBoard: canvas.resetViewportForBoard,
});

const stats = computed(() => levels.boardStats.value);
const isLevelDirty = computed(() => levels.isDirty.value);
const levelTitle = computed(() => (
  !levels.hasActiveBoard.value
    ? "No level loaded"
    : levels.currentVersion.value === null
      ? levels.levelLabel.value
      : `${levels.levelLabel.value}.v${levels.versionLabel.value}`
));
const displayedZoomPercent = computed(() => Math.round(canvas.viewport.value.scale * 100));

let resizeObserver: ResizeObserver | null = null;

function setCanvasRef(element: Element | ComponentPublicInstance | null): void {
  canvas.canvasRef.value = element instanceof HTMLCanvasElement ? element : null;
}

function preventCanvasMenu(event: MouseEvent): void {
  event.preventDefault();
}

function flushPendingEdits(): void {
  void levels.flushPendingEdits().catch(() => undefined);
}

function flushPendingEditsWhenHidden(): void {
  if (document.visibilityState === "hidden") {
    flushPendingEdits();
  }
}

function onBeforeUnload(): void {
  flushPendingEdits();
}

async function loadSelectedFromDialog(): Promise<void> {
  if (levels.isBackendBusy.value) {
    return;
  }
  if (await levels.loadSelectedLevel()) {
    isLoadDialogOpen.value = false;
  }
}

async function generateLocalFromDialog(seed: number, size: number): Promise<void> {
  if (levels.isBackendBusy.value) {
    return;
  }
  if (await levels.generateLocalLevel(seed, size)) {
    isCreateDialogOpen.value = false;
  }
}

async function saveLevel(): Promise<void> {
  if (levels.isBackendBusy.value) {
    return;
  }
  if (levels.isDirty.value) {
    await levels.saveLevel();
  }
}

async function createLevel(): Promise<void> {
  if (levels.isBackendBusy.value) {
    return;
  }
  isCreateDialogOpen.value = true;
}

function openLevel(): void {
  if (levels.isBackendBusy.value) {
    return;
  }
  isLoadDialogOpen.value = true;
  void levels.refreshLevels();
}

async function createLocalFromDialog(width: number, height: number): Promise<void> {
  if (levels.isBackendBusy.value) {
    return;
  }
  if (await levels.createLocalLevel(width, height)) {
    isCreateDialogOpen.value = false;
  }
}

onMounted(() => {
  const canvasElement = canvas.canvasRef.value;
  if (canvasElement !== null) {
    resizeObserver = new ResizeObserver(canvas.centerBoardIfItFits);
    resizeObserver.observe(canvasElement);
  }

  window.addEventListener("beforeunload", onBeforeUnload);
  document.addEventListener("visibilitychange", flushPendingEditsWhenHidden);
  void levels.initializeEditor();
  canvas.requestDraw();
});

onUnmounted(() => {
  flushPendingEdits();
  canvas.stopDrawing();
  resizeObserver?.disconnect();
  window.removeEventListener("beforeunload", onBeforeUnload);
  document.removeEventListener("visibilitychange", flushPendingEditsWhenHidden);
});

watch(board, canvas.requestDraw);
</script>

<template>
  <main
    class="editor-shell"
    :class="{ 'has-active-board': levels.hasActiveBoard.value }"
    :aria-busy="levels.isBackendBusy.value"
  >
    <header class="top-bar">
      <div class="brand-zone">
        <h1>Maze Chase Editor</h1>
      </div>

      <div class="level-zone">
        <span class="level-title">{{ levelTitle }}</span>
      </div>

      <div class="header-actions">
        <button
          class="header-action"
          type="button"
          aria-label="New level"
          :disabled="levels.isBackendBusy.value"
          @click="createLevel"
        >
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span>New</span>
        </button>
        <button
          class="header-action"
          type="button"
          aria-label="Open level"
          :disabled="levels.isBackendBusy.value"
          @click="openLevel"
        >
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 7.5h7l2 2h9v8.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <path d="M3 7.5V6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1.5" />
          </svg>
          <span>Open</span>
        </button>
        <button
          class="header-action save-action"
          :class="{ primary: isLevelDirty }"
          type="button"
          aria-label="Save"
          :disabled="!levels.hasActiveBoard.value || levels.saveDisabled.value"
          @click="saveLevel"
        >
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 3h12l2 2v16H5z" />
            <path d="M8 3v6h8V3M8 21v-7h8v7" />
          </svg>
          <span>Save</span>
        </button>
      </div>
    </header>

    <EditorToolbar
      v-if="levels.hasActiveBoard.value"
      v-model:selected-tool="selectedTool"
      v-model:selected-player-direction="selectedPlayerDirection"
      v-model:selected-ghost-direction="selectedGhostDirection"
      :is-disabled="levels.isBackendBusy.value"
    />

    <section class="canvas-stage" aria-label="Editor workspace">
      <canvas
        :ref="setCanvasRef"
        aria-label="Level canvas"
        @contextmenu="preventCanvasMenu"
        @pointerdown="canvas.onCanvasPointerDown"
        @pointermove="canvas.onCanvasPointerMove"
        @pointercancel="canvas.onCanvasPointerUp"
        @pointerup="canvas.onCanvasPointerUp"
        @wheel="canvas.onCanvasWheel"
      ></canvas>
      <div v-if="!levels.hasActiveBoard.value" class="empty-workspace">
        <button class="empty-action" type="button" :disabled="levels.isBackendBusy.value" @click="openLevel">
          Open level
        </button>
        <button class="empty-action" type="button" :disabled="levels.isBackendBusy.value" @click="createLevel">
          New level
        </button>
      </div>
    </section>

    <EditorFooter
      v-if="levels.hasActiveBoard.value"
      :board="board"
      :stats="stats"
      :zoom-percent="displayedZoomPercent"
    />

    <LoadLevelDialog
      v-if="isLoadDialogOpen"
      v-model:selected-level-id="levels.selectedLevelId.value"
      :has-unsaved-changes="levels.isDirty.value"
      :is-backend-busy="levels.isBackendBusy.value"
      :level-ids="levels.levelIds.value"
      @close="isLoadDialogOpen = false"
      @load-selected-level="loadSelectedFromDialog"
    />

    <CreateLevelDialog
      v-if="isCreateDialogOpen"
      :has-unsaved-changes="levels.isDirty.value"
      :is-backend-busy="levels.isBackendBusy.value"
      @close="isCreateDialogOpen = false"
      @create-local-level="createLocalFromDialog"
      @generate-local-level="generateLocalFromDialog"
    />

    <div
      v-if="levels.isBackendBusy.value"
      class="request-blocker"
      role="status"
      aria-live="polite"
    >
      <span class="loading-spinner" aria-hidden="true"></span>
      <span>{{ levels.loadingMessage.value }}</span>
    </div>

    <div v-if="levels.backendError.value !== null" class="error-toast" role="alert">
      <span>{{ levels.backendError.value }}</span>
      <button
        type="button"
        title="Dismiss"
        aria-label="Dismiss error"
        @click="levels.clearBackendError"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  </main>
</template>

<style scoped>
.editor-shell {
  display: grid;
  grid-template-rows: 52px 1fr;
  height: 100vh;
  min-height: 0;
  overflow: hidden;
  background: var(--bg);
}

.top-bar {
  display: flex;
  align-items: center;
  height: 52px;
  gap: 18px;
  padding: 0 16px;
  border-bottom: 1px solid var(--line);
  background: var(--bar);
}

.brand-zone,
.level-zone,
.header-actions,
.header-action {
  display: flex;
  align-items: center;
}

.editor-shell.has-active-board {
  grid-template-rows: 52px 60px 1fr 34px;
}

.brand-zone {
  flex: 0 0 auto;
  gap: 9px;
}

.header-actions {
  flex: 0 0 auto;
  justify-content: flex-end;
  gap: 6px;
}

h1,
p {
  margin: 0;
}

h1 {
  color: var(--ink);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.level-zone {
  flex: 1 1 auto;
  justify-content: center;
  min-width: 0;
}

.level-title {
  display: block;
  width: min(280px, 34vw);
  padding: 2px 0;
  overflow: hidden;
  color: var(--ink);
  font-size: 14.5px;
  font-weight: 600;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-action {
  position: relative;
  gap: 7px;
  height: 34px;
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 0 11px;
  color: var(--ink-mut);
  background: transparent;
}

.header-action:hover:not(:disabled) {
  border-color: var(--line);
  color: var(--ink);
  background: var(--raised);
}

.header-action:not(.save-action) {
  border-color: var(--line-2);
  color: var(--ink);
  background: var(--raised-2);
}

.header-action.primary {
  border-color: transparent;
  color: var(--white);
  background: var(--blue);
  box-shadow: 0 10px 24px rgb(47 108 246 / 0.26);
}

.header-action.primary:hover:not(:disabled) {
  background: var(--blue-hover);
}

.header-action:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.action-icon {
  display: block;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.canvas-stage {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--canvas-bg);
}

.empty-workspace {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: var(--canvas-bg);
}

.empty-action {
  height: 34px;
  border: 1px solid var(--line-2);
  border-radius: 7px;
  padding: 0 12px;
  color: var(--ink);
  background: var(--raised);
}

.empty-action:hover {
  border-color: var(--blue);
}

.request-blocker {
  position: fixed;
  z-index: 80;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--ink);
  background: rgb(9 10 13 / 0.72);
}

.loading-spinner {
  width: 20px;
  height: 20px;
  border: 2px solid var(--line-2);
  border-top-color: var(--blue);
  border-radius: 50%;
  animation: spin 0.75s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.error-toast {
  position: fixed;
  z-index: 70;
  right: 18px;
  bottom: 18px;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: min(420px, calc(100vw - 36px));
  border: 1px solid rgb(245 177 61 / 0.5);
  border-radius: 7px;
  padding: 10px 10px 10px 12px;
  color: var(--ink);
  background: var(--raised);
  box-shadow: 0 14px 40px rgb(0 0 0 / 0.45);
}

.error-toast span {
  min-width: 0;
  overflow-wrap: anywhere;
}

.error-toast button {
  display: grid;
  flex: 0 0 30px;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 5px;
  padding: 0;
  place-items: center;
  color: var(--ink-mut);
  background: transparent;
}

.error-toast button:hover {
  color: var(--ink);
  background: var(--raised-2);
}

.error-toast svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2;
}

canvas {
  display: block;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  border: 0;
  background: var(--canvas-bg);
  cursor: crosshair;
  touch-action: none;
}

@media (max-width: 720px) {
  .top-bar {
    gap: 8px;
    padding: 0 10px;
  }

  .level-title {
    width: min(170px, 32vw);
  }

  .header-action {
    padding: 0 8px;
  }
}

</style>
