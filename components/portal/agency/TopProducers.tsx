"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { PremiumPanel } from "@/components/portal/dashboard/PremiumPanel";
import { TopProducer } from "@/lib/agencyDashboardShared";
import { optimizableImageUrl } from "@/lib/profileImage";
import { EmptyState } from "@/components/ui/EmptyState";
import { Trophy } from "lucide-react";

function Avatar({ url, name }: { url: string | null; name: string }) {
  const src = optimizableImageUrl(url);
  return src ? (
    // next/image, not a raw <img> — see ProfileMenu's Avatar for why.
    // Only for a URL next/image is actually configured to optimize, since
    // anything else throws at render and crashes the whole page.
    <Image src={src} alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-full border-copper-dim-gradient object-cover" />
  ) : (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-copper-dim-gradient bg-surface2 text-sm font-bold text-muted">
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export function TopProducers({ producers }: { producers: TopProducer[] }) {
  return (
    <PremiumPanel className="p-5">
      <h3 className="font-condensed mb-3 text-base font-extrabold tracking-wide text-white uppercase">Top Producers</h3>
      {producers.length === 0 ? (
        <EmptyState icon={Trophy} message="No issued business yet in this timeframe." />
      ) : (
        <div className="space-y-1">
          {producers.map((p, i) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              // No per-row stagger — rows cascading in one after another
              // reads as glitchy mid-load rather than a single clean entrance.
              transition={{ duration: 0.3 }}
              className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-white/[0.03]"
            >
              <span className="metal-copper-text w-5 shrink-0 text-center font-bold">{i + 1}</span>
              <Avatar url={p.profileImageUrl} name={p.name} />
              <span className="min-w-0 flex-1 truncate text-white">{p.name}</span>
              <span className="metal-copper-text shrink-0 font-semibold">
                {p.issuedAP.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}
              </span>
            </motion.div>
          ))}
        </div>
      )}
    </PremiumPanel>
  );
}
