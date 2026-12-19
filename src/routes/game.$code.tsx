import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Flag, Loader2, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/Logo";
import { Board } from "@/components/chess/Board";
import { RatingDot, RatingPill } from "@/components/chess/RatingBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { winPct } from "@/lib/chess/rating";
import { botPhoto } from "@/lib/chess/botAvatar";
import { BOT_TAGLINE, DIFFICULTIES, botColor, type Color, type GameData } from "@/lib/chess/types";
import { applyPremoves, buildView, canPremove, type PendingMove, type Premove } from "@/lib/chess/view";
import { joinGame, requestBotMove, resign, sendMove } from "@/lib/game.functions";
import { gameQuery, nameKey, unwrap } from "@/lib/gameQuery";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/game/$code")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(gameQuery(params.code)),
  head: ({ params }) => ({
    meta: [
      { title: `Room ${params.code.toUpperCase()} — Skyechess MX` },
      { name: "description", content: "Pertandingan catur langsung di Skyechess MX." },
      { property: "og:title", content: `Room ${params.code.toUpperCase()} — Skyechess MX` },
      { property: "og:description", content: "Gabung dan mainkan pertandingan catur ini." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: GamePage,
  notFoundComponent: MissingRoom,
  errorComponent: RoomError,
});

const MAX_PREMOVES = 12;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <Logo />
      {children}
      <Button asChild>
        <Link to="/">Kembali ke beranda</Link>
      </Button>
    </main>
  );
}

function MissingRoom() {
  const { code } = Route.useParams();
  return (
    <Shell>
      <h1 className="text-2xl font-bold">Room {code.toUpperCase()} tidak ditemukan</h1>
      <p className="text-muted-foreground">Periksa lagi kodenya atau buat room baru.</p>
    </Shell>
  );
}

function RoomError({ error }: ErrorComponentProps) {
  return (
    <Shell>
      <h1 className="text-2xl font-bold">Room gagal dimuat</h1>
      <p className="text-muted-foreground">{error instanceof Error ? error.message : "Coba lagi."}</p>
    </Shell>
  );
}

function PlayerBar(props: {
  name: string;
  color: Color;
  active: boolean;
  thinking: boolean;
  you: boolean;
  /** Photo and level line, set only for the bot. */
  bot?: { photo: string; level: string } | null;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-card px-3 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        {props.bot ? (
          <img
            src={props.bot.photo}
            alt={`Foto ${props.name}`}
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-full object-cover ring-2 ring-primary"
          />
        ) : null}
        <span
          className={cn(
            "shrink-0 rounded-full ring-2 ring-border",
            props.bot ? "size-3" : "size-6",
            props.color === "w" ? "bg-board-light" : "bg-background",
          )}
          title={props.color === "w" ? "Putih" : "Hitam"}
        />
        <div className="min-w-0">
          <span className="block truncate font-display font-bold">{props.name}</span>
          {props.bot && (
            <span className="block truncate text-xs text-muted-foreground">
              {BOT_TAGLINE} · {props.bot.level}
            </span>
          )}
        </div>
        {props.you && <span className="shrink-0 text-xs text-muted-foreground">(kamu)</span>}
      </div>
      {props.thinking ? (
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" /> berpikir
        </span>
      ) : props.active ? (
        <span className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">
          Giliran
        </span>
      ) : null}
    </div>
  );
}

