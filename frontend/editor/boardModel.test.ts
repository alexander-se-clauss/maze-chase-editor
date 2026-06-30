import { describe, expect, test } from "bun:test";

import { Block, Direction } from "../game/engine/board.ts";
import { fromAscii2d } from "../game/engine/ascii2d.ts";
import {
  EditorCell,
  parseEditorBoard,
  serializeEditorBoard,
  type EditorBoard,
} from "./boardModel.ts";

describe("editor board serialization", () => {
  test("round-trips every supported cell code", () => {
    const board: EditorBoard = {
      width: 12,
      height: 1,
      cells: Uint8Array.from([
        EditorCell.Empty,
        EditorCell.Wall,
        EditorCell.Pellet,
        EditorCell.PowerPellet,
        EditorCell.PlayerUp,
        EditorCell.PlayerRight,
        EditorCell.PlayerDown,
        EditorCell.PlayerLeft,
        EditorCell.GhostUp,
        EditorCell.GhostRight,
        EditorCell.GhostDown,
        EditorCell.GhostLeft,
      ]),
    };

    const ascii2d = serializeEditorBoard(board);

    expect(ascii2d).toBe("  ##. O PUPRPDPLGUGRGDGL\n");
    const restored = parseEditorBoard(ascii2d);
    expect(restored.width).toBe(board.width);
    expect(restored.height).toBe(board.height);
    expect([...restored.cells]).toEqual([...board.cells]);
  });

  test("serialized output decodes through the engine parser to matching blocks", () => {
    const board: EditorBoard = {
      width: 6,
      height: 2,
      cells: Uint8Array.from([
        EditorCell.Empty,
        EditorCell.Wall,
        EditorCell.Pellet,
        EditorCell.PowerPellet,
        EditorCell.PlayerUp,
        EditorCell.PlayerRight,
        EditorCell.PlayerDown,
        EditorCell.PlayerLeft,
        EditorCell.GhostUp,
        EditorCell.GhostRight,
        EditorCell.GhostDown,
        EditorCell.GhostLeft,
      ]),
    };

    const engineBoard = fromAscii2d(serializeEditorBoard(board));

    expect(engineBoard.width).toBe(6);
    expect(engineBoard.height).toBe(2);
    expect(engineBoard.getBlock(0, 0)).toEqual({ kind: Block.Empty });
    expect(engineBoard.getBlock(1, 0)).toEqual({ kind: Block.Wall });
    expect(engineBoard.getBlock(2, 0)).toEqual({ kind: Block.Pellet });
    expect(engineBoard.getBlock(3, 0)).toEqual({ kind: Block.PowerPellet });
    expect(engineBoard.getBlock(4, 0)).toEqual({ kind: Block.Player, direction: Direction.UP });
    expect(engineBoard.getBlock(5, 0)).toEqual({ kind: Block.Player, direction: Direction.RIGHT });
    expect(engineBoard.getBlock(0, 1)).toEqual({ kind: Block.Player, direction: Direction.DOWN });
    expect(engineBoard.getBlock(1, 1)).toEqual({ kind: Block.Player, direction: Direction.LEFT });
    expect(engineBoard.getBlock(2, 1)).toEqual({ kind: Block.Ghost, direction: Direction.UP });
    expect(engineBoard.getBlock(3, 1)).toEqual({ kind: Block.Ghost, direction: Direction.RIGHT });
    expect(engineBoard.getBlock(4, 1)).toEqual({ kind: Block.Ghost, direction: Direction.DOWN });
    expect(engineBoard.getBlock(5, 1)).toEqual({ kind: Block.Ghost, direction: Direction.LEFT });
  });
});
