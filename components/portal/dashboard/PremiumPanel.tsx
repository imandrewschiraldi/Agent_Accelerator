import { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Elevated card shell used throughout the redesigned personal dashboard —
 * same --card-shadow bevel treatment as the `Card` primitive used across
 * the rest of the app, just with a larger corner radius. The outer-glow
 * layer of that shadow gets clipped by this panel's own overflow-hidden
 * (needed to contain the KPI tiles' inset glow decoration) — only the
 * inset bevel survives here, which is enough to still read as raised. */
export function PremiumPanel({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--card-shadow)]",
        className,
      )}
      {...props}
    >
      <div className="relative">{children}</div>
    </div>
  );
}
