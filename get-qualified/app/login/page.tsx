"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { LogoMark } from "@/components/Logo";
import { Button, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) return setError("Wrong email or password.");
    window.location.href = "/inbox";
  }

  return (
    <div className="flex min-h-screen">
      <div className="hidden flex-1 flex-col justify-between bg-brand p-12 text-white lg:flex">
        <div className="flex items-center gap-2">
          <LogoMark size={36} />
          <span className="text-xl font-semibold">
            Get <span className="text-mint">Qualified</span>
          </span>
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold leading-tight">Your lead sheet, texted, called and tracked by 10:30.</h1>
          <p className="mt-3 text-white/70">
            Every morning Get Qualified reads your Google Sheet, texts new leads from your line, answers replies, and keeps
            funded deals on track.
          </p>
        </div>
        <div className="h-1.5 w-24 rounded-full bg-mint" />
      </div>
      <div className="flex flex-1 items-center justify-center px-6">
        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-5">
          <div className="flex items-center gap-2 lg:hidden">
            <LogoMark size={32} />
            <span className="text-lg font-semibold text-brand">
              Get <span className="text-mint">Qualified</span>
            </span>
          </div>
          <div>
            <h2 className="text-2xl font-semibold text-brand">Sign in</h2>
            <p className="text-sm text-muted">Use the account your agency admin created for you.</p>
          </div>
          <Field label="Email">
            <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password">
            <Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </div>
    </div>
  );
}
