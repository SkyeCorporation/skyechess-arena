import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { GameData } from "./chess/types";
import {
  GameError,
  createAiGame,
  createPlayerGame,
  getGame,
  joinPlayerGame,
  playBot,
  playMove,
  resignGame,
} from "./game.server";

export type GameReply = { ok: true; game: GameData } | { ok: false; error: string };

async function reply(run: () => Promise<GameData>): Promise<GameReply> {
  try {
    return { ok: true, game: await run() };
  } catch (err) {
    if (err instanceof GameError) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: "Terjadi gangguan, coba lagi." };
  }
}

const code = z.string().min(1).max(12);
const name = z.string().min(1).max(40);
const square = z.string().regex(/^[a-h][1-8]$/);

export const fetchGame = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ code }).parse(d))
  .handler(async ({ data }) => {
    try {
      return await getGame(data.code);
    } catch (err) {
      if (err instanceof GameError && err.status === 404) return null;
      throw err;
    }
  });

export const startAiGame = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ difficulty: z.enum(["easy", "normal", "hard", "champion"]) }).parse(d),
  )
  .handler(({ data }) => reply(() => createAiGame(data.difficulty)));

export const startPlayerGame = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ name }).parse(d))
  .handler(({ data }) => reply(() => createPlayerGame(data.name)));

export const joinGame = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code, name }).parse(d))
  .handler(({ data }) => reply(() => joinPlayerGame(data.code, data.name)));

export const sendMove = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        code,
        name: name.nullable(),
        from: square,
        to: square,
        promotion: z.enum(["q", "r", "b", "n"]).nullable(),
      })
      .parse(d),
  )
  .handler(({ data }) => reply(async () => (await playMove(data)).game));

export const requestBotMove = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code }).parse(d))
  .handler(({ data }) => reply(() => playBot(data.code)));

export const resign = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code, name: name.nullable() }).parse(d))
  .handler(({ data }) => reply(() => resignGame(data.code, data.name)));
