import { Chess, type Move, type Square } from "chess.js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";

import { searchBest } from "./chess/localEngine";
import { classifyMove, isSacrifice, winPctFor } from "./chess/rating";
import {
  BOT_NAME,
  botColor,
  type Analysis,
  type Color,
  type Difficulty,
  type GameData,
  type MoveRecord,
} from "./chess/types";
import { analyze } from "./engine.server";

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const SQUARE = /^[a-h][1-8]$/;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length] ?? "A";
  return out;
}

export function cleanCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

export function cleanName(name: string | null | undefined): string {
  // eslint-disable-next-line no-control-regex
  const n = (name ?? "").replace(/[\u0000-\u001f]/g, "").trim().replace(/\s+/g, " ").slice(0, 20);
  if (!n) throw new GameError("Nama wajib diisi.");
  return n;
}

function sameName(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

export function colorName(c: Color) {
  return c === "w" ? "Putih" : "Hitam";
}

export function replay(game: GameData): Chess {
  const chess = new Chess();
  for (const m of game.moves) {
    chess.move(
      m.promotion
        ? { from: m.from, to: m.to, promotion: m.promotion }
        : { from: m.from, to: m.to },
    );
  }
  return chess;
}

function depthFor(game: GameData) {
  return game.mode === "ai" && game.difficulty === "champion" ? 15 : 12;
}

async function load(rawCode: string): Promise<{ game: GameData; version: number }> {
  const code = cleanCode(rawCode);
  if (!code) throw new GameError("Kode room wajib diisi.");
  const { data, error } = await supabaseAdmin
    .from("games")
    .select("data, version")
    .eq("code", code)
    .maybeSingle();
  if (error) throw new GameError("Gagal membaca sesi.", 500);
  if (!data) throw new GameError(`Room ${code} tidak ditemukan.`, 404);
  return { game: data.data as unknown as GameData, version: data.version };
}

async function insert(game: GameData) {
  const { error } = await supabaseAdmin
    .from("games")
    .insert({ code: game.code, data: game as unknown as NonNullable<Json>, status: game.status });
  if (error) throw new GameError("Gagal membuat sesi.", 500);
}

async function save(game: GameData, version: number) {
  game.updatedAt = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("games")
    .update({
      data: game as unknown as NonNullable<Json>,
      status: game.status,
      version: version + 1,
      updated_at: game.updatedAt,
    })
    .eq("code", game.code)
    .eq("version", version)
    .select("code");
  if (error) throw new GameError("Gagal menyimpan sesi.", 500);
  if (!data || data.length === 0) {
    throw new GameError("Posisi baru saja berubah, coba lagi.", 409);
  }
}

function blank(code: string, mode: GameData["mode"]): GameData {
  const now = new Date().toISOString();
  return {
    code,
    mode,
    difficulty: null,
    white: { name: "Putih", bot: false },
    black: null,
    fen: new Chess().fen(),
    moves: [],
    analysis: null,
    status: "waiting",
    result: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Starts a bot game. The visitor's colour is random unless `side` picks one. */
export async function createAiGame(
  difficulty: Difficulty,
  name?: string | null,
  side?: Color | null,
): Promise<GameData> {
  const game = blank(newCode(), "ai");
  game.difficulty = difficulty;
  const human = { name: name?.trim() ? cleanName(name) : "Kamu", bot: false };
  const bot = { name: BOT_NAME, bot: true };
  const humanColor: Color = side ?? (Math.random() < 0.5 ? "w" : "b");
  game.white = humanColor === "w" ? human : bot;
  game.black = humanColor === "w" ? bot : human;
  game.status = "active";
  await insert(game);
  return game;
}

export async function createPlayerGame(name: string): Promise<GameData> {
  const game = blank(newCode(), "player");
  game.white = { name: cleanName(name), bot: false };
  await insert(game);
  return game;
}

export async function joinPlayerGame(code: string, rawName: string): Promise<GameData> {
  const name = cleanName(rawName);
  const { game, version } = await load(code);
  if (game.mode !== "player") throw new GameError("Room ini adalah pertandingan melawan bot.");
  if (sameName(game.white.name, name)) return game;
  if (game.black) {
    if (sameName(game.black.name, name)) return game;
    throw new GameError("Room sudah penuh.", 409);
  }
  if (game.status === "finished") throw new GameError("Pertandingan sudah berakhir.");
  game.black = { name, bot: false };
  game.status = "active";
  await save(game, version);
  return game;
}

export async function getGame(code: string): Promise<GameData> {
  return (await load(code)).game;
}

function playerOf(game: GameData, color: Color) {
  return color === "w" ? game.white : game.black;
}

function finish(game: GameData, chess: Chess, mover: Color) {
  game.status = "finished";
  if (chess.isCheckmate()) {
    const winnerName = playerOf(game, mover)?.name ?? colorName(mover);
    game.result = {
      winner: mover,
      winnerName,
      reason: "checkmate",
      message: `Skakmat! ${winnerName} (${colorName(mover)}) menang.`,
    };
    return;
  }
  const why = chess.isStalemate()
    ? "pat"
    : chess.isInsufficientMaterial()
      ? "bidak tidak cukup untuk skakmat"
      : chess.isThreefoldRepetition()
        ? "posisi berulang tiga kali"
        : "aturan 50 langkah";
  game.result = {
    winner: null,
    winnerName: null,
    reason: chess.isStalemate() ? "stalemate" : "draw",
    message: `Remis karena ${why}.`,
  };
}

async function performMove(
  game: GameData,
  chess: Chess,
  from: string,
  to: string,
  promotion: string | null,
): Promise<MoveRecord> {
  const mover = chess.turn();
  const before: Analysis = game.analysis ?? (await analyze(chess.fen(), depthFor(game)));
  const forced = chess.moves().length === 1;
  const piece = chess.get(from as Square);
  let promo = promotion;
  if (piece?.type === "p" && (to[1] === "8" || to[1] === "1")) promo = promo ?? "q";
  else promo = null;

  let mv: Move;
  try {
    mv = chess.move(promo ? { from, to, promotion: promo } : { from, to });
  } catch {
    throw new GameError(`Langkah tidak sah: ${from.toUpperCase()} ke ${to.toUpperCase()}.`);
  }

  const over = chess.isGameOver();
  let after: Analysis;
  let afterPct: number;
  if (over) {
    const mate = chess.isCheckmate();
    after = { cp: mate ? null : 0, mate: mate ? (mover === "w" ? 1 : -1) : null, best: null };
    afterPct = mate ? 100 : 50;
  } else {
    after = await analyze(chess.fen(), depthFor(game));
    afterPct = winPctFor(mover, after);
  }

  const uci = mv.from + mv.to + (mv.promotion ?? "");
  const rating = classifyMove({
    before: winPctFor(mover, before),
    after: afterPct,
    isBest: before.best === uci,
    sacrifice: !over && isSacrifice(chess, mv),
    forced,
    checkmate: chess.isCheckmate(),
    previous: game.moves.at(-1)?.rating ?? null,
  });

  const record: MoveRecord = {
    ply: game.moves.length + 1,
    color: mover,
    san: mv.san,
    from: mv.from,
    to: mv.to,
    promotion: mv.promotion ?? null,
    rating,
    by: playerOf(game, mover)?.name ?? colorName(mover),
  };
  game.moves.push(record);
  game.fen = chess.fen();
  game.analysis = after;
  if (over) finish(game, chess, mover);
  return record;
}

function pickBotMove(game: GameData, chess: Chess): { from: string; to: string; promotion: string | null } {
  const legal = chess.moves({ verbose: true });
  const fromUci = (uci: string | null | undefined) => {
    if (!uci) return null;
    const m = legal.find((l) => l.from + l.to + (l.promotion ?? "") === uci);
    return m ?? null;
  };
  const local = (depth: number, noise: number) => searchBest(chess, depth, noise).move;
  const random = () => legal[Math.floor(Math.random() * legal.length)] ?? null;

  let m: Move | null = null;
  const roll = Math.random();
  switch (game.difficulty) {
    case "easy":
      m = roll < 0.3 ? random() : local(1, 180);
      break;
    case "normal":
      m = roll < 0.15 ? local(1, 120) : local(2, 40);
      break;
    case "hard":
      m = roll < 0.15 ? local(2, 0) : fromUci(game.analysis?.best);
      break;
    default:
      m = fromUci(game.analysis?.best);
  }
  m = m ?? local(2, 0) ?? random();
  if (!m) throw new GameError("Bot tidak punya langkah.");
  return { from: m.from, to: m.to, promotion: m.promotion ?? null };
}

async function botTurn(game: GameData, chess: Chess): Promise<MoveRecord> {
  if (!game.analysis) game.analysis = await analyze(chess.fen(), depthFor(game));
  const pick = pickBotMove(game, chess);
  return performMove(game, chess, pick.from, pick.to, pick.promotion);
}

function colorOfCaller(game: GameData, name: string | null | undefined): Color {
  if (game.mode === "ai") return botColor(game) === "w" ? "b" : "w";
  const n = cleanName(name);
  if (sameName(game.white.name, n)) return "w";
  if (game.black && sameName(game.black.name, n)) return "b";
  throw new GameError(`${n} bukan pemain di room ini.`, 403);
}

function assertActive(game: GameData) {
  if (game.status === "waiting") throw new GameError("Menunggu lawan bergabung.");
  if (game.status === "finished") {
    throw new GameError(`Pertandingan sudah berakhir. ${game.result?.message ?? ""}`.trim());
  }
}

export interface MoveInput {
  code: string;
  name?: string | null;
  from: string;
  to: string;
  promotion?: string | null;
  /** Let the bot answer in the same call (used by the API). */
  autoBot?: boolean;
}

export interface MoveOutcome {
  game: GameData;
  move: MoveRecord;
  botMove: MoveRecord | null;
}

export async function playMove(input: MoveInput): Promise<MoveOutcome> {
  const from = input.from.trim().toLowerCase();
  const to = input.to.trim().toLowerCase();
  if (!SQUARE.test(from) || !SQUARE.test(to)) {
    throw new GameError("Petak tidak dikenali. Contoh: petak=E2&ke=E4.");
  }
  const promo = input.promotion?.trim().toLowerCase().charAt(0) || null;
  if (promo && !"qrbn".includes(promo)) throw new GameError("Promosi harus q, r, b atau n.");

  const { game, version } = await load(input.code);
  assertActive(game);
  const color = colorOfCaller(game, input.name);
  const chess = replay(game);
  if (chess.turn() !== color) throw new GameError("Belum giliranmu.", 409);

  const move = await performMove(game, chess, from, to, promo);
  let botMove: MoveRecord | null = null;
  if (input.autoBot && game.mode === "ai" && game.status === "active") {
    botMove = await botTurn(game, chess);
  }
  await save(game, version);
  return { game, move, botMove };
}

/** Plays the bot's move when it is the bot's turn; otherwise returns the game unchanged. */
export async function playBot(code: string): Promise<GameData> {
  const { game, version } = await load(code);
  if (game.mode !== "ai" || game.status !== "active") return game;
  const chess = replay(game);
  if (chess.turn() !== botColor(game)) return game;
  await botTurn(game, chess);
  await save(game, version);
  return game;
}

export async function resignGame(code: string, name?: string | null): Promise<GameData> {
  const { game, version } = await load(code);
  assertActive(game);
  const color = colorOfCaller(game, name);
  const winner: Color = color === "w" ? "b" : "w";
  const winnerName = playerOf(game, winner)?.name ?? colorName(winner);
  game.status = "finished";
  game.result = {
    winner,
    winnerName,
    reason: "resign",
    message: `${playerOf(game, color)?.name ?? colorName(color)} menyerah. ${winnerName} (${colorName(winner)}) menang.`,
  };
  await save(game, version);
  return game;
}
