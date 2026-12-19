import { useMutation } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Code2, Swords, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { botPhoto } from "@/lib/chess/botAvatar";
import { BOT_NAME, BOT_TAGLINE, DIFFICULTIES, type Difficulty } from "@/lib/chess/types";
import { joinGame, startAiGame, startPlayerGame } from "@/lib/game.functions";
import { nameKey, unwrap } from "@/lib/gameQuery";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Skyechess MX — Catur online lawan bot atau teman" },
      {
        name: "description",
        content:
          "Main catur lawan bot Elo 800 sampai 3200 atau undang teman dengan kode room. Setiap langkah dinilai: Brilliant, Best Move, Blunder.",
      },
      { property: "og:title", content: "Skyechess MX — Catur online lawan bot atau teman" },
      {
        property: "og:description",
        content: "Lawan bot Elo 800–3200 atau teman lewat kode room, dengan penilaian setiap langkah.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const LEVELS = Object.entries(DIFFICULTIES) as [Difficulty, (typeof DIFFICULTIES)[Difficulty]][];

function Index() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const startAi = useServerFn(startAiGame);
  const startPlayer = useServerFn(startPlayerGame);
  const join = useServerFn(joinGame);

  const open = (roomCode: string, player?: string) => {
    if (player) localStorage.setItem(nameKey(roomCode), player);
    void navigate({ to: "/game/$code", params: { code: roomCode } });
  };
  const fail = (e: Error) => toast.error(e.message);

  const ai = useMutation({
    mutationFn: async (difficulty: Difficulty) => unwrap(await startAi({ data: { difficulty } })),
    onSuccess: (g) => open(g.code),
    onError: fail,
  });
  const create = useMutation({
    mutationFn: async () => unwrap(await startPlayer({ data: { name: name.trim() } })),
    onSuccess: (g) => open(g.code, g.white.name),
    onError: fail,
  });
  const joining = useMutation({
    mutationFn: async () => unwrap(await join({ data: { code: code.trim(), name: name.trim() } })),
    onSuccess: (g) => open(g.code, name.trim()),
    onError: fail,
  });

  const needName = () => {
    if (name.trim()) return false;
    toast.error("Isi nama dulu sebelum bermain melawan pemain.");
    return true;
  };
  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!needName()) create.mutate();
  };
  const onJoin = (e: FormEvent) => {
    e.preventDefault();
    if (needName()) return;
    if (!code.trim()) {
      toast.error("Masukkan kode room.");
      return;
    }
    joining.mutate();
  };
  const busy = ai.isPending || create.isPending || joining.isPending;

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-6">
      <header className="flex items-center justify-between">
        <Logo />
        <Link
          to="/api-docs"
          className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <Code2 className="size-4" /> API
        </Link>
      </header>

      <section className="py-10 text-center sm:py-14">
        <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary">
          <Swords className="size-3.5" /> Catur online
        </p>
        <h1 className="text-5xl font-bold sm:text-7xl">
          Skyechess <span className="text-aurora">MX</span>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-muted-foreground">
          Lawan bot atau teman. Setiap langkah langsung dinilai — dari Brilliant sampai Blunder.
        </p>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-glow">
          <div className="mb-4 flex items-center gap-3">
            <img
              src={botPhoto("easy")}
              alt={`Foto ${BOT_NAME}`}
              width={44}
              height={44}
              className="size-11 shrink-0 rounded-xl object-cover ring-2 ring-primary"
            />
            <div className="min-w-0">
              <h2 className="text-xl font-bold">Melawan Bot</h2>
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{BOT_NAME}</span> — {BOT_TAGLINE}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {LEVELS.map(([key, d]) => (
              <button
                key={key}
                type="button"
                disabled={busy}
                onClick={() => ai.mutate(key)}
                className="group rounded-xl border border-border bg-secondary p-3 text-left transition hover:-translate-y-0.5 hover:border-primary disabled:opacity-60"
              >
                <img
                  src={botPhoto(key)}
                  alt=""
                  width={48}
                  height={48}
                  loading="lazy"
                  className="mb-2 size-12 rounded-full object-cover ring-2 ring-border transition group-hover:ring-primary"
                />
                <span className="block font-display text-lg font-bold">{d.label} bot</span>
                <span className="block text-sm font-semibold text-primary">Elo {d.elo}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{d.blurb}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Warna kamu diacak: bisa Putih, bisa Hitam.</p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              <Users className="size-6" />
            </span>
            <div>
              <h2 className="text-xl font-bold">Melawan Pemain</h2>
              <p className="text-sm text-muted-foreground">Buat room atau gabung dengan kode.</p>
            </div>
          </div>
          <form onSubmit={onCreate} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="name">Nama kamu</Label>
              <Input
                id="name"
                value={name}
                maxLength={20}
                onChange={(e) => setName(e.target.value)}
                placeholder="Wajib diisi"
                autoComplete="nickname"
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              Buat room baru
            </Button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> atau <span className="h-px flex-1 bg-border" />
          </div>
          <form onSubmit={onJoin} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Input
              aria-label="Kode room"
              value={code}
              maxLength={12}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Kode room"
              className="font-display tracking-[0.3em]"
            />
            <Button type="submit" variant="secondary" disabled={busy}>
              Gabung
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}
