import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Get Qualified",
  description: "Texting, calling and deal tracking for business-funding brokers",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
