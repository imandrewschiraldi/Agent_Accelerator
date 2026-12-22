"use client";

/** Shared in-page tab row for pages that fold several nav items into one
 * (Analytics+Audience+Growth+Competitors, Daily Briefing+Decision Center,
 * Production+Recording Studio) — same `.pill`/`.pill.active` look already
 * used for Composer's scheduled-time picker and Analytics' own
 * platform/range pills, just as a tab control instead of a filter. */
export function SocialsTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { key: T; label: string }[];
  active: T;
  onChange: (key: T) => void;
}) {
  return (
    <div style={{ display: "flex", gap: 8, marginBottom: 18, flexWrap: "wrap" }}>
      {tabs.map((t) => (
        <span
          key={t.key}
          className={active === t.key ? "pill active" : "pill"}
          style={{ cursor: "pointer" }}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </span>
      ))}
    </div>
  );
}
