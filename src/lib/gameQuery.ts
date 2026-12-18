import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";

import { fetchGame, type GameReply } from "./game.functions";

export const gameQuery = (code: string) =>
  queryOptions({
    queryKey: ["game", code.toUpperCase()],
    queryFn: async () => {
      const game = await fetchGame({ data: { code } });
      if (!game) throw notFound();
      return game;
    },
  });

export function unwrap(reply: GameReply) {
  if (!reply.ok) throw new Error(reply.error);
  return reply.game;
}

export const nameKey = (code: string) => `skyechess:name:${code.toUpperCase()}`;
