import { ref, type Ref } from "vue";

import { isInBounds, type EditorBoard, type EditorCell } from "./boardModel.ts";
import {
  centerViewportIfBoardFits,
  centeredViewport,
  renderEditorBoard,
  type Viewport,
} from "./canvasRenderer.ts";
import {
  eventPoint,
  panViewport,
  resetViewport,
  screenToBoardCell,
  zoomViewport,
} from "./viewportControls.ts";

type UseCanvasControllerOptions = {
  board: Ref<EditorBoard>;
  selectedCell: Readonly<Ref<EditorCell>>;
  applyCellEdit: (x: number, y: number, cell: EditorCell) => boolean;
  flushCellEdits: () => void;
};

export function useCanvasController({
  board,
  selectedCell,
  applyCellEdit,
  flushCellEdits,
}: UseCanvasControllerOptions) {
  const canvasRef = ref<HTMLCanvasElement | null>(null);
  const viewport = ref<Viewport>({
    x: 24,
    y: 24,
    scale: 1,
  });

  let animationFrame = 0;
  let panPointerId: number | null = null;
  let paintPointerId: number | null = null;
  let lastPanPoint: { x: number; y: number } | null = null;
  let lastPaintedCell: { x: number; y: number } | null = null;

  function requestDraw(): void {
    cancelAnimationFrame(animationFrame);
    animationFrame = requestAnimationFrame(draw);
  }

  function centerBoardIfItFits(): void {
    const canvas = canvasRef.value;
    if (canvas === null) {
      return;
    }

    viewport.value = centerViewportIfBoardFits(canvas, board.value, viewport.value);
    requestDraw();
  }

  function resetViewportForBoard(): void {
    const canvas = canvasRef.value;
    if (canvas === null) {
      viewport.value = resetViewport();
    } else {
      viewport.value = centeredViewport(canvas, board.value, 1);
    }
    requestDraw();
  }

  function draw(): void {
    const canvas = canvasRef.value;
    if (canvas === null) {
      return;
    }

    renderEditorBoard(canvas, board.value, viewport.value);
  }

  function onCanvasWheel(event: WheelEvent): void {
    const canvas = canvasRef.value;
    if (canvas === null) {
      return;
    }

    event.preventDefault();
    viewport.value = zoomViewport(
      viewport.value,
      eventPoint(canvas, event),
      event.deltaY,
    );
    requestDraw();
  }

  function onCanvasPointerDown(event: PointerEvent): void {
    const canvas = canvasRef.value;
    if (canvas === null) {
      return;
    }

    // Left paints; middle and right drag the viewport.
    if (event.button !== 1 && event.button !== 2) {
      if (event.button === 0) {
        event.preventDefault();
        paintPointerId = event.pointerId;
        lastPaintedCell = null;
        canvas.setPointerCapture(event.pointerId);
        void paintCellFromEvent(event);
      }
      return;
    }

    event.preventDefault();
    panPointerId = event.pointerId;
    lastPanPoint = eventPoint(canvas, event);
    canvas.setPointerCapture(event.pointerId);
  }

  function onCanvasPointerMove(event: PointerEvent): void {
    const canvas = canvasRef.value;
    if (canvas === null) {
      return;
    }

    if (panPointerId === event.pointerId && lastPanPoint !== null) {
      const point = eventPoint(canvas, event);
      viewport.value = panViewport(
        viewport.value,
        point.x - lastPanPoint.x,
        point.y - lastPanPoint.y,
      );
      lastPanPoint = point;
      requestDraw();
      return;
    }

    if (paintPointerId === event.pointerId) {
      void paintCellFromEvent(event);
    }
  }

  function onCanvasPointerUp(event: PointerEvent): void {
    const canvas = canvasRef.value;
    if (
      canvas !== null &&
      panPointerId === event.pointerId &&
      canvas.hasPointerCapture(event.pointerId)
    ) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (canvas !== null && paintPointerId === event.pointerId) {
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
      flushCellEdits();
    }
    panPointerId = null;
    paintPointerId = null;
    lastPanPoint = null;
    lastPaintedCell = null;
  }

  function stopDrawing(): void {
    cancelAnimationFrame(animationFrame);
  }

  function paintCellFromEvent(event: PointerEvent): void {
    const canvas = canvasRef.value;
    if (canvas === null) {
      return;
    }

    const cell = screenToBoardCell(eventPoint(canvas, event), viewport.value);
    if (!isInBounds(board.value, cell.x, cell.y)) {
      return;
    }
    // Interpolate pointer samples so fast movement cannot leave gaps in a stroke.
    const cells = lastPaintedCell === null
      ? [cell]
      : cellsBetween(lastPaintedCell, cell);

    if (cells.length === 1 && lastPaintedCell?.x === cell.x && lastPaintedCell.y === cell.y) {
      return;
    }

    let changed = false;
    for (const target of cells) {
      if (!isInBounds(board.value, target.x, target.y)) {
        continue;
      }
      changed = applyCellEdit(target.x, target.y, selectedCell.value) || changed;
    }

    lastPaintedCell = cell;
    if (changed) {
      requestDraw();
    }
  }

  return {
    canvasRef,
    centerBoardIfItFits,
    onCanvasPointerDown,
    onCanvasPointerMove,
    onCanvasPointerUp,
    onCanvasWheel,
    requestDraw,
    resetViewportForBoard,
    stopDrawing,
    viewport,
  };
}

function cellsBetween(
  start: { x: number; y: number },
  end: { x: number; y: number },
): { x: number; y: number }[] {
  // Bresenham traversal covers every grid cell between two pointer samples.
  const cells: { x: number; y: number }[] = [];
  let x = start.x;
  let y = start.y;
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  const stepX = start.x < end.x ? 1 : -1;
  const stepY = start.y < end.y ? 1 : -1;
  let error = dx - dy;

  while (true) {
    cells.push({ x, y });
    if (x === end.x && y === end.y) {
      break;
    }

    const doubledError = error * 2;
    if (doubledError > -dy) {
      error -= dy;
      x += stepX;
    }
    if (doubledError < dx) {
      error += dx;
      y += stepY;
    }
  }

  return cells;
}
