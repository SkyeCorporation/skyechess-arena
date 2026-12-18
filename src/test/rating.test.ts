import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";

import { classifyMove, isSacrifice, winPct, type ClassifyInput } from "@/lib/chess/rating";

const base: ClassifyInput = {
  before: 50,
  after: 50,
  isBest: false,
  sacrifice: false,
  forced: false,
  checkmate: false,
  previous: null,
};

describe("move rating", () => {
  it("rates the engine's first choice as Best Move", () => {
    expect(classifyMove({ ...base, isBest: true })).toBe("best");
  });
  it("rates a sound sacrifice as Brilliant", () => {
    expect(classifyMove({ ...base, isBest: true, sacrifice: true, before: 60, after: 60 })).toBe("brilliant");
  });
  it("rates a risky but playable sacrifice as Tricky", () => {
    expect(classifyMove({ ...base, sacrifice: true, before: 55, after: 49 })).toBe("tricky");
  });
  it("rates punishing an opponent's blunder with the best move as Great", () => {
    expect(classifyMove({ ...base, isBest: true, before: 80, after: 80, previous: "blunder" })).toBe("great");
  });
  it("grades by how much winning chance is lost", () => {
    expect(classifyMove({ ...base, before: 50, after: 49 })).toBe("excellent");
    expect(classifyMove({ ...base, before: 50, after: 46 })).toBe("good");
    expect(classifyMove({ ...base, before: 50, after: 42 })).toBe("inaccuracy");
    expect(classifyMove({ ...base, before: 50, after: 35 })).toBe("mistake");
    expect(classifyMove({ ...base, before: 50, after: 20 })).toBe("blunder");
  });
  it("rates a missed punishment as Miss and an only move as Forced", () => {
    expect(classifyMove({ ...base, before: 85, after: 60, previous: "blunder" })).toBe("miss");
    expect(classifyMove({ ...base, forced: true, before: 50, after: 10 })).toBe("forced");
  });
  it("turns engine scores into winning chances", () => {
    expect(winPct({ cp: 0, mate: null })).toBe(50);
    expect(winPct({ cp: null, mate: 2 })).toBe(100);
    expect(winPct({ cp: null, mate: -1 })).toBe(0);
    expect(winPct({ cp: 300, mate: null })).toBeGreaterThan(70);
  });
  it("detects a queen left where a pawn can take it", () => {
    const chess = new Chess("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2");
    const mv = chess.move("Qh5");
    expect(isSacrifice(chess, mv)).toBe(false);
    const chess2 = new Chess("rnbqkbnr/pppp1p1p/6p1/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2");
    const mv2 = chess2.move("Qh5");
    expect(isSacrifice(chess2, mv2)).toBe(true);
  });
});
