import { RATING_META } from "@/lib/chess/rating";
import type { Rating } from "@/lib/chess/types";
import { cn } from "@/lib/utils";

const WEB_SYMBOL: Partial<Record<Rating, string>> = {
  best: "★",
  excellent: "✦",
  good: "✓",
  miss: "✕",
  forced: "→",
};

export function ratingSymbol(r: Rating) {
  return WEB_SYMBOL[r] ?? RATING_META[r].symbol;
}

export function RatingDot({ rating, className }: { rating: Rating; className?: string }) {
  const meta = RATING_META[rating];
  return (
    <span
      title={meta.label}
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold leading-none text-foreground",
        className,
      )}
      style={{ backgroundColor: meta.color }}
    >
      {ratingSymbol(rating)}
    </span>
  );
}

export function RatingPill({ rating }: { rating: Rating }) {
  const meta = RATING_META[rating];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold text-foreground"
      style={{ backgroundColor: meta.color }}
    >
      <span>{ratingSymbol(rating)}</span>
      {meta.label}
    </span>
  );
}
