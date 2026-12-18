import { Chess, type Square } from "chess.js";

import type { Color, GameData } from "./types";

export interface PieceView {
  id: string;
  square: string;
  type: string;
  color: Color;
}

export interface PendingMove {
  from: string;
  to: string;
  promotion: string | null;
  /** Number of moves the game had when this one was played. */
  base: number;
}

const START_SQUARES = ["1", "2", "7", "8"].flatMap((r) => "abcdefgh".split("").map((f) => f + r));

/**
 * Rebuilds the position from the move list while following each piece from its
 * starting square, so the board can slide pieces instead of redrawing them.
 */
export function buildView(game: GameData, pending: PendingMove | null) {
  const chess = new Chess();
  const ids = new Map<string, string>(START_SQUARES.map((s) => [s, s]));
  const apply = (from: string, to: string, promotion: string | null) => {
    const mv = chess.move(promotion ? { from, to, promotion } : { from, to });
    const id = ids.get(from) ?? from;
    ids.delete(from);
    if (mv.flags.includes("e")) ids.delete(`${to[0]}${from[1]}`);
    ids.set(to, id);
    const rank = from[1];
    if (mv.flags.includes("k")) {
      ids.set(`f${rank}`, ids.get(`h${rank}`) ?? `h${rank}`);
      ids.delete(`h${rank}`);
    } else if (mv.flags.includes("q")) {
      ids.set(`d${rank}`, ids.get(`a${rank}`) ?? `a${rank}`);
      ids.delete(`a${rank}`);
    }
  };
  for (const m of game.moves) apply(m.from, m.to, m.promotion);
  let pendingApplied = false;
  if (pending && pending.base === game.moves.length) {
    try {
      apply(pending.from, pending.to, pending.promotion);
      pendingApplied = true;
    } catch {
      pendingApplied = false;
    }
  }
  const pieces: PieceView[] = [];
  let checkSquare: string | null = null;
  for (const [square, id] of ids) {
    const p = chess.get(square as Square);
    if (!p) continue;
    pieces.push({ id, square, type: p.type, color: p.color });
    if (p.type === "k" && p.color === chess.turn() && chess.inCheck()) checkSquare = square;
  }
  pieces.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { chess, pieces, checkSquare, pendingApplied };
}
