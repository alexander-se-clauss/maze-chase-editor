import { CELL_SIZE, type Viewport } from "./canvasRenderer.ts";

export const MIN_SCALE = 0.2;
export const MAX_SCALE = 4;

export type ScreenPoint = {
  x: number;
  y: number;
};

export type BoardPoint = {
  x: number;
  y: number;
};

export function eventPoint(
  canvas: HTMLCanvasElement,
  event: PointerEvent | WheelEvent,
): ScreenPoint {
  const rect = canvas.getBoundingClientRect();
  const scaleX = rect.width === 0 ? 1 : canvas.offsetWidth / rect.width;
  const scaleY = rect.height === 0 ? 1 : canvas.offsetHeight / rect.height;
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

export function screenToBoardCell(
  point: ScreenPoint,
  viewport: Viewport,
): BoardPoint {
  const scaledCellSize = CELL_SIZE * viewport.scale;
  return {
    x: Math.floor((point.x - viewport.x) / scaledCellSize),
    y: Math.floor((point.y - viewport.y) / scaledCellSize),
  };
}

export function panViewport(
  viewport: Viewport,
  deltaX: number,
  deltaY: number,
): Viewport {
  return {
    ...viewport,
    x: viewport.x + deltaX,
    y: viewport.y + deltaY,
  };
}

export function zoomViewport(
  viewport: Viewport,
  anchor: ScreenPoint,
  wheelDeltaY: number,
): Viewport {
  const zoomFactor = wheelDeltaY < 0 ? 1.12 : 1 / 1.12;
  const nextScale = clamp(viewport.scale * zoomFactor, MIN_SCALE, MAX_SCALE);
  const currentCellSize = CELL_SIZE * viewport.scale;
  const nextCellSize = CELL_SIZE * nextScale;
  // Preserve the board-space point under the cursor while changing scale.
  const boardXAtAnchor = (anchor.x - viewport.x) / currentCellSize;
  const boardYAtAnchor = (anchor.y - viewport.y) / currentCellSize;

  return {
    x: anchor.x - boardXAtAnchor * nextCellSize,
    y: anchor.y - boardYAtAnchor * nextCellSize,
    scale: nextScale,
  };
}

export function resetViewport(): Viewport {
  return {
    x: 24,
    y: 24,
    scale: 1,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
