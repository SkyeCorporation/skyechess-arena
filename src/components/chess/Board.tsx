import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { RATING_META } from "@/lib/chess/rating";
import type { Color, Rating } from "@/lib/chess/types";
import { cn } from "@/lib/utils";

import { ratingSymbol } from "./RatingBadge";

export interface BoardPiece {
  id: string;
  square: string;
  type: string;
  color: Color;
}

interface BoardProps {
  pieces: BoardPiece[];
  orientation: Color;
  /** Colour the visitor controls, or null when watching. */
  myColor: Color | null;
  /** Squares the selected piece may go to right now (empty while waiting for the opponent). */
  targetsFor: (square: string) => string[];
  lastMove: { from: string; to: string } | null;
  premove: { from: string; to: string } | null;
  checkSquare: string | null;
  badge: { square: string; rating: Rating } | null;
  onMove: (from: string, to: string) => void;
  onCancelPremove: () => void;
}

interface Drag {
  square: string;
  startX: number;
  startY: number;
  x: number;
  y: number;
  size: number;
  moved: boolean;
}

const FILES = "abcdefgh";
const NAMES: Record<string, string> = {
  k: "raja",
  q: "menteri",
  r: "benteng",
  b: "gajah",
  n: "kuda",
  p: "pion",
};

export function Board(props: BoardProps) {
  const { pieces, orientation, myColor, targetsFor, lastMove, premove, checkSquare, badge } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const pos = (sq: string) => {
    const f = sq.charCodeAt(0) - 97;
    const r = Number(sq[1]) - 1;
    return orientation === "w" ? { x: f, y: 7 - r } : { x: 7 - f, y: r };
  };

  const squareAt = (clientX: number, clientY: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return null;
    const cx = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const cy = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (cx < 0 || cx > 7 || cy < 0 || cy > 7) return null;
    const f = orientation === "w" ? cx : 7 - cx;
    const r = orientation === "w" ? 7 - cy : cy;
    return `${FILES[f] ?? "a"}${r + 1}`;
  };

  const bySquare = new Map(pieces.map((p) => [p.square, p]));
  const targets = selected ? targetsFor(selected) : [];

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) {
      props.onCancelPremove();
      setSelected(null);
      return;
    }
    const sq = squareAt(e.clientX, e.clientY);
    const rect = ref.current?.getBoundingClientRect();
    if (!sq || !rect) return;
    const piece = bySquare.get(sq);
    const mine = !!piece && !!myColor && piece.color === myColor;
    if (selected && selected !== sq && (!mine || targets.includes(sq))) {
      props.onMove(selected, sq);
      setSelected(null);
      return;
    }
    if (mine) {
      if (premove) props.onCancelPremove();
      setSelected(sq);
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({
        square: sq,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        size: rect.width / 8,
        moved: false,
      });
      return;
    }
    setSelected(null);
    props.onCancelPremove();
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5;
    setDrag({ ...drag, x: e.clientX - rect.left, y: e.clientY - rect.top, moved });
  };

  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const target = squareAt(e.clientX, e.clientY);
    if (drag.moved) {
      if (target && target !== drag.square) props.onMove(drag.square, target);
      setSelected(null);
    }
    setDrag(null);
  };

  const squares = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const f = orientation === "w" ? x : 7 - x;
      const r = orientation === "w" ? 7 - y : y;
      const sq = `${FILES[f] ?? "a"}${r + 1}`;
      const dark = (f + r) % 2 === 0;
      const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
      const isPre = premove && (premove.from === sq || premove.to === sq);
      const isTarget = targets.includes(sq);
      squares.push(
        <div
          key={sq}
          data-square={sq}
          className={cn("relative", dark ? "bg-board-dark" : "bg-board-light")}
        >
          {isLast && <div className="absolute inset-0 bg-board-last" />}
          {selected === sq && <div className="absolute inset-0 bg-board-select" />}
          {isPre && <div className="absolute inset-0 bg-board-premove" />}
          {checkSquare === sq && <div className="absolute inset-[6%] rounded-full bg-board-check blur-[2px]" />}
          {isTarget &&
            (bySquare.has(sq) ? (
              <div className="absolute inset-[4%] rounded-full border-[5px] border-primary-foreground/30" />
            ) : (
              <div className="absolute inset-[34%] rounded-full bg-primary-foreground/30" />
            ))}
          {x === 0 && (
            <span className={cn("absolute left-1 top-0.5 text-[10px] font-bold leading-none", dark ? "text-board-light" : "text-board-dark")}>
              {r + 1}
            </span>
          )}
          {y === 7 && (
            <span className={cn("absolute bottom-0.5 right-1 text-[10px] font-bold leading-none", dark ? "text-board-light" : "text-board-dark")}>
              {FILES[f]}
            </span>
          )}
        </div>,
      );
    }
  }

  const badgePos = badge ? pos(badge.square) : null;

  return (
    <div
      ref={ref}
      data-testid="board"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
      onContextMenu={(e) => e.preventDefault()}
      className="relative aspect-square w-full touch-none select-none overflow-hidden rounded-lg shadow-board ring-4 ring-secondary"
    >
      <div className="grid size-full grid-cols-8 grid-rows-8">{squares}</div>
      {pieces.map((p) => {
        const { x, y } = pos(p.square);
        const dragging = drag?.square === p.square && drag.moved;
        return (
          <img
            key={p.id}
            src={`/pieces/${p.color}${p.type.toUpperCase()}.svg`}
            alt={`${NAMES[p.type] ?? p.type} ${p.color === "w" ? "putih" : "hitam"} di ${p.square}`}
            draggable={false}
            className={cn(
              "pointer-events-none absolute left-0 top-0 size-[12.5%] will-change-transform",
              dragging ? "z-30 drop-shadow-2xl" : "z-10 transition-transform duration-200 ease-out",
              myColor === p.color && "cursor-grab",
            )}
            style={{
              transform: dragging
                ? `translate(${drag.x - drag.size / 2}px, ${drag.y - drag.size / 2}px) scale(1.18)`
                : `translate(${x * 100}%, ${y * 100}%)`,
            }}
          />
        );
      })}
      {badge && badgePos && (
        <div
          key={`${badge.square}-${badge.rating}`}
          className="pointer-events-none absolute left-0 top-0 z-20 size-[12.5%]"
          style={{ transform: `translate(${badgePos.x * 100}%, ${badgePos.y * 100}%)` }}
        >
          <span
            data-testid="move-badge"
            title={RATING_META[badge.rating].label}
            className="animate-badge-pop absolute -right-[6%] -top-[6%] flex size-[42%] items-center justify-center rounded-full text-[min(2.6vw,13px)] font-bold text-foreground ring-2 ring-foreground"
            style={{ backgroundColor: RATING_META[badge.rating].color }}
          >
            {ratingSymbol(badge.rating)}
          </span>
        </div>
      )}
    </div>
  );
}
