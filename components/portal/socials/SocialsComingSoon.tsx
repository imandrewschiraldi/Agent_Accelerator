import { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";

/** Placeholder body for each Socials Suite page until the real build (post
 * platform-OAuth and AI-clipping scoping) replaces it — same role
 * OutboundOverview etc. play for Outbound Suite, just not built out yet. */
export function SocialsComingSoon({
  icon: Icon,
  title,
  description,
  bullets,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  bullets: string[];
}) {
  return (
    <Card className="mx-auto max-w-2xl text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-copper-gradient-12">
        <Icon className="h-6 w-6 text-white" />
      </div>
      <h2 className="font-condensed text-xl font-extrabold uppercase tracking-wide text-white">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{description}</p>
      <ul className="mx-auto mt-5 max-w-sm space-y-1.5 text-left text-sm text-muted">
        {bullets.map((bullet) => (
          <li key={bullet} className="flex gap-2">
            <span className="text-copper">•</span>
            {bullet}
          </li>
        ))}
      </ul>
    </Card>
  );
}
