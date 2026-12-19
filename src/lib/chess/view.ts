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

export interface Premove {
  from: string;
  to: string;
}

/** Whether a piece could ever travel from its square to `to`, ignoring what stands in between. */
export function canPremove(piece: PieceView, to: string): boolean {
  const from = piece.square;
  if (from === to) return false;
  const df = Math.abs(to.charCodeAt(0) - from.charCodeAt(0));
  const step = Number(to[1]) - Number(from[1]);
  const dr = Math.abs(step);
  const straight = df === 0 || dr === 0;
  const diagonal = df === dr;
  switch (piece.type) {
    case "n":
      return (df === 1 && dr === 2) || (df === 2 && dr === 1);
    case "b":
      return diagonal;
    case "r":
      return straight;
    case "q":
      return straight || diagonal;
    case "k": {
      const home = piece.color === "w" ? "e1" : "e8";
      return Math.max(df, dr) === 1 || (from === home && dr === 0 && df === 2);
    }
    default: {
      const dir = piece.color === "w" ? 1 : -1;
      const start = piece.color === "w" ? "2" : "7";
      if (df === 1) return step === dir;
      return df === 0 && (step === dir || (step === 2 * dir && from[1] === start));
    }
  }
}

/** The board as it would look once every queued premove has been played, so more can be stacked on top. */
export function applyPremoves(pieces: PieceView[], premoves: Premove[], color: Color): PieceView[] {
  if (premoves.length === 0) return pieces;
  const board = new Map(pieces.map((p) => [p.square, p]));
  for (const pm of premoves) {
    const p = board.get(pm.from);
    if (!p || p.color !== color) break;
    board.delete(pm.from);
    const promotes = p.type === "p" && (pm.to[1] === "8" || pm.to[1] === "1");
    board.set(pm.to, { ...p, square: pm.to, type: promotes ? "q" : p.type });
    if (p.type === "k" && Math.abs(pm.to.charCodeAt(0) - pm.from.charCodeAt(0)) === 2) {
      const rank = pm.from[1];
      const short = pm.to[0] === "g";
      const rookFrom = `${short ? "h" : "a"}${rank}`;
      const rook = board.get(rookFrom);
      if (rook && rook.type === "r" && rook.color === color) {
        board.delete(rookFrom);
        const rookTo = `${short ? "f" : "d"}${rank}`;
        board.set(rookTo, { ...rook, square: rookTo });
      }
    }
  }
  return [...board.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}
