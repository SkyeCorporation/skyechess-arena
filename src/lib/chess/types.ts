export type Color = "w" | "b";
export type Difficulty = "easy" | "normal" | "hard" | "champion";
export type Rating =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "tricky"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder"
  | "forced";

export interface MoveRecord {
  ply: number;
  color: Color;
  san: string;
  from: string;
  to: string;
  promotion: string | null;
  rating: Rating;
  by: string;
}

/** Engine view of the current position, from White's side. */
export interface Analysis {
  cp: number | null;
  mate: number | null;
  best: string | null;
}

export interface Player {
  name: string;
  bot: boolean;
}

export interface GameResult {
  winner: Color | null;
  winnerName: string | null;
  reason: "checkmate" | "stalemate" | "draw" | "resign";
  message: string;
}

export interface GameData {
  code: string;
  mode: "ai" | "player";
  difficulty: Difficulty | null;
  white: Player;
  black: Player | null;
  fen: string;
  moves: MoveRecord[];
  analysis: Analysis | null;
  status: "waiting" | "active" | "finished";
  result: GameResult | null;
  createdAt: string;
  updatedAt: string;
}

export const DIFFICULTIES: Record<Difficulty, { label: string; elo: number; blurb: string }> = {
  easy: { label: "Easy", elo: 800, blurb: "Santai, sering salah langkah" },
  normal: { label: "Normal", elo: 1600, blurb: "Pemain klub yang solid" },
  hard: { label: "Hard", elo: 2100, blurb: "Tajam dan jarang meleset" },
  champion: { label: "Champion", elo: 3200, blurb: "Mesin terkuat, tanpa ampun" },
};

export const BOT_NAME = "Esdeath AI";
export const BOT_TAGLINE = "Powered by Skye Corporation";

/** Colour the bot plays in a bot game, or null in a player game. */
export function botColor(game: Pick<GameData, "mode" | "white">): Color | null {
  if (game.mode !== "ai") return null;
  return game.white.bot ? "w" : "b";
}

/** Easy and Normal share the calm portrait; Hard and Champion the fierce one. */
export function botTier(d: Difficulty | null): "calm" | "fierce" {
  return d === "hard" || d === "champion" ? "fierce" : "calm";
}

export function isDifficulty(v: string): v is Difficulty {
  return v === "easy" || v === "normal" || v === "hard" || v === "champion";
}
