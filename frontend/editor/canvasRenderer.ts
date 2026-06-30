import { Direction } from "../game/engine/board.ts";
import {
  EditorCell,
  cellDirection,
  type EditorBoard,
} from "./boardModel.ts";

export const CELL_SIZE = 20;

export type Viewport = {
  x: number;
  y: number;
  scale: number;
};

type VisibleBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

const MINOR_GRID_COLOR = "#2d2d30";
const MAJOR_GRID_COLOR = "#3f3f46";

function resizeCanvasToDisplaySize(canvas: HTMLCanvasElement): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.floor(rect.width * dpr));
  const height = Math.max(1, Math.floor(rect.height * dpr));

  if (canvas.width === width && canvas.height === height) {
    return;
  }

  canvas.width = width;
  canvas.height = height;
}

export function centeredViewport(
  canvas: HTMLCanvasElement,
  board: EditorBoard,
  scale: number,
): Viewport {
  const rect = canvas.getBoundingClientRect();
  const boardWidth = board.width * CELL_SIZE * scale;
  const boardHeight = board.height * CELL_SIZE * scale;
  const x = boardWidth < rect.width ? (rect.width - boardWidth) / 2 : 24;
  const y = boardHeight < rect.height ? (rect.height - boardHeight) / 2 : 24;

  return { x, y, scale };
}

export function centerViewportIfBoardFits(
  canvas: HTMLCanvasElement,
  board: EditorBoard,
  viewport: Viewport,
): Viewport {
  const rect = canvas.getBoundingClientRect();
  const boardWidth = board.width * CELL_SIZE * viewport.scale;
  const boardHeight = board.height * CELL_SIZE * viewport.scale;

  return {
    ...viewport,
    x: boardWidth < rect.width ? (rect.width - boardWidth) / 2 : viewport.x,
    y: boardHeight < rect.height ? (rect.height - boardHeight) / 2 : viewport.y,
  };
}

export function renderEditorBoard(
  canvas: HTMLCanvasElement,
  board: EditorBoard,
  viewport: Viewport,
): void {
  resizeCanvasToDisplaySize(canvas);
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  const width = canvas.width / dpr;
  const height = canvas.height / dpr;
  const cellSize = CELL_SIZE * viewport.scale;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, width, height);

  const bounds = visibleBounds(board, viewport, width, height, cellSize);

  drawBoardBackground(ctx, board, viewport, width, height);

  if (bounds.minX > bounds.maxX || bounds.minY > bounds.maxY) {
    drawBoardOutline(ctx, board, viewport, cellSize);
    return;
  }

  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      // Visible bounds guarantee valid coordinates, so avoid validation in this hot loop.
      const cell = board.cells[y * board.width + x] as EditorCell;
      drawCell(ctx, cell, x, y, viewport, cellSize);
    }
  }

  drawGrid(ctx, bounds, viewport, cellSize);
  drawBoardOutline(ctx, board, viewport, cellSize);
}

export function renderCellIcon(canvas: HTMLCanvasElement, cell: EditorCell): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const logicalSize = Math.max(1, Math.floor(rect.width || 26));
  const physicalSize = Math.floor(logicalSize * dpr);

  if (canvas.width !== physicalSize || canvas.height !== physicalSize) {
    canvas.width = physicalSize;
    canvas.height = physicalSize;
  }

  const ctx = canvas.getContext("2d");

  if (ctx === null) {
    return;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#18181b";
  ctx.fillRect(0, 0, logicalSize, logicalSize);
  drawEditorCellToken(ctx, cell, 0, 0, logicalSize);
}

function visibleBounds(
  board: EditorBoard,
  viewport: Viewport,
  width: number,
  height: number,
  cellSize: number,
): VisibleBounds {
  // Convert canvas edges to clamped board coordinates before visiting any cells.
  return {
    minX: Math.max(0, Math.floor(-viewport.x / cellSize)),
    minY: Math.max(0, Math.floor(-viewport.y / cellSize)),
    maxX: Math.min(board.width - 1, Math.ceil((width - viewport.x) / cellSize)),
    maxY: Math.min(board.height - 1, Math.ceil((height - viewport.y) / cellSize)),
  };
}

function drawBoardBackground(
  ctx: CanvasRenderingContext2D,
  board: EditorBoard,
  viewport: Viewport,
  width: number,
  height: number,
): void {
  const boardLeft = viewport.x;
  const boardTop = viewport.y;
  const boardWidth = board.width * CELL_SIZE * viewport.scale;
  const boardHeight = board.height * CELL_SIZE * viewport.scale;
  const left = Math.max(0, boardLeft);
  const top = Math.max(0, boardTop);
  const right = Math.min(width, boardLeft + boardWidth);
  const bottom = Math.min(height, boardTop + boardHeight);

  if (left >= right || top >= bottom) {
    return;
  }

  ctx.fillStyle = "#18181b";
  ctx.fillRect(left, top, right - left, bottom - top);
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  cell: EditorCell,
  x: number,
  y: number,
  viewport: Viewport,
  cellSize: number,
): void {
  const left = viewport.x + x * cellSize;
  const top = viewport.y + y * cellSize;
  drawEditorCellToken(ctx, cell, left, top, cellSize);
}