function GamePage() {
  const { code } = Route.useParams();
  const qc = useQueryClient();
  const options = gameQuery(code);
  const { data: game } = useSuspenseQuery({
    ...options,
    refetchInterval: (q) => (q.state.data?.status === "finished" ? false : 1500),
  });

  const [name, setName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<PendingMove | null>(null);
  const [premoves, setPremoves] = useState<Premove[]>([]);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [joinName, setJoinName] = useState("");
  const [copied, setCopied] = useState(false);
  const botTried = useRef(-1);

  useEffect(() => {
    setName(localStorage.getItem(nameKey(code)));
    setReady(true);
  }, [code]);

  const view = useMemo(() => buildView(game, pending), [game, pending]);
  const turn = view.chess.turn();

  const myColor: Color | null = useMemo(() => {
    if (game.mode === "ai") return botColor(game) === "w" ? "b" : "w";
    if (!name) return null;
    const n = name.toLowerCase();
    if (game.white.name.toLowerCase() === n) return "w";
    if (game.black?.name.toLowerCase() === n) return "b";
    return null;
  }, [game, name]);

  const active = game.status === "active";
  const canMoveNow = active && !!myColor && turn === myColor && !pending;

  const store = useCallback(
    async (g: GameData) => {
      await qc.cancelQueries({ queryKey: options.queryKey });
      qc.setQueryData(options.queryKey, g);
    },
    [qc, options.queryKey],
  );

  const moveFn = useServerFn(sendMove);
  const botFn = useServerFn(requestBotMove);
  const resignFn = useServerFn(resign);
  const joinFn = useServerFn(joinGame);

  const moving = useMutation({
    mutationFn: async (m: PendingMove) =>
      unwrap(
        await moveFn({
          data: {
            code,
            name: game.mode === "ai" ? null : name,
            from: m.from,
            to: m.to,
            promotion: (m.promotion as "q" | "r" | "b" | "n" | null) ?? null,
          },
        }),
      ),
    onSuccess: async (g) => {
      await store(g);
      setPending(null);
    },
    onError: (e: Error) => {
      toast.error(e.message);
      setPending(null);
      setPremoves([]);
      void qc.invalidateQueries({ queryKey: options.queryKey });
    },
  });

  const bot = useMutation({
    mutationFn: async () => unwrap(await botFn({ data: { code } })),
    onSuccess: store,
    onError: () => {
      window.setTimeout(() => {
        botTried.current = -1;
        void qc.invalidateQueries({ queryKey: options.queryKey });
      }, 2500);
    },
  });

  const resigning = useMutation({
    mutationFn: async () =>
      unwrap(await resignFn({ data: { code, name: game.mode === "ai" ? null : name } })),
    onSuccess: store,
    onError: (e: Error) => toast.error(e.message),
  });

  const joining = useMutation({
    mutationFn: async (n: string) => unwrap(await joinFn({ data: { code, name: n } })),
    onSuccess: async (g, n) => {
      localStorage.setItem(nameKey(code), n);
      setName(n);
      await store(g);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // The bot answers whenever it is its turn in a bot game.
  const botMutate = bot.mutate;
  useEffect(() => {
    if (game.mode !== "ai" || game.status !== "active" || pending) return;
    const toMove: Color = game.moves.length % 2 === 0 ? "w" : "b";
    if (toMove !== botColor(game) || botTried.current === game.moves.length) return;
    botTried.current = game.moves.length;
    botMutate();
  }, [game, pending, botMutate]);

  const mutateMove = moving.mutate;
  const submit = useCallback(
    (from: string, to: string, promotion: string | null) => {
      const m: PendingMove = { from, to, promotion, base: game.moves.length };
      setPending(m);
      mutateMove(m);
    },
    [game.moves.length, mutateMove],
  );

  const legal = (from: string, to: string) =>
    view.chess.moves({ verbose: true }).filter((m) => m.from === from && m.to === to);

  // The oldest premove fires as soon as the turn comes back. If it is no longer legal the whole queue is dropped.
  useEffect(() => {
    const next = premoves[0];
    if (!next || !canMoveNow) return;
    const first = view.chess
      .moves({ verbose: true })
      .find((m) => m.from === next.from && m.to === next.to);
    if (!first) {
      setPremoves([]);
      return;
    }
    setPremoves((q) => q.slice(1));
    submit(next.from, next.to, first.promotion ? "q" : null);
  }, [premoves, canMoveNow, view, submit]);

  useEffect(() => {
    if (!active) setPremoves([]);
  }, [active]);

  const shownPieces = useMemo(
    () => (myColor ? applyPremoves(view.pieces, premoves, myColor) : view.pieces),
    [view.pieces, premoves, myColor],
  );

  const onMove = (from: string, to: string) => {
    if (!myColor || !active) return;
    if (canMoveNow && premoves.length === 0) {
      const first = legal(from, to)[0];
      if (!first) return;
      if (first.promotion) setPromo({ from, to });
      else submit(from, to, null);
      return;
    }
    const piece = shownPieces.find((p) => p.square === from);
    if (!piece || piece.color !== myColor || !canPremove(piece, to) || premoves.length >= MAX_PREMOVES) return;
    setPremoves([...premoves, { from, to }]);
  };

  const targetsFor = (sq: string) =>
    canMoveNow && premoves.length === 0
      ? view.chess
          .moves({ verbose: true })
          .filter((m) => m.from === sq)
          .map((m) => m.to)
      : [];

  const last = game.moves.at(-1) ?? null;
  const shownLast = view.pendingApplied && pending ? { from: pending.from, to: pending.to } : last;
  const orientation: Color = myColor ?? "w";
  const topColor: Color = orientation === "w" ? "b" : "w";
  const playerName = (c: Color) => (c === "w" ? game.white.name : (game.black?.name ?? "Menunggu lawan…"));
  const botSide = botColor(game);
  const botThinking = active && !!botSide && turn === botSide;
  const botInfo = (c: Color) => {
    if (c !== botSide) return null;
    const d = game.difficulty ? DIFFICULTIES[game.difficulty] : null;
    return { photo: botPhoto(game.difficulty), level: d ? `${d.label} · Elo ${d.elo}` : "Bot" };
  };
  const whiteShare = game.analysis ? winPct(game.analysis) : 50;
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/game/${game.code}`;

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    toast.success("Link room disalin.");
    window.setTimeout(() => setCopied(false), 1500);
  };

  const onJoin = (e: FormEvent) => {
    e.preventDefault();
    const n = joinName.trim();
    if (!n) {
      toast.error("Nama wajib diisi.");
      return;
    }
    joining.mutate(n);
  };

  const rows: { no: number; w: (typeof game.moves)[number] | null; b: (typeof game.moves)[number] | null }[] = [];
  for (let i = 0; i < game.moves.length; i += 2) {
    rows.push({ no: i / 2 + 1, w: game.moves[i] ?? null, b: game.moves[i + 1] ?? null });
  }

  const needsJoin = ready && game.mode === "player" && !myColor;

  return (
    <main className="mx-auto max-w-5xl px-3 py-4">
      <header className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <Logo />
        <button
          type="button"
          onClick={copy}
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-secondary px-3 py-1.5 font-display text-sm font-bold tracking-widest text-primary"
          aria-label="Salin link room"
        >
          {game.code}
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </button>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="mx-auto w-full max-w-[min(100%,calc(100vh-13rem))] space-y-2">
          <PlayerBar
            name={playerName(topColor)}
            color={topColor}
            active={active && turn === topColor}
            thinking={botThinking && topColor === botSide}
            you={myColor === topColor && game.mode === "player"}
            bot={botInfo(topColor)}
          />
          <div className="relative">
            <Board
              pieces={shownPieces}
              orientation={orientation}
              myColor={active ? myColor : null}
              targetsFor={targetsFor}
              lastMove={shownLast ? { from: shownLast.from, to: shownLast.to } : null}
              premoves={premoves}
              checkSquare={view.checkSquare}
              badge={last && !pending ? { square: last.to, rating: last.rating } : null}
              onMove={onMove}
              onCancelPremove={() => setPremoves([])}
            />
            {promo && (
              <div className="absolute inset-0 z-40 flex items-center justify-center rounded-lg bg-background/70">
                <div className="rounded-2xl border border-border bg-card p-3 text-center">
                  <p className="mb-2 text-sm font-semibold">Pilih promosi</p>
                  <div className="flex gap-2">
                    {(["q", "r", "b", "n"] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className="rounded-xl bg-board-light p-1 transition hover:scale-110"
                        onClick={() => {
                          submit(promo.from, promo.to, p);
                          setPromo(null);
                        }}
                      >
                        <img src={`/pieces/${myColor ?? "w"}${p.toUpperCase()}.svg`} alt={p} className="size-12" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
          {premoves.length > 0 && (
            <div
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-destructive bg-card px-3 py-2"
              data-testid="premove-bar"
            >
              <p className="min-w-0 truncate text-sm">
                <span className="font-bold">Premove ({premoves.length}):</span>{" "}
                {premoves.map((p) => `${p.from.toUpperCase()}→${p.to.toUpperCase()}`).join(", ")}
              </p>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant="secondary" onClick={() => setPremoves((q) => q.slice(0, -1))}>
                  <Undo2 /> Undo
                </Button>
                <Button size="sm" variant="outline" onClick={() => setPremoves([])}>
                  <X /> Cancel
                </Button>
              </div>
            </div>
          )}
          <div
            className="h-2 overflow-hidden rounded-full bg-background ring-1 ring-border"
            role="img"
            aria-label={`Peluang Putih ${Math.round(whiteShare)}%`}
          >
            <div className="h-full bg-board-light transition-[width] duration-500" style={{ width: `${whiteShare}%` }} />
          </div>
          <PlayerBar
            name={playerName(orientation)}
            color={orientation}
            active={active && turn === orientation}
            thinking={botThinking && orientation === botSide}
            you={myColor === orientation && game.mode === "player"}
            bot={botInfo(orientation)}
          />
        </div>

        <aside className="space-y-3">
          {game.result && (
            <section className="rounded-2xl bg-gold p-4 text-primary-foreground" data-testid="result">
              <h2 className="text-lg font-bold">Pertandingan selesai</h2>
              <p className="mt-1 font-semibold">{game.result.message}</p>
              <Button asChild variant="secondary" className="mt-3 w-full">
                <Link to="/">Main lagi</Link>
              </Button>
            </section>
          )}

          {game.status === "waiting" && (
            <section className="rounded-2xl border border-border bg-card p-4 text-center">
              <h2 className="text-lg font-bold">Menunggu lawan</h2>
              <p className="mt-1 text-sm text-muted-foreground">Bagikan kode ini atau link room.</p>
              <p className="mt-3 font-display text-4xl font-bold tracking-[0.25em] text-aurora">{game.code}</p>
              <Button onClick={copy} variant="secondary" className="mt-3 w-full">
                <Copy /> Salin link undangan
              </Button>
            </section>
          )}

          {needsJoin && (
            <section className="rounded-2xl border border-primary bg-card p-4">
              <h2 className="text-lg font-bold">
                {game.black ? "Masuk sebagai pemain" : `Gabung melawan ${game.white.name}`}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {game.black
                  ? "Kamu sedang menonton. Pemain room ini bisa masuk lagi dengan namanya."
                  : "Isi nama untuk mulai bermain sebagai Hitam."}
              </p>
              <form onSubmit={onJoin} className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <Input
                  aria-label="Nama kamu"
                  value={joinName}
                  maxLength={20}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="Nama kamu"
                />
                <Button type="submit" disabled={joining.isPending}>
                  Gabung
                </Button>
              </form>
            </section>
          )}

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
              Langkah terakhir
            </h2>
            {last ? (
              <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="last-move">
                <span className="font-display text-2xl font-bold">{last.san}</span>
                <RatingPill rating={last.rating} />
                <span className="w-full text-sm text-muted-foreground">oleh {last.by}</span>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Belum ada langkah. Putih melangkah dulu.</p>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Riwayat</h2>
            {rows.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Kosong.</p>
            ) : (
              <ol className="mt-2 max-h-56 space-y-1 overflow-y-auto text-sm">
                {rows.map((r) => (
                  <li key={r.no} className="grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1">
                    <span className="text-muted-foreground">{r.no}.</span>
                    {[r.w, r.b].map((m, i) =>
                      m ? (
                        <span key={i} className="flex items-center gap-1.5 font-semibold">
                          <RatingDot rating={m.rating} /> {m.san}
                        </span>
                      ) : (
                        <span key={i} />
                      ),
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>

          {active && myColor && (
            <Button
              variant="outline"
              className="w-full"
              disabled={resigning.isPending}
              onClick={() => resigning.mutate()}
            >
              <Flag /> Menyerah
            </Button>
          )}
        </aside>
      </div>
    </main>
  );
}
