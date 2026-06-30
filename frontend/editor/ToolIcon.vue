<script setup lang="ts">
import { onMounted, ref, watch } from "vue";

import type { Direction } from "../game/engine/board.ts";
import { renderCellIcon } from "./canvasRenderer.ts";
import { toolToCell, type ToolId } from "./editorTools.ts";

const props = defineProps<{
  direction: Direction;
  size?: number;
  tool: ToolId;
}>();

const canvasRef = ref<HTMLCanvasElement | null>(null);

function draw(): void {
  const canvas = canvasRef.value;
  if (canvas === null) {
    return;
  }

  renderCellIcon(canvas, toolToCell(props.tool, props.direction));
}

onMounted(draw);
watch(() => [props.direction, props.tool], draw);
</script>

<template>
  <canvas
    ref="canvasRef"
    class="tool-icon-canvas"
    :style="{ width: `${size ?? 26}px`, height: `${size ?? 26}px` }"
    aria-hidden="true"
  ></canvas>
</template>

<style scoped>
.tool-icon-canvas {
  display: block;
  flex: 0 0 auto;
  max-width: 100%;
  max-height: 100%;
}
</style>
