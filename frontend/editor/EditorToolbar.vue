<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue";

import { Direction } from "../game/engine/board.ts";
import { DIRECTIONS, TOOLS, toolNeedsDirection, type ToolId } from "./editorTools.ts";
import ToolIcon from "./ToolIcon.vue";

const props = defineProps<{
  isDisabled: boolean;
  selectedTool: ToolId;
  selectedPlayerDirection: Direction;
  selectedGhostDirection: Direction;
}>();

const emit = defineEmits<{
  "update:selectedTool": [tool: ToolId];
  "update:selectedPlayerDirection": [direction: Direction];
  "update:selectedGhostDirection": [direction: Direction];
}>();

const openDirectionTool = ref<ToolId | null>(null);

function selectTool(tool: ToolId): void {
  if (props.isDisabled) {
    return;
  }
  const hadOpenPopover = openDirectionTool.value !== null;
  emit("update:selectedTool", tool);
  openDirectionTool.value = !hadOpenPopover && toolNeedsDirection(tool) ? tool : null;
}

function selectDirectedTool(tool: ToolId, direction: Direction): void {
  if (props.isDisabled) {
    return;
  }
  emit("update:selectedTool", tool);
  if (tool === "ghost") {
    emit("update:selectedGhostDirection", direction);
  } else {
    emit("update:selectedPlayerDirection", direction);
  }
  openDirectionTool.value = null;
}

function directionForTool(tool: ToolId): Direction {
  return tool === "ghost" ? props.selectedGhostDirection : props.selectedPlayerDirection;
}

function directionRotation(direction: Direction): string {
  switch (direction) {
    case Direction.UP:
      return "-90deg";
    case Direction.RIGHT:
      return "0deg";
    case Direction.DOWN:
      return "90deg";
    case Direction.LEFT:
      return "180deg";
  }
}

function closeDirectionPopoverOnOutsideClick(event: MouseEvent): void {
  if (openDirectionTool.value === null || !(event.target instanceof Element)) {
    return;
  }
  if (
    event.target.closest(".direction-popover") !== null ||
    event.target.closest("[data-direction-tool]") !== null
  ) {
    return;
  }

  openDirectionTool.value = null;
}

function onWindowKeyDown(event: KeyboardEvent): void {
  if (event.key === "Escape" && openDirectionTool.value !== null) {
    openDirectionTool.value = null;
  }
}

watch(() => props.isDisabled, (disabled) => {
  if (disabled) {
    openDirectionTool.value = null;
  }
});

onMounted(() => {
  document.addEventListener("click", closeDirectionPopoverOnOutsideClick);
  window.addEventListener("keydown", onWindowKeyDown);
});
onUnmounted(() => {
  document.removeEventListener("click", closeDirectionPopoverOnOutsideClick);
  window.removeEventListener("keydown", onWindowKeyDown);
});
</script>

<template>
  <nav
    class="toolbar"
    aria-label="Level tools"
  >
    <div class="toolbar-track">
      <section class="tool-section" aria-label="Editing tools">
        <div
          v-for="tool in TOOLS"
          :key="tool.id"
          class="tool-picker"
        >
          <button
            class="palette-button"
            :class="{ 'tile-button': !toolNeedsDirection(tool.id) }"
            :data-direction-tool="toolNeedsDirection(tool.id) ? '' : undefined"
            :aria-expanded="toolNeedsDirection(tool.id) ? openDirectionTool === tool.id : undefined"
            :aria-label="tool.label"
            :aria-pressed="selectedTool === tool.id"
            :disabled="isDisabled"
            :title="tool.label"
            type="button"
            @click="selectTool(tool.id)"
          >
            <span
              v-if="!toolNeedsDirection(tool.id)"
              class="cell-tile"
              :class="{ wall: tool.id === 'wall' }"
              aria-hidden="true"
            >
              <span v-if="tool.id === 'pellet'" class="cell-dot pellet"></span>
              <span v-else-if="tool.id === 'powerPellet'" class="cell-dot power"></span>
            </span>
            <ToolIcon
              v-else
              :tool="tool.id"
              :direction="directionForTool(tool.id)"
              :size="26"
            />
          </button>

          <div
            v-if="toolNeedsDirection(tool.id) && openDirectionTool === tool.id"
            class="direction-popover"
            role="menu"
            :aria-label="`${tool.label} direction`"
          >
            <button
              v-for="option in DIRECTIONS"
              :key="option.direction"
              class="direction-button"
              :aria-label="option.label"
              :disabled="isDisabled"
              :title="option.label"
              type="button"
              @click="selectDirectedTool(tool.id, option.direction)"
            >
              <span
                class="direction-glyph"
                :style="{ transform: `rotate(${directionRotation(option.direction)})` }"
                aria-hidden="true"
              >
                <ToolIcon :tool="tool.id" :direction="Direction.RIGHT" :size="20" />
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  </nav>
</template>

<style scoped>
.toolbar {
  position: relative;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 60px;
  padding: 0 16px;
  border-bottom: 1px solid var(--line);
  background: var(--bar);
}

.toolbar-track,
.tool-section {
  display: flex;
  align-items: center;
}

.toolbar-track {
  gap: 14px;
}

.tool-section {
  gap: 8px;
}

.tool-picker {
  position: relative;
}

.palette-button {
  position: relative;
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 10px;
  color: var(--ink);
  background: var(--raised);
  transition: background 130ms ease, border-color 130ms ease, box-shadow 130ms ease;
}

.palette-button:hover {
  border-color: var(--line-2);
  background: var(--raised-2);
}

.palette-button[aria-pressed="true"] {
  border-color: var(--amber);
  background: var(--blue-soft);
  box-shadow: 0 0 0 2px var(--amber), 0 8px 22px rgb(0 0 0 / 0.3);
}

.cell-tile {
  position: relative;
  display: grid;
  width: 26px;
  height: 26px;
  border: 1px solid #656b78;
  border-radius: 3px;
  place-items: center;
  background: #363b46;
}

.cell-tile.wall {
  border-color: #4f83ed;
  background: #2563eb;
}

.cell-dot {
  display: block;
  border-radius: 50%;
}

.cell-dot.pellet {
  width: 5px;
  height: 5px;
  background: #f8fafc;
}

.cell-dot.power {
  width: 12px;
  height: 12px;
  background: #f59e0b;
}

.direction-popover {
  position: absolute;
  z-index: 20;
  top: calc(100% + 8px);
  left: 0;
  display: grid;
  grid-template-columns: repeat(4, 26px);
  gap: 4px;
  border: 1px solid var(--line-2);
  border-radius: 10px;
  padding: 6px;
  background: var(--popover-bg);
  box-shadow: 0 16px 34px rgb(0 0 0 / 0.5);
}

.direction-button {
  position: relative;
  display: grid;
  width: 26px;
  height: 26px;
  border: 0;
  padding: 0;
  place-items: center;
  background: transparent;
}

.direction-glyph {
  display: grid;
  width: 20px;
  height: 20px;
  place-items: center;
  transition: filter 120ms ease, box-shadow 120ms ease;
}

.direction-button:hover .direction-glyph {
  filter: brightness(1.2);
}

@media (max-width: 720px) {
  .toolbar {
    padding: 0 8px;
  }

  .toolbar-track {
    gap: 8px;
  }

  .tool-section {
    gap: 5px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .palette-button {
    transition: none;
  }

}
</style>
