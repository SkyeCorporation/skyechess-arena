import { Link } from "@tanstack/react-router";

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2 font-display text-xl font-bold ${className ?? ""}`}>
      <img src="/favicon.svg" alt="" className="size-8 rounded-lg" />
      <span>
        Skyechess <span className="text-aurora">MX</span>
      </span>
    </Link>
  );
}
