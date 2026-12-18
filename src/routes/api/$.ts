import { createFileRoute } from "@tanstack/react-router";

import { handleApi } from "@/lib/api.server";

const run = ({ request, params }: { request: Request; params: { _splat?: string } }) =>
  handleApi(request, params._splat ?? "", "/api");

export const Route = createFileRoute("/api/$")({
  server: { handlers: { GET: run, POST: run, OPTIONS: run } },
});