function drawEditorCellToken(
  ctx: CanvasRenderingContext2D,
  cell: EditorCell,
  left: number,
  top: number,
  cellSize: number,
): void {
  switch (cell) {
    case EditorCell.Empty:
      return;
    case EditorCell.Wall:
      ctx.fillStyle = "#2563eb";
      ctx.fillRect(left, top, cellSize, cellSize);
      return;
  }

  const centerX = left + cellSize / 2;
  const centerY = top + cellSize / 2;

  switch (cell) {
    case EditorCell.Pellet:
      ctx.fillStyle = "#f8fafc";
      drawCircle(ctx, centerX, centerY, Math.max(2, cellSize * 0.11));
      return;
    case EditorCell.PowerPellet:
      ctx.fillStyle = "#f59e0b";
      drawCircle(ctx, centerX, centerY, Math.max(4, cellSize * 0.26));
      return;
    case EditorCell.PlayerUp:
    case EditorCell.PlayerRight:
    case EditorCell.PlayerDown:
    case EditorCell.PlayerLeft:
      ctx.fillStyle = "#facc15";
      drawCircle(ctx, centerX, centerY, cellSize * 0.34);
      drawDirectionMarker(ctx, centerX, centerY, cellSize, cellDirection(cell));
      return;
    case EditorCell.GhostUp:
    case EditorCell.GhostRight:
    case EditorCell.GhostDown:
    case EditorCell.GhostLeft:
      ctx.fillStyle = "#f472b6";
      drawRoundedToken(ctx, left, top, cellSize);
      drawDirectionMarker(ctx, centerX, centerY, cellSize, cellDirection(cell));
      return;
  }
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  bounds: VisibleBounds,
  viewport: Viewport,
  cellSize: number,
): void {
  if (cellSize < 8) {
    return;
  }

  ctx.lineWidth = 1;

  for (let x = bounds.minX; x <= bounds.maxX + 1; x++) {
    const screenX = viewport.x + x * cellSize;
    ctx.strokeStyle = x % 5 === 0 ? MAJOR_GRID_COLOR : MINOR_GRID_COLOR;
    ctx.beginPath();
    ctx.moveTo(screenX, viewport.y + bounds.minY * cellSize);
    ctx.lineTo(screenX, viewport.y + (bounds.maxY + 1) * cellSize);
    ctx.stroke();
  }

  for (let y = bounds.minY; y <= bounds.maxY + 1; y++) {
    const screenY = viewport.y + y * cellSize;
    ctx.strokeStyle = y % 5 === 0 ? MAJOR_GRID_COLOR : MINOR_GRID_COLOR;
    ctx.beginPath();
    ctx.moveTo(viewport.x + bounds.minX * cellSize, screenY);
    ctx.lineTo(viewport.x + (bounds.maxX + 1) * cellSize, screenY);
    ctx.stroke();
  }
}

function drawBoardOutline(
  ctx: CanvasRenderingContext2D,
  board: EditorBoard,
  viewport: Viewport,
  cellSize: number,
): void {
  ctx.strokeStyle = "#e4e4e7";
  ctx.lineWidth = 1;
  ctx.strokeRect(
    viewport.x,
    viewport.y,
    board.width * cellSize,
    board.height * cellSize,
  );
}

function drawCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawRoundedToken(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  cellSize: number,
): void {
  const inset = cellSize * 0.18;
  const size = cellSize - inset * 2;
  ctx.beginPath();
  ctx.roundRect(left + inset, top + inset, size, size, Math.max(2, size * 0.22));
  ctx.fill();
}

function drawDirectionMarker(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  cellSize: number,
  direction: Direction,
): void {
  const length = cellSize * 0.28;
  const width = Math.max(2, cellSize * 0.08);
  const end = directionVector(direction);

  ctx.strokeStyle = "#111111";
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(centerX, centerY);
  ctx.lineTo(centerX + end.x * length, centerY + end.y * length);
  ctx.stroke();
}

function directionVector(direction: Direction): { x: number; y: number } {
  switch (direction) {
    case Direction.UP:
      return { x: 0, y: -1 };
    case Direction.RIGHT:
      return { x: 1, y: 0 };
    case Direction.DOWN:
      return { x: 0, y: 1 };
    case Direction.LEFT:
      return { x: -1, y: 0 };
  }
}
