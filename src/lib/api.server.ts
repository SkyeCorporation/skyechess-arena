import { Chess } from "chess.js";

import calmPhoto from "@/assets/esdeath-calm.jpg.asset.json";
import fiercePhoto from "@/assets/esdeath-fierce.jpg.asset.json";

import { renderGameImage } from "./boardImage.server";
import { RATING_META } from "./chess/rating";
import {
  BOT_NAME,
  BOT_TAGLINE,
  DIFFICULTIES,
  botColor,
  botTier,
  isDifficulty,
  type Color,
  type GameData,
  type MoveRecord,
} from "./chess/types";
import {
  GameError,
  cleanCode,
  colorName,
  createAiGame,
  createPlayerGame,
  getGame,
  joinPlayerGame,
  playBot,
  playMove,
  resignGame,
} from "./game.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS });
}

function originOf(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${host.startsWith("localhost") ? "http" : proto}://${host}`;
}

function moveView(m: MoveRecord | null | undefined) {
  if (!m) return null;
  const meta = RATING_META[m.rating];
  return {
    nomor: Math.ceil(m.ply / 2),
    warna: colorName(m.color),
    oleh: m.by,
    san: m.san,
    dari: m.from.toUpperCase(),
    ke: m.to.toUpperCase(),
    rating: meta.label,
    simbol: meta.symbol,
  };
}

function view(game: GameData, origin: string, base: string, message: string, extra: Record<string, unknown> = {}) {
  const chess = new Chess(game.fen);
  const turn = chess.turn();
  const botSide = botColor(game);
  const level = game.difficulty ? DIFFICULTIES[game.difficulty] : null;
  const photo = botTier(game.difficulty) === "fierce" ? fiercePhoto : calmPhoto;
  return {
    success: true,
    message,
    room: game.code,
    mode: game.mode === "ai" ? "vsai" : "vsplayer",
    level: game.difficulty,
    status: game.status,
    giliran: game.status === "active" ? colorName(turn) : null,
    giliranNama:
      game.status === "active" ? (turn === "w" ? game.white.name : (game.black?.name ?? null)) : null,
    skak: chess.inCheck(),
    pemain: { putih: game.white.name, hitam: game.black?.name ?? null },
    warnaKamu: botSide ? colorName(botSide === "w" ? "b" : "w") : null,
    bot: botSide
      ? {
          nama: `${BOT_NAME} — ${BOT_TAGLINE}`,
          level: level?.label ?? null,
          elo: level?.elo ?? null,
          warna: colorName(botSide),
          foto: `${origin}${photo.url}`,
        }
      : null,
    langkahTerakhir: moveView(game.moves.at(-1)),
    jumlahLangkah: game.moves.length,
    fen: game.fen,
    selesai: game.status === "finished",
    hasil: game.result
      ? {
          pemenang: game.result.winnerName,
          warna: game.result.winner ? colorName(game.result.winner) : null,
          alasan: game.result.reason,
          pesan: game.result.message,
        }
      : null,
    gambar: `${origin}${base}/getSession?room=${game.code}&v=${game.moves.length}`,
    link: `${origin}/game/${game.code}`,
    ...extra,
  };
}

async function params(request: Request): Promise<URLSearchParams> {
  const q = new URL(request.url).searchParams;
  if (request.method === "POST") {
    try {
      const body: unknown = await request.json();
      if (body && typeof body === "object") {
        for (const [k, v] of Object.entries(body)) {
          if (typeof v === "string" || typeof v === "number") q.set(k, String(v));
        }
      }
    } catch {
      // no JSON body: query string only
    }
  }
  return q;
}

