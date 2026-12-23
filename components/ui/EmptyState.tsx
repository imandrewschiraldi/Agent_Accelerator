import { Inbox, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * A panel/widget with nothing in it yet — swapped in for what used to be
 * a single left-aligned line of gray text (`<p className="text-sm
 * text-muted">No X yet.</p>`). Only for a genuinely empty whole panel or
 * section, not a small inline note (a dropdown's "no matches", a helper
 * line next to a form field) — those stay plain text; centering an icon
 * in a two-line search dropdown would look absurd, not polished.
 */
export function EmptyState({
  icon: Icon = Inbox,
  message,
  className,
}: {
  icon?: LucideIcon;
  message: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-4 py-8 text-center", className)}>
      <Icon className="h-5 w-5 text-muted/60" />
      <p className="text-sm text-muted">{message}</p>
    </div>
  );
}
