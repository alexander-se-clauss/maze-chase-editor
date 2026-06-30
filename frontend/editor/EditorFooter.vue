<script setup lang="ts">
import { Direction } from "../game/engine/board.ts";
import type { BoardStats, EditorBoard } from "./boardModel.ts";
import ToolIcon from "./ToolIcon.vue";

defineProps<{
  board: EditorBoard;
  stats: BoardStats;
  zoomPercent: number;
}>();
</script>

<template>
  <footer class="status-bar" aria-label="Board details">
    <div class="status-left">
      <span class="dimensions">{{ board.width }}x{{ board.height }}</span>
    </div>

    <div class="status-mid" aria-label="Board content counts">
      <span class="count-chip">
        <ToolIcon tool="wall" :direction="Direction.RIGHT" :size="13" />
        <span>{{ stats.walls }}</span>
      </span>
      <span class="count-chip">
        <ToolIcon tool="pellet" :direction="Direction.RIGHT" :size="13" />
        <span>{{ stats.pellets }}</span>
      </span>
      <span class="count-chip">
        <ToolIcon tool="powerPellet" :direction="Direction.RIGHT" :size="13" />
        <span>{{ stats.powerPellets }}</span>
      </span>
      <span class="count-chip">
        <ToolIcon tool="player" :direction="Direction.RIGHT" :size="13" />
        <span>{{ stats.players }}</span>
      </span>
      <span class="count-chip">
        <ToolIcon tool="ghost" :direction="Direction.RIGHT" :size="13" />
        <span>{{ stats.ghosts }}</span>
      </span>
    </div>

    <div class="status-right">
      <span class="zoom-value" aria-label="Zoom">{{ zoomPercent }}%</span>
    </div>
  </footer>
</template>

<style scoped>
.status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 34px;
  padding: 0 14px;
  border-top: 1px solid var(--line);
  color: var(--ink-mut);
  font-family: var(--font-mono),serif;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.4;
  background: var(--bar);
}

.status-left,
.status-mid,
.status-right,
.count-chip {
  display: flex;
  align-items: center;
}

.status-mid {
  flex: 1;
  justify-content: center;
  gap: 14px;
  min-width: 0;
}

.count-chip {
  position: relative;
  gap: 5px;
  color: var(--ink);
  white-space: nowrap;
}

.zoom-value {
  min-width: 40px;
  color: var(--ink);
  text-align: center;
}

@media (max-width: 720px) {
  .status-bar,
  .status-mid {
    gap: 8px;
  }
}

</style>
