"use client";

import { AlertTriangle, CheckCircle2, Download, RotateCcw, ShieldAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface ControlsPanelProps {
  routerName: string;
  ssid: string;
  revealIds: boolean;
  onRecovered: () => Promise<void>;
}

const RESET_PHRASE = "CONFIRM FACTORY RESET";

export function ControlsPanel({
  routerName,
  ssid,
  revealIds,
  onRecovered,
}: ControlsPanelProps) {
  const [confirmRebootOpen, setConfirmRebootOpen] = useState(false);
  const [rebootPhase, setRebootPhase] = useState<
    "idle" | "triggering" | "waiting-offline" | "waiting-online" | "recovered" | "timeout"
  >("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recoveryNote, setRecoveryNote] = useState<string | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [resetAck, setResetAck] = useState(false);
  const [resetInput, setResetInput] = useState("");
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  async function startRouterReboot() {
    setConfirmRebootOpen(false);
    setRebootPhase("triggering");
    setElapsedSec(0);
    setRecoveryNote(`Sending restart command to ${routerName}...`);

    try {
      const res = await fetch("/api/router/reboot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setRebootPhase("idle");
        setRecoveryNote(data.error || "Router rejected restart command.");
        return;
      }
    } catch {
      setRebootPhase("idle");
      setRecoveryNote("Failed to send restart request.");
      return;
    }

    const startedAt = Date.now();
    let sawOffline = false;
    setRebootPhase("waiting-offline");
    setRecoveryNote("Restart initiated. Waiting for router to go offline...");

    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      const sec = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSec(sec);

      if (sec > 120) {
        if (pollTimerRef.current) clearInterval(pollTimerRef.current);
        setRebootPhase("timeout");
        setRecoveryNote(
          "Timed out after 120s waiting for router recovery. Check physical power and Ethernet link."
        );
        return;
      }

      try {
        const hRes = await fetch("/api/router/health?record=1", { cache: "no-store" });
        if (!hRes.ok) return;
        const h = (await hRes.json()) as {
          routerOnline: boolean;
          internetOnline: boolean;
          uptimeText?: string | null;
        };

        if (!h.routerOnline) {
          sawOffline = true;
          setRebootPhase("waiting-online");
          setRecoveryNote(`Router is offline and rebooting (${sec}s elapsed)...`);
        } else if (sawOffline || sec >= 25) {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          setRebootPhase("recovered");
          setRecoveryNote(
            `Router is back online after ${sec}s! Uptime: ${h.uptimeText ?? "reset"} • Internet: ${
              h.internetOnline ? "Connected" : "Checking..."
            }`
          );
          await onRecovered();
        }
      } catch {
        sawOffline = true;
        setRebootPhase("waiting-online");
        setRecoveryNote(`Waiting for router to finish booting (${sec}s elapsed)...`);
      }
    }, 3000);
  }

  async function handleFactoryReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetAck || resetInput !== RESET_PHRASE) return;
    setResetting(true);
    setResetStatus(null);
    try {
      const res = await fetch("/api/router/factory-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true, phrase: resetInput }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      setResetStatus(
        res.ok ? data.message || "Factory reset initiated." : data.error || "Blocked."
      );
    } catch {
      setResetStatus("Request failed.");
    } finally {
      setResetting(false);
    }
  }

  const displaySsid = revealIds && ssid ? ssid : "your Wi-Fi network";

  return (
    <div className="space-y-6">
      <section className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">Configuration backup</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Download the connected router&apos;s <span className="font-mono-data">config.dat</span> binary before making changes.
          </p>
        </div>
        <a
          href="/api/router/backup"
          className="btn-secondary inline-flex items-center gap-2 px-4 py-2 text-sm whitespace-nowrap self-start sm:self-center"
        >
          <Download className="h-4 w-4" />
          Download config.dat
        </a>
      </section>

      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-[var(--accent)]" />
              Restart router (soft reboot)
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Reboots {routerName} while preserving <span className="font-mono-data">{displaySsid}</span>, your Wi-Fi password, and all saved settings.
            </p>
          </div>
          {!confirmRebootOpen && rebootPhase === "idle" && (
            <button
              type="button"
              onClick={() => setConfirmRebootOpen(true)}
              className="btn-primary px-4 py-2 text-sm whitespace-nowrap self-start sm:self-center"
            >
              Restart router
            </button>
          )}
        </div>

        {confirmRebootOpen && (
          <div className="rounded-lg border border-[var(--status-warn)] bg-[var(--status-warn-soft)] p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-sm">
              <AlertTriangle className="h-4 w-4 text-[var(--status-warn)] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-[var(--text-primary)]">
                  Temporary internet disconnection warning
                </p>
                <p className="text-[var(--text-secondary)] mt-0.5">
                  All Wi-Fi and wired devices will lose internet access for approximately 40–60 seconds while the router reboots. This console will automatically retry health checks and notify you when it reconnects.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={startRouterReboot}
                className="btn-primary px-4 py-1.5 text-sm"
              >
                Confirm restart now
              </button>
              <button
                type="button"
                onClick={() => setConfirmRebootOpen(false)}
                className="btn-secondary px-4 py-1.5 text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {rebootPhase !== "idle" && (
          <div
            className={`rounded-lg border p-4 text-sm flex items-start gap-3 ${
              rebootPhase === "recovered"
                ? "border-[var(--status-ok)] bg-[var(--accent-soft)]"
                : rebootPhase === "timeout"
                  ? "border-[var(--status-danger)] bg-[var(--status-danger-soft)]"
                  : "border-[var(--border-strong)] bg-[var(--bg-muted)]"
            }`}
          >
            {rebootPhase === "recovered" ? (
              <CheckCircle2 className="h-5 w-5 text-[var(--status-ok)] shrink-0 mt-0.5" />
            ) : (
              <RotateCcw
                className={`h-5 w-5 shrink-0 mt-0.5 ${
                  rebootPhase === "timeout"
                    ? "text-[var(--status-danger)]"
                    : "animate-spin text-[var(--accent)]"
                }`}
              />
            )}
            <div className="space-y-1">
              <div className="font-medium">
                {rebootPhase === "recovered"
                  ? "Router reconnected"
                  : rebootPhase === "timeout"
                    ? "Recovery check timed out"
                    : `Reboot in progress (${elapsedSec}s)`}
              </div>
              {recoveryNote && <p className="text-[var(--text-secondary)]">{recoveryNote}</p>}
              {(rebootPhase === "recovered" || rebootPhase === "timeout") && (
                <button
                  type="button"
                  onClick={() => {
                    setRebootPhase("idle");
                    setRecoveryNote(null);
                  }}
                  className="btn-secondary px-3 py-1 text-xs mt-2"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="surface-card border-[var(--status-danger)]/50 p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="h-5 w-5 text-[var(--status-danger)] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-[var(--status-danger)]">
              Factory reset (erases all configuration)
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Unlike a normal restart, a factory reset permanently erases your Wi-Fi SSID, Wi-Fi password, WAN/DNS configuration, DHCP leases, and admin password, reverting the router to factory defaults.
            </p>
          </div>
        </div>

        <form onSubmit={handleFactoryReset} className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={resetAck}
              onChange={(e) => setResetAck(e.target.checked)}
              className="h-4 w-4 accent-[var(--status-danger)]"
            />
            <span>
              I understand this will erase Wi-Fi, ISP, and router settings and disconnect all devices.
            </span>
          </label>

          <div>
            <label htmlFor="reset-phrase" className="block text-xs text-[var(--text-secondary)] mb-1">
              Type <span className="font-mono-data font-medium text-[var(--text-primary)]">{RESET_PHRASE}</span> to enable:
            </label>
            <input
              id="reset-phrase"
              type="text"
              value={resetInput}
              onChange={(e) => setResetInput(e.target.value)}
              placeholder={RESET_PHRASE}
              className="input-field w-full sm:w-80 font-mono-data text-sm"
            />
          </div>

          {resetStatus && (
            <div className="text-sm text-[var(--status-danger)]">{resetStatus}</div>
          )}

          <button
            type="submit"
            disabled={!resetAck || resetInput !== RESET_PHRASE || resetting}
            className="rounded-lg bg-[var(--status-danger)] text-white px-4 py-2 text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {resetting ? "Resetting..." : "Factory reset router"}
          </button>
        </form>
      </section>
    </div>
  );
}
