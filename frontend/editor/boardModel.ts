import {
  Block,
  Direction,
  type BlockValue,
} from "../game/engine/board.ts";
import { fromAscii2d } from "../game/engine/ascii2d.ts";

export enum EditorCell {
  Empty = 0,
  Wall = 1,
  Pellet = 2,
  PowerPellet = 3,
  PlayerUp = 4,
  PlayerRight = 5,
  PlayerDown = 6,
  PlayerLeft = 7,
  GhostUp = 8,
  GhostRight = 9,
  GhostDown = 10,
  GhostLeft = 11,
}

export type EditorBoard = {
  width: number;
  height: number;
  // Numeric enum values keep a million-cell board compact and non-reactive.
  cells: Uint8Array;
};

export type BoardStats = {
  empty: number;
  walls: number;
  pellets: number;
  powerPellets: number;
  players: number;
  ghosts: number;
};

export const EMPTY_CELL = EditorCell.Empty;
export const WALL_CELL = EditorCell.Wall;
export const PELLET_CELL = EditorCell.Pellet;
export const POWER_PELLET_CELL = EditorCell.PowerPellet;

export function createPlayerCell(direction: Direction): EditorCell {
  switch (direction) {
    case Direction.UP:
      return EditorCell.PlayerUp;
    case Direction.RIGHT:
      return EditorCell.PlayerRight;
    case Direction.DOWN:
      return EditorCell.PlayerDown;
    case Direction.LEFT:
      return EditorCell.PlayerLeft;
  }
}

export function createGhostCell(direction: Direction): EditorCell {
  switch (direction) {
    case Direction.UP:
      return EditorCell.GhostUp;
    case Direction.RIGHT:
      return EditorCell.GhostRight;
    case Direction.DOWN:
      return EditorCell.GhostDown;
    case Direction.LEFT:
      return EditorCell.GhostLeft;
  }
}

export function createWallBoard(width: number, height: number): EditorBoard {
  assertValidSize(width, height);
  const board: EditorBoard = {
    width,
    height,
    cells: new Uint8Array(width * height),
  };
  board.cells.fill(EditorCell.Wall);
  return board;
}

export function parseEditorBoard(ascii2d: string): EditorBoard {
  const engineBoard = fromAscii2d(ascii2d);
  const cells = new Uint8Array(engineBoard.width * engineBoard.height);

  for (let y = 0; y < engineBoard.height; y++) {
    for (let x = 0; x < engineBoard.width; x++) {
      cells[y * engineBoard.width + x] = blockValueToEditorCell(engineBoard.getBlock(x, y));
    }
  }

  return {
    width: engineBoard.width,
    height: engineBoard.height,
    cells,
  };
}

export function serializeEditorBoard(board: EditorBoard): string {
  assertValidBoard(board);
  const rows: string[] = [];

  // Board construction guarantees valid cells, so serialization can index directly.
  for (let y = 0; y < board.height; y++) {
    const row: string[] = [];
    for (let x = 0; x < board.width; x++) {
      row.push(cellToAscii2d(board.cells[y * board.width + x] as EditorCell));
    }
    rows.push(row.join(""));
  }

  return `${rows.join("\n")}\n`;
}

function boardIndex(board: EditorBoard, x: number, y: number): number {
  if (!isInBounds(board, x, y)) {
    throw new Error(`Cell out of bounds: (${x}, ${y})`);
  }
  return y * board.width + x;
}

export function isInBounds(board: EditorBoard, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < board.width && y < board.height;
}

export function getCell(board: EditorBoard, x: number, y: number): EditorCell {
  return assertEditorCell(board.cells[boardIndex(board, x, y)]);
}

export function setCell(
  board: EditorBoard,
  x: number,
  y: number,
  cell: EditorCell,
): void {
  board.cells[boardIndex(board, x, y)] = assertEditorCell(cell);
}

export function cellsEqual(left: EditorCell, right: EditorCell): boolean {
  return left === right;
}

export function cellDirection(cell: EditorCell): Direction {
  switch (cell) {
    case EditorCell.PlayerUp:
    case EditorCell.GhostUp:
      return Direction.UP;
    case EditorCell.PlayerRight:
    case EditorCell.GhostRight:
      return Direction.RIGHT;
    case EditorCell.PlayerDown:
    case EditorCell.GhostDown:
      return Direction.DOWN;
    case EditorCell.PlayerLeft:
    case EditorCell.GhostLeft:
      return Direction.LEFT;
    default:
      return Direction.RIGHT;
  }
}

