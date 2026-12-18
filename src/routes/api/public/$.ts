import { createFileRoute } from "@tanstack/react-router";

import { handleApi } from "@/lib/api.server";

// Same game API under the prefix that stays reachable for outside callers such as a
// WhatsApp bot. Callers are identified by room code and player name.
const run = ({ request, params }: { request: Request; params: { _splat?: string } }) =>
  handleApi(request, params._splat ?? "", "/api/public");

export const Route = createFileRoute("/api/public/$")({
  server: { handlers: { GET: run, POST: run, OPTIONS: run } },
});
