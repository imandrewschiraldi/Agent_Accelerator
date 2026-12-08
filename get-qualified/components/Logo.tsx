/** The Get Qualified "Q": slate ring with a mint top-left quarter and a tail. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="44" cy="44" r="30" fill="none" stroke="#24434d" strokeWidth="20" />
      <path d="M14 44 A30 30 0 0 1 44 14" fill="none" stroke="#5ed39e" strokeWidth="20" />
      <polygon points="58,72 72,58 96,90 82,100" fill="#24434d" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <LogoMark size={28} />
      <span className={`text-lg font-semibold tracking-tight ${light ? "text-white" : "text-brand"}`}>
        Get <span className="text-mint">Qualified</span>
      </span>
    </span>
  );
}