export function countBoardStats(board: EditorBoard): BoardStats {
  assertValidBoard(board);
  const stats: BoardStats = {
    empty: 0,
    walls: 0,
    pellets: 0,
    powerPellets: 0,
    players: 0,
    ghosts: 0,
  };

  for (const cell of board.cells) {
    switch (cell) {
      case EditorCell.Empty:
        stats.empty += 1;
        break;
      case EditorCell.Wall:
        stats.walls += 1;
        break;
      case EditorCell.PlayerUp:
      case EditorCell.PlayerRight:
      case EditorCell.PlayerDown:
      case EditorCell.PlayerLeft:
        stats.players += 1;
        break;
      case EditorCell.GhostUp:
      case EditorCell.GhostRight:
      case EditorCell.GhostDown:
      case EditorCell.GhostLeft:
        stats.ghosts += 1;
        break;
      case EditorCell.Pellet:
        stats.pellets += 1;
        break;
      case EditorCell.PowerPellet:
        stats.powerPellets += 1;
        break;
    }
  }

  return stats;
}

export function incrementStats(
  stats: BoardStats,
  removed: EditorCell,
  added: EditorCell,
): BoardStats {
  const next = { ...stats };
  applyStatDelta(next, removed, -1);
  applyStatDelta(next, added, 1);
  return next;
}

function directionToChar(direction: Direction): "U" | "R" | "D" | "L" {
  switch (direction) {
    case Direction.UP:
      return "U";
    case Direction.RIGHT:
      return "R";
    case Direction.DOWN:
      return "D";
    case Direction.LEFT:
      return "L";
  }
}

function cellToAscii2d(cell: EditorCell): string {
  switch (cell) {
    case EditorCell.Empty:
      return "  ";
    case EditorCell.Wall:
      return "##";
    case EditorCell.PlayerUp:
    case EditorCell.PlayerRight:
    case EditorCell.PlayerDown:
    case EditorCell.PlayerLeft:
      return `P${directionToChar(cellDirection(cell))}`;
    case EditorCell.GhostUp:
    case EditorCell.GhostRight:
    case EditorCell.GhostDown:
    case EditorCell.GhostLeft:
      return `G${directionToChar(cellDirection(cell))}`;
    case EditorCell.Pellet:
      return ". ";
    case EditorCell.PowerPellet:
      return "O ";
  }
}

function blockValueToEditorCell(block: BlockValue): EditorCell {
  switch (block.kind) {
    case Block.Empty:
      return EditorCell.Empty;
    case Block.Wall:
      return EditorCell.Wall;
    case Block.Player:
      return createPlayerCell(block.direction);
    case Block.Ghost:
      return createGhostCell(block.direction);
    case Block.Pellet:
      return EditorCell.Pellet;
    case Block.PowerPellet:
      return EditorCell.PowerPellet;
  }
}

function applyStatDelta(stats: BoardStats, cell: EditorCell, delta: number): void {
  switch (cell) {
    case EditorCell.Empty:
      stats.empty += delta;
      break;
    case EditorCell.Wall:
      stats.walls += delta;
      break;
    case EditorCell.Pellet:
      stats.pellets += delta;
      break;
    case EditorCell.PowerPellet:
      stats.powerPellets += delta;
      break;
    case EditorCell.PlayerUp:
    case EditorCell.PlayerRight:
    case EditorCell.PlayerDown:
    case EditorCell.PlayerLeft:
      stats.players += delta;
      break;
    case EditorCell.GhostUp:
    case EditorCell.GhostRight:
    case EditorCell.GhostDown:
    case EditorCell.GhostLeft:
      stats.ghosts += delta;
      break;
  }
}

function assertValidSize(width: number, height: number): void {
  if (!Number.isInteger(width) || !Number.isInteger(height)) {
    throw new Error("Board dimensions must be integers");
  }
  if (width <= 0 || height <= 0) {
    throw new Error("Board dimensions must be positive");
  }
}

function assertValidBoard(board: EditorBoard): void {
  assertValidSize(board.width, board.height);
  const expected = board.width * board.height;
  if (board.cells.length !== expected) {
    throw new Error(`Expected ${expected} cells, got ${board.cells.length}`);
  }
}

function assertEditorCell(value: number | undefined): EditorCell {
  if (
    value === undefined ||
    !Number.isInteger(value) ||
    value < EditorCell.Empty ||
    value > EditorCell.GhostLeft
  ) {
    throw new Error(`Invalid cell code: ${String(value)}`);
  }
  return value;
}
