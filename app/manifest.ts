import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Agent Accelerator",
    short_name: "Agent Accelerator",
    description:
      "Tier 1 Financial's multi-BGA insurance brokerage platform — mortgage protection, health insurance, and annuities — with lead, commission, and compliance tools for agents and admins.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
