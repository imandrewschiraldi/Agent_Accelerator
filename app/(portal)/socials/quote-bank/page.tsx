import { SocialsQuoteBank } from "@/components/portal/socials/SocialsQuoteBank";

export const dynamic = "force-dynamic";

export default function SocialsQuoteBankPage() {
  return (
    <div>
      <div className="mb-8 mt-3 text-center lg:mt-[16px]">
        <div className="label-tracked mb-1 text-xs text-muted">Socials Suite · Content</div>
        <h1 className="text-2xl text-foreground">Quote Bank</h1>
      </div>
      <SocialsQuoteBank />
    </div>
  );
}