/** Handles every public game endpoint. `base` is the URL prefix the request came in on. */
export async function handleApi(request: Request, splat: string, base: string): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const path = splat.replace(/^\/+|\/+$/g, "").toLowerCase();
  const origin = originOf(request);
  try {
    const q = await params(request);
    const get = (...keys: string[]) => {
      for (const k of keys) {
        const v = q.get(k);
        if (v) return v;
      }
      return "";
    };
    const room = () => get("room", "code", "kode");

    switch (path) {
      case "vsai/creategame": {
        const mode = (get("mode", "level") || "easy").toLowerCase();
        if (!isDifficulty(mode)) throw new GameError("mode harus easy, normal, hard atau champion.");
        const want = get("warna", "color").toLowerCase();
        const side: Color | null =
          want === "putih" || want === "white" || want === "w"
            ? "w"
            : want === "hitam" || want === "black" || want === "b"
              ? "b"
              : null;
        if (want && !side && want !== "acak" && want !== "random") {
          throw new GameError("warna harus putih, hitam atau acak.");
        }
        let game = await createAiGame(mode, get("name", "nama") || null, side);
        const mine: Color = botColor(game) === "w" ? "b" : "w";
        let message = `Game melawan ${BOT_NAME} (${DIFFICULTIES[mode].label}, Elo ${DIFFICULTIES[mode].elo}) dibuat. Kamu ${colorName(mine)}.`;
        if (mine === "b") {
          // The bot is White, so it opens the game before the reply goes out.
          game = await playBot(game.code);
          const first = game.moves.at(-1);
          message += first ? ` ${BOT_NAME} membuka dengan ${first.san}. Giliranmu.` : "";
        } else {
          message += " Silakan melangkah.";
        }
        return json(view(game, origin, base, message, { langkahBot: moveView(game.moves.at(-1)) }));
      }
      case "vsplayer/creategame": {
        const game = await createPlayerGame(get("name", "nama"));
        return json(
          view(game, origin, base, `Room ${game.code} dibuat. Bagikan kode atau link untuk mengundang lawan.`, {
            kode: game.code,
            linkJoin: `${origin}/game/${game.code}`,
          }),
        );
      }
      case "vsplayer/joingame": {
        const game = await joinPlayerGame(room(), get("name", "nama"));
        return json(view(game, origin, base, `Berhasil masuk room ${game.code}. ${game.white.name} (Putih) melangkah dulu.`));
      }
      case "vsai/move":
      case "vsplayer/move": {
        const ai = path.startsWith("vsai");
        const current = await getGame(room());
        if ((current.mode === "ai") !== ai) {
          throw new GameError(`Room ini memakai api/${current.mode === "ai" ? "vsai" : "vsplayer"}/move.`);
        }
        const out = await playMove({
          code: room(),
          name: get("name", "nama") || null,
          from: get("petak", "from", "dari"),
          to: get("ke", "to"),
          promotion: get("promosi", "promotion") || null,
          autoBot: true,
        });
        const meta = RATING_META[out.move.rating];
        let message = `${out.move.by} memainkan ${out.move.san} (${meta.label}).`;
        if (out.botMove) {
          message += ` ${out.botMove.by} membalas ${out.botMove.san} (${RATING_META[out.botMove.rating].label}).`;
        }
        if (out.game.result) message += ` ${out.game.result.message} Sesi berakhir.`;
        return json(
          view(out.game, origin, base, message, {
            langkahKamu: moveView(out.move),
            langkahBot: moveView(out.botMove),
          }),
        );
      }
      case "vsai/resign":
      case "vsplayer/resign": {
        const game = await resignGame(room(), get("name", "nama") || null);
        return json(view(game, origin, base, `${game.result?.message ?? ""} Sesi berakhir.`));
      }
      case "getsession": {
        const game = await getGame(room());
        if (get("format") === "json") {
          return json(
            view(game, origin, base, game.result?.message ?? "Sesi aktif.", {
              riwayat: game.moves.map((m) => moveView(m)),
            }),
          );
        }
        const flip = get("flip", "balik");
        // By default the board is drawn from the visitor's side in a bot game.
        const png = await renderGameImage(game, flip ? flip === "1" : botColor(game) === "w");
        return new Response(png as BodyInit, {
          headers: { ...CORS, "Content-Type": "image/png", "Content-Length": String(png.length) },
        });
      }
      default:
        return json({ success: false, error: `Endpoint api/${splat} tidak ada.`, dokumentasi: `${origin}/api-docs` }, 404);
    }
  } catch (err) {
    if (err instanceof GameError) {
      return json({ success: false, error: err.message, room: cleanCode(new URL(request.url).searchParams.get("room") ?? "") || null }, err.status);
    }
    console.error(err);
    return json({ success: false, error: "Terjadi gangguan di server." }, 500);
  }
}
