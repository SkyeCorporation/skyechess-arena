import { describe, expect, it } from "vitest";

import { botColor, botTier } from "@/lib/chess/types";
import { applyPremoves, canPremove, type PieceView } from "@/lib/chess/view";

const piece = (square: string, type: string, color: "w" | "b" = "w"): PieceView => ({
  id: square,
  square,
  type,
  color,
});

describe("premove bertingkat", () => {
  it("premove kedua dihitung dari posisi setelah premove pertama", () => {
    const start = [piece("g1", "n"), piece("e2", "p"), piece("e7", "p", "b")];
    const after = applyPremoves(
      start,
      [
        { from: "g1", to: "f3" },
        { from: "f3", to: "e5" },
      ],
      "w",
    );
    expect(after.find((p) => p.id === "g1")?.square).toBe("e5");
    expect(after.find((p) => p.id === "e2")?.square).toBe("e2");
  });

  it("premove rokade ikut memindahkan benteng", () => {
    const after = applyPremoves([piece("e1", "k"), piece("h1", "r")], [{ from: "e1", to: "g1" }], "w");
    expect(after.find((p) => p.id === "h1")?.square).toBe("f1");
  });

  it("hanya menerima arah gerak bidak yang mungkin", () => {
    expect(canPremove(piece("g1", "n"), "f3")).toBe(true);
    expect(canPremove(piece("g1", "n"), "g3")).toBe(false);
    expect(canPremove(piece("e2", "p"), "e4")).toBe(true);
    expect(canPremove(piece("e3", "p"), "e5")).toBe(false);
    expect(canPremove(piece("e7", "p", "b"), "e5")).toBe(true);
    expect(canPremove(piece("e2", "p"), "d3")).toBe(true);
    expect(canPremove(piece("c1", "b"), "c4")).toBe(false);
  });
});

describe("bot", () => {
  it("foto pertama untuk Easy dan Normal, foto kedua untuk Hard ke atas", () => {
    expect(botTier("easy")).toBe("calm");
    expect(botTier("normal")).toBe("calm");
    expect(botTier("hard")).toBe("fierce");
    expect(botTier("champion")).toBe("fierce");
  });

  it("warna bot mengikuti kursi yang ditempati bot", () => {
    expect(botColor({ mode: "ai", white: { name: "Esdeath AI", bot: true } })).toBe("w");
    expect(botColor({ mode: "ai", white: { name: "Kamu", bot: false } })).toBe("b");
    expect(botColor({ mode: "player", white: { name: "A", bot: false } })).toBeNull();
  });
});
