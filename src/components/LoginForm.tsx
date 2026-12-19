"use client";

import { Lock, Router } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Sign-in failed.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Unable to reach local console server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-8">
      <div className="flex items-center justify-between max-w-md w-full mx-auto">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Router className="h-5 w-5 text-[var(--accent)]" />
          <span>NetDeck</span>
        </div>
        <ThemeToggle />
      </div>

      <main className="w-full max-w-md mx-auto my-auto">
        <div className="surface-card p-6 sm:p-8">
          <div className="flex items-center gap-2.5 mb-2">
            <Lock className="h-5 w-5 text-[var(--accent)]" />
            <h1 className="text-xl font-semibold tracking-tight">
              NetDeck Console Sign In
            </h1>
          </div>
          <p className="text-sm text-[var(--text-secondary)] mb-6">
            Sign in with your console password (separate from any router login). No router address or credentials are stored until you connect inside your session.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium mb-1.5">
                Console username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input-field w-full"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium mb-1.5">
                Console password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field w-full"
                placeholder="Configured in .env.local"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-sm text-[var(--status-danger)]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5 px-4 text-sm"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>
      </main>

      <footer className="text-center text-xs text-[var(--text-secondary)] font-mono-data">
        Local network console • Isolated sessions
      </footer>
    </div>
  );
}
