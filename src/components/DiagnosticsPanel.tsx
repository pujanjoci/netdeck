"use client";

import { Activity, Globe, Play, Search } from "lucide-react";
import { useState } from "react";
import type {
  DiagnosticSuiteResult,
  DnsLookupResult,
  LatencySample,
  PingResult,
} from "@/lib/types";

interface DiagnosticsPanelProps {
  history: LatencySample[];
  revealIds: boolean;
  gatewayHost: string;
  onHistoryUpdated: (next: LatencySample[]) => void;
}

export function DiagnosticsPanel({
  history,
  revealIds,
  gatewayHost,
  onHistoryUpdated,
}: DiagnosticsPanelProps) {
  const [running, setRunning] = useState<string | null>(null);
  const [customTarget, setCustomTarget] = useState("1.1.1.1");
  const [dnsDomain, setDnsDomain] = useState("google.com");

  const [pingResult, setPingResult] = useState<PingResult | null>(null);
  const [dnsResult, setDnsResult] = useState<{
    viaRouter: DnsLookupResult;
    viaDirect: DnsLookupResult;
  } | null>(null);
  const [suiteResult, setSuiteResult] = useState<DiagnosticSuiteResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runAction(
    action: "ping-gateway" | "ping-internet" | "ping-custom" | "dns" | "full-suite"
  ) {
    setRunning(action);
    setError(null);
    try {
      const res = await fetch("/api/diagnostics/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          target:
            action === "ping-custom"
              ? customTarget
              : action === "ping-internet"
                ? "1.1.1.1"
                : undefined,
          domain: action === "dns" ? dnsDomain : undefined,
          count: 5,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        ping?: PingResult;
        viaRouter?: DnsLookupResult;
        viaDirect?: DnsLookupResult;
        suite?: DiagnosticSuiteResult;
        history?: LatencySample[];
      };

      if (!res.ok) {
        setError(data.error || "Diagnostic check failed.");
        return;
      }
      if (data.ping) setPingResult(data.ping);
      if (data.viaRouter && data.viaDirect) {
        setDnsResult({ viaRouter: data.viaRouter, viaDirect: data.viaDirect });
      }
      if (data.suite) setSuiteResult(data.suite);
      if (data.history) onHistoryUpdated(data.history);
    } catch {
      setError("Unable to reach dashboard diagnostics API.");
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Network diagnostics</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Run real ICMP ping, packet loss, and DNS resolution checks from this host.
            </p>
          </div>
          <button
            type="button"
            disabled={running !== null}
            onClick={() => runAction("full-suite")}
            className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm"
          >
            <Activity className="h-4 w-4" />
            {running === "full-suite" ? "Running suite..." : "Run full connectivity suite"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-subtle)]">
          <div className="space-y-2">
            <label htmlFor="custom-ping" className="block text-sm font-medium">
              Ping & packet loss test
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={running !== null}
                onClick={() => runAction("ping-gateway")}
                className="btn-secondary px-3 py-1.5 text-sm"
              >
                {running === "ping-gateway" ? "Pinging..." : "Ping gateway"}
              </button>
              <button
                type="button"
                disabled={running !== null}
                onClick={() => runAction("ping-internet")}
                className="btn-secondary px-3 py-1.5 text-sm"
              >
                {running === "ping-internet" ? "Pinging..." : "Ping 1.1.1.1"}
              </button>
            </div>
            <div className="flex gap-2">
              <input
                id="custom-ping"
                type="text"
                value={customTarget}
                onChange={(e) => setCustomTarget(e.target.value)}
                placeholder="IP or hostname"
                className="input-field flex-1 font-mono-data text-sm"
              />
              <button
                type="button"
                disabled={running !== null}
                onClick={() => runAction("ping-custom")}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-sm"
              >
                <Play className="h-3.5 w-3.5" />
                Ping
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="dns-domain" className="block text-sm font-medium">
              DNS lookup comparison (Gateway vs 1.1.1.1)
            </label>
            <div className="flex gap-2">
              <input
                id="dns-domain"
                type="text"
                value={dnsDomain}
                onChange={(e) => setDnsDomain(e.target.value)}
                placeholder="google.com"
                className="input-field flex-1 font-mono-data text-sm"
              />
              <button
                type="button"
                disabled={running !== null}
                onClick={() => runAction("dns")}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-sm"
              >
                <Search className="h-3.5 w-3.5" />
                {running === "dns" ? "Looking up..." : "Lookup"}
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Compares{" "}
              <span className="font-mono-data">
                {revealIds ? gatewayHost : "Connected Gateway"}
              </span>{" "}
              against direct <span className="font-mono-data">1.1.1.1</span>.
            </p>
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
      </section>

      {pingResult && (
        <section className="surface-card p-5">
          <h3 className="text-base font-semibold mb-3">
            Ping result:{" "}
            <span className="font-mono-data">
              {pingResult.target === gatewayHost && !revealIds
                ? "Connected Gateway"
                : pingResult.target}
            </span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-[var(--text-secondary)]">Status</div>
              <div className="font-medium mt-0.5">
                {pingResult.reachable ? "Reachable" : "Unreachable"}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-secondary)]">Packet loss</div>
              <div className="font-mono-data font-medium mt-0.5">
                {pingResult.packetLossPct}% ({pingResult.received}/{pingResult.sent})
              </div>
            </div>
            <div>
              <div className="text-[var(--text-secondary)]">Average RTT</div>
              <div className="font-mono-data font-medium mt-0.5">
                {pingResult.avgMs !== null ? `${pingResult.avgMs} ms` : "—"}
              </div>
            </div>
            <div>
              <div className="text-[var(--text-secondary)]">Min / Max</div>
              <div className="font-mono-data font-medium mt-0.5">
                {pingResult.minMs !== null ? `${pingResult.minMs} / ${pingResult.maxMs} ms` : "—"}
              </div>
            </div>
          </div>
        </section>
      )}

      {dnsResult && (
        <section className="surface-card p-5">
          <h3 className="text-base font-semibold flex items-center gap-2 mb-3">
            <Globe className="h-4 w-4 text-[var(--accent)]" />
            DNS lookup: <span className="font-mono-data">{dnsResult.viaRouter.domain}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {[
              { label: revealIds ? dnsResult.viaRouter.server : "Connected Gateway", r: dnsResult.viaRouter },
              { label: dnsResult.viaDirect.server, r: dnsResult.viaDirect },
            ].map(({ label, r }) => (
              <div key={label} className="rounded-lg border border-[var(--border-subtle)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono-data font-medium">{label}</span>
                  <span
                    className={`font-mono-data text-xs font-medium ${
                      r.ok ? "text-[var(--status-ok)]" : "text-[var(--status-danger)]"
                    }`}
                  >
                    {r.ok ? `${r.latencyMs} ms` : "Failed"}
                  </span>
                </div>
                <div className="mt-2 font-mono-data text-xs text-[var(--text-secondary)] break-all">
                  {r.ok ? r.addresses.join(", ") : r.error}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {suiteResult && (
        <section className="surface-card p-5">
          <h3 className="text-base font-semibold mb-3">Full connectivity suite</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            {[
              {
                label: revealIds ? `Gateway (${suiteResult.gatewayPing.target})` : "Connected Gateway",
                p: suiteResult.gatewayPing,
              },
              suiteResult.upstreamOntPing
                ? {
                    label: revealIds
                      ? `Upstream (${suiteResult.upstreamOntPing.target})`
                      : "Upstream WAN Gateway",
                    p: suiteResult.upstreamOntPing,
                  }
                : null,
              { label: "Internet (1.1.1.1)", p: suiteResult.internetPing },
            ]
              .filter((x): x is { label: string; p: PingResult } => x !== null)
              .map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-[var(--border-subtle)] p-3.5"
                >
                  <div className="font-medium">{item.label}</div>
                  <div className="mt-1 font-mono-data text-xs text-[var(--text-secondary)]">
                    {item.p.reachable
                      ? `Avg ${item.p.avgMs ?? "—"} ms • ${item.p.packetLossPct}% loss`
                      : `Unreachable (${item.p.packetLossPct}% loss)`}
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      <section className="surface-card overflow-hidden">
        <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-base font-semibold">Session health & latency log</h3>
          <span className="text-xs font-mono-data text-[var(--text-secondary)]">
            {history.length} in RAM
          </span>
        </div>
        {history.length === 0 ? (
          <div className="p-6 text-center text-sm text-[var(--text-secondary)]">
            No measurements recorded in this session yet. Run the full suite to record a baseline.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]">
                  <th className="py-2.5 px-4 font-medium">Time</th>
                  <th className="py-2.5 px-4 font-medium">Gateway</th>
                  <th className="py-2.5 px-4 font-medium">Internet (1.1.1.1)</th>
                  <th className="py-2.5 px-4 font-medium">Loss</th>
                  <th className="py-2.5 px-4 font-medium">DNS (Router / 1.1.1.1)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono-data text-xs">
                {[...history]
                  .reverse()
                  .slice(0, 15)
                  .map((s, idx) => (
                    <tr key={s.timestamp + idx}>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {new Date(s.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {s.gatewayAvgMs !== null ? `${s.gatewayAvgMs} ms` : "offline"}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {s.internetAvgMs !== null ? `${s.internetAvgMs} ms` : "offline"}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">{s.internetLossPct}%</td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {s.dnsRouterOk ? `${s.dnsRouterMs} ms` : "fail"} /{" "}
                        {s.dnsDirectOk ? `${s.dnsDirectMs} ms` : "fail"}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
