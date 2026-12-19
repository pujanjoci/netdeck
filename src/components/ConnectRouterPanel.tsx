"use client";

import { Lock, PlugZap, ShieldCheck } from "lucide-react";
import { useState } from "react";

interface ConnectRouterPanelProps {
  onConnected: () => Promise<void>;
}

export function ConnectRouterPanel({ onConnected }: ConnectRouterPanelProps) {
  const [label, setLabel] = useState("");
  const [hostUrl, setHostUrl] = useState("");
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [adapter, setAdapter] = useState<"realtek-boa">("realtek-boa");
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setConnecting(true);
    try {
      const res = await fetch("/api/router/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, hostUrl, username, password, adapter }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Unable to connect to router.");
        return;
      }
      setPassword("");
      await onConnected();
    } catch {
      setError("Network error while connecting to router.");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div className="surface-card p-6 sm:p-7 space-y-5">
        <div className="flex items-start gap-3">
          <PlugZap className="h-5 w-5 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <h1 className="text-lg font-semibold">Connect a local router</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Enter your local gateway IP and router admin credentials to start managing it in this session.
            </p>
          </div>
        </div>

        <form onSubmit={handleConnect} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="router-label" className="block text-sm font-medium mb-1">
                Display label (optional)
              </label>
              <input
                id="router-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Home Router"
                className="input-field w-full text-sm"
              />
            </div>

            <div>
              <label htmlFor="router-adapter" className="block text-sm font-medium mb-1">
                Router firmware profile
              </label>
              <select
                id="router-adapter"
                value={adapter}
                onChange={(e) => setAdapter(e.target.value as "realtek-boa")}
                className="input-field w-full text-sm"
              >
                <option value="realtek-boa">Realtek Boa (HTTP Basic Auth)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="router-host" className="block text-sm font-medium mb-1">
              Router gateway URL (private LAN IP only)
            </label>
            <input
              id="router-host"
              type="text"
              required
              value={hostUrl}
              onChange={(e) => setHostUrl(e.target.value)}
              placeholder="http://192.168.1.1"
              className="input-field w-full font-mono-data text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="router-user" className="block text-sm font-medium mb-1">
                Router username
              </label>
              <input
                id="router-user"
                type="text"
                required
                autoComplete="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input-field w-full text-sm"
              />
            </div>

            <div>
              <label htmlFor="router-pass" className="block text-sm font-medium mb-1">
                Router password
              </label>
              <input
                id="router-pass"
                type="password"
                required
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Router admin password"
                className="input-field w-full text-sm"
              />
            </div>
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
            disabled={connecting}
            className="btn-primary w-full py-2.5 px-4 text-sm inline-flex items-center justify-center gap-2"
          >
            <Lock className="h-4 w-4" />
            {connecting ? "Verifying router connection..." : "Connect router to session"}
          </button>
        </form>
      </div>

      <div className="surface-card p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
        <ShieldCheck className="h-4 w-4 text-[var(--accent)] shrink-0 mt-0.5" />
        <p>
          Your router IP and credentials are encrypted with AES-256-GCM in server memory for this login session only and are never written to disk or committed to Git. Signing out or disconnecting wipes them immediately, so another session cannot locate your router.
        </p>
      </div>
    </div>
  );
}
