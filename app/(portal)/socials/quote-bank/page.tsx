import { SuiteHeading } from "@/components/portal/SuiteHeading";
import { SocialsQuoteBank } from "@/components/portal/socials/SocialsQuoteBank";

export const dynamic = "force-dynamic";

export default function SocialsQuoteBankPage() {
  return (
    <div>
      <SuiteHeading eyebrow="Create" title="Quote Bank" />
      <SocialsQuoteBank />
    </div>
  );
}
