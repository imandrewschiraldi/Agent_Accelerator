import clsx from "clsx";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

type Variant = "primary" | "accent" | "ghost" | "danger";

export function buttonClass(variant: Variant = "primary", size: "sm" | "md" = "md") {
  return clsx(
    "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition disabled:opacity-50 disabled:pointer-events-none",
    size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-2 text-sm",
    variant === "primary" && "bg-brand text-white hover:bg-brand-600",
    variant === "accent" && "bg-mint text-brand-900 hover:bg-mint-600",
    variant === "ghost" && "border border-line bg-white text-ink hover:bg-canvas",
    variant === "danger" && "border border-red-200 bg-white text-red-700 hover:bg-red-50",
  );
}

export function Button({ variant, size, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return <button className={clsx(buttonClass(variant, size), className)} {...props} />;
}

export const inputClass =
  "w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-mint focus:outline-none focus:ring-2 focus:ring-mint/30";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={clsx(inputClass, props.className)} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea {...props} className={clsx(inputClass, props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={clsx(inputClass, props.className)} />;
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx("rounded-xl border border-line bg-white", className)}>
      {title || actions ? (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 className="text-sm font-semibold text-brand">{title}</h2>
          {actions}
        </header>
      ) : null}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-brand">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  untexted: "bg-slate-100 text-slate-700",
  queued: "bg-amber-50 text-amber-800",
  texted: "bg-sky-50 text-sky-800",
  replied: "bg-mint-100 text-brand-800",
  opted_out: "bg-red-50 text-red-700",
  skipped: "bg-slate-100 text-slate-500",
  new: "bg-slate-100 text-slate-700",
  positive: "bg-mint-50 text-brand-800",
  interested: "bg-mint-100 text-brand-900",
  neutral: "bg-slate-100 text-slate-700",
  negative: "bg-red-50 text-red-700",
  booked: "bg-brand text-white",
};

export const STATUS_LABELS: Record<string, string> = {
  untexted: "Un-texted",
  queued: "Queued",
  texted: "Texted",
  replied: "Replied",
  opted_out: "Opted out",
  skipped: "Skipped",
  new: "New",
  positive: "Positive",
  interested: "Interested",
  neutral: "Neutral",
  negative: "Negative",
  booked: "Booked",
};

export function Pill({ value, title }: { value: string | null | undefined; title?: string }) {
  if (!value) return <span className="text-xs text-muted">—</span>;
  return (
    <span title={title} className={clsx("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", STATUS_STYLES[value] ?? "bg-slate-100 text-slate-700")}>
      {STATUS_LABELS[value] ?? value}
    </span>
  );
}

export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <div
      className={clsx(
        "mb-4 rounded-md border px-4 py-2.5 text-sm",
        error ? "border-red-200 bg-red-50 text-red-800" : "border-mint/40 bg-mint-50 text-brand-800",
      )}
    >
      {error ?? ok}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-brand">{value}</div>
      {hint ? <div className="text-xs text-muted">{hint}</div> : null}
    </div>
  );
}
