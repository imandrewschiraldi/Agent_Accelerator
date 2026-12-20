"use client";

import { useState, FormEvent } from "react";
import { signIn } from "next-auth/react";
import Image from "next/image";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TOUR_STORAGE_KEY } from "@/components/tour/TourProvider";
import { LOADER_FLAG_KEY } from "@/components/loader/AppLoaderGate";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError("Invalid email or password.");
      return;
    }

    // A platform tour skipped last session is due again on a fresh login —
    // clearing this here (rather than leaving it to the tour itself) is
    // what ties that specifically to logging in, not just any page load.
    try {
      sessionStorage.removeItem(TOUR_STORAGE_KEY);
    } catch {
      // Private browsing / storage disabled — harmless to skip.
    }

    // Flagged so the boot-animation loader (mounted in the root layout)
    // plays on the way into the dashboard — but only this once, not on
    // every later refresh. A hard navigation, not router.push, since the
    // loader only mounts on a real page load.
    try {
      sessionStorage.setItem(LOADER_FLAG_KEY, "1");
    } catch {
      // Private browsing / storage disabled — the app still works, it
      // just won't show the boot animation on the way in.
    }
    window.location.href = "/";
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <Image
          src="/agent-accelerator-full-logo.jpg"
          alt="Tier 1 Financial — Agent Accelerator"
          width={1320}
          height={492}
          className="mx-auto mb-3 h-28 w-auto"
          priority
        />
        <p className="font-script mb-8 text-center text-xl text-copper">Sign in to continue</p>

        <form onSubmit={handleSubmit} className="space-y-4 rounded-[10px] border border-border bg-surface p-6">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              Email
            </label>
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              Password
            </label>
            <Input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>

          {error && <p className="text-sm text-red-light">{error}</p>}

          <Button type="submit" variant="secondary" className="w-full" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </form>
      </div>
    </div>
  );
}
