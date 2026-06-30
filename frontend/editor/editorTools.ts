import { Direction } from "../game/engine/board.ts";
import {
  EMPTY_CELL,
  PELLET_CELL,
  POWER_PELLET_CELL,
  WALL_CELL,
  createGhostCell,
  createPlayerCell,
  type EditorCell,
} from "./boardModel.ts";

export type ToolId =
  | "empty"
  | "wall"
  | "pellet"
  | "powerPellet"
  | "player"
  | "ghost";

export type ToolDefinition = {
  id: ToolId;
  label: string;
};

export type DirectionOption = {
  direction: Direction;
  label: string;
};

export const TOOLS: ToolDefinition[] = [
  { id: "pellet", label: "Carve" },
  { id: "empty", label: "Empty corridor" },
  { id: "wall", label: "Wall" },
  { id: "powerPellet", label: "Power pellet" },
  { id: "player", label: "Player" },
  { id: "ghost", label: "Ghost" },
];

export const DIRECTIONS: DirectionOption[] = [
  { direction: Direction.UP, label: "Up" },
  { direction: Direction.RIGHT, label: "Right" },
  { direction: Direction.DOWN, label: "Down" },
  { direction: Direction.LEFT, label: "Left" },
];

export function toolToCell(tool: ToolId, direction: Direction): EditorCell {
  switch (tool) {
    case "empty":
      return EMPTY_CELL;
    case "wall":
      return WALL_CELL;
    case "pellet":
      return PELLET_CELL;
    case "powerPellet":
      return POWER_PELLET_CELL;
    case "player":
      return createPlayerCell(direction);
    case "ghost":
      return createGhostCell(direction);
  }
}

export function toolNeedsDirection(tool: ToolId): boolean {
  return tool === "player" || tool === "ghost";
}
