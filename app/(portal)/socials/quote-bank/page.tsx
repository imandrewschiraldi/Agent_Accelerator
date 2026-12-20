import { SocialsQuoteBank } from "@/components/portal/socials/SocialsQuoteBank";

export const dynamic = "force-dynamic";

export default function SocialsQuoteBankPage() {
  return (
    <div>
      <div className="corner-bracket-frame mb-8 mt-3 border border-border px-6 py-6 lg:mt-[16px]" style={{ "--bracket-size": "14px" } as React.CSSProperties}>
        <span className="corner-bracket-bl" />
        <span className="corner-bracket-br" />
        <div className="label-tracked mb-3 text-xs text-muted">Socials Suite · Content</div>
        <h1 className="font-display text-4xl text-white sm:text-5xl">Quote Bank</h1>
      </div>
      <SocialsQuoteBank />
    </div>
  );
}
