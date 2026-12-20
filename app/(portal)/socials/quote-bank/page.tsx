import { SocialsQuoteBank } from "@/components/portal/socials/SocialsQuoteBank";

export const dynamic = "force-dynamic";

export default function SocialsQuoteBankPage() {
  return (
    <div>
      <h1 className="mb-8 mt-3 text-center text-2xl font-semibold text-foreground lg:mt-[16px]">Quote Bank</h1>
      <SocialsQuoteBank />
    </div>
  );
}
