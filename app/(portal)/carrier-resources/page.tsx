import { Suspense } from "react";
import { Montserrat } from "next/font/google";
import { CarrierResourcesGrid } from "@/components/portal/CarrierResourcesGrid";
import { PageHeading } from "@/components/portal/PageHeading";

// Geometric sans for the carrier name headings below — only this page uses
// it, so it's loaded here rather than globally in app/layout.tsx.
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
});

export default function CarrierResourcesPage() {
  return (
    <div className={montserrat.variable}>
      <PageHeading slug="carrier-resources" alt="Carrier Resources" />
      <p className="mx-auto mb-10 max-w-2xl text-center text-sm text-muted">
        Your go-to hub for all carrier resources in one place. Access quoting tools, agent portals, underwriting
        guides, customer support contacts, and other key documents — everything you need to write business
        efficiently.
      </p>
      {/* CarrierResourcesGrid reads ?carrier= via useSearchParams (deep
          link from global search) — Next requires that behind Suspense. */}
      <Suspense fallback={null}>
        <CarrierResourcesGrid />
      </Suspense>
    </div>
  );
}
