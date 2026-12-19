"use client";

import { Activity, AlertTriangle, CheckCircle2, Clock, Globe, RefreshCw, Users, Wifi, XCircle } from "lucide-react";
import { useState } from "react";
import type { LatencySample, RouterStatus } from "@/lib/types";

interface OverviewPanelProps {
  routerOnline: boolean;
  error: string | null;
  status: RouterStatus | null;
  deviceCount: number;
  wifiCount: number;
  wiredCount: number;
  latestSample: LatencySample | null;
  history: LatencySample[];
  revealIds: boolean;
  onRunHealthCheck: () => Promise<void>;
  checkingHealth: boolean;
}

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

function maskIp(ip: string | undefined | null): string {
  if (!ip) return "—";
  const parts = ip.split(".");
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.•••.•••` : "•••.•••.•••.•••";
}

function maskMac(mac: string | undefined | null): string {
  if (!mac) return "—";
  return `${mac.slice(0, 5)}:••:••:••:••`;
}

function LatencyChart({ history }: { history: LatencySample[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const recent = history.slice(-30);

  if (recent.length < 2) {
    return (
      <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
        At least two health samples are needed to plot latency history. Run a health check or wait for the next 30-second poll.
      </div>
    );
  }

  const width = 680;
  const height = 190;
  const padL = 42;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = recent.flatMap((s) =>
    [s.gatewayAvgMs, s.internetAvgMs].filter((v): v is number => v !== null)
  );
  const maxVal = Math.max(20, ...values, 10);
  const yMax = Math.ceil(maxVal / 10) * 10;

  const xFor = (i: number) =>
    padL + (recent.length === 1 ? plotW / 2 : (i / (recent.length - 1)) * plotW);
  const yFor = (val: number) => padT + plotH - (Math.min(val, yMax) / yMax) * plotH;

  const buildPath = (picker: (s: LatencySample) => number | null) => {
    let d = "";
    recent.forEach((s, i) => {
      const v = picker(s);
      if (v === null) return;
      const x = xFor(i).toFixed(1);
      const y = yFor(v).toFixed(1);
      d += d ? ` L ${x} ${y}` : `M ${x} ${y}`;
    });
    return d;
  };

  const gwPath = buildPath((s) => s.gatewayAvgMs);
  const inetPath = buildPath((s) => s.internetAvgMs);
  const hovered = hoverIdx !== null ? recent[hoverIdx] : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-[var(--text-secondary)]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" />
            Internet (1.1.1.1)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#3B82F6]" />
            Connected Gateway
          </span>
        </div>
        {hovered ? (
          <div className="font-mono-data text-[var(--text-primary)]">
            {formatTimeShort(hovered.timestamp)} — GW:{" "}
            {hovered.gatewayAvgMs !== null ? `${hovered.gatewayAvgMs} ms` : "offline"} • 1.1.1.1:{" "}
            {hovered.internetAvgMs !== null ? `${hovered.internetAvgMs} ms` : "offline"} • Loss:{" "}
            {hovered.internetLossPct}%
          </div>
        ) : (
          <div className="font-mono-data">Last {recent.length} checks</div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-48 select-none"
          role="img"
          aria-label="Gateway and internet latency history chart"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 0.5, 1].map((t) => {
            const val = Math.round(yMax * t);
            const y = yFor(val);
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray={t === 0 ? undefined : "3 3"}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="var(--text-secondary)"
                  className="font-mono-data"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {gwPath && (
            <path d={gwPath} fill="none" stroke="#3B82F6" strokeWidth="2" strokeLinejoin="round" />
          )}
          {inetPath && (
            <path
              d={inetPath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          )}

          {recent.map((s, i) => {
            const x = xFor(i);
            return (
              <g key={s.timestamp + i}>
                {s.internetAvgMs !== null && (
                  <circle
                    cx={x}
                    cy={yFor(s.internetAvgMs)}
                    r={hoverIdx === i ? 4.5 : 2.5}
                    fill="var(--accent)"
                  />
                )}
                {s.gatewayAvgMs !== null && (
                  <circle
                    cx={x}
                    cy={yFor(s.gatewayAvgMs)}
                    r={hoverIdx === i ? 4 : 2}
                    fill="#3B82F6"
                  />
                )}
                <rect
                  x={x - plotW / Math.max(recent.length * 2, 2)}
                  y={padT}
                  width={plotW / Math.max(recent.length - 1, 1)}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                />
              </g>
            );
          })}

          <text
            x={padL}
            y={height - 6}
            fontSize="11"
            fill="var(--text-secondary)"
            className="font-mono-data"
          >
            {formatTimeShort(recent[0].timestamp)}
          </text>
          <text
            x={width - padR}
            y={height - 6}
            textAnchor="end"
            fontSize="11"
            fill="var(--text-secondary)"
            className="font-mono-data"
          >
            {formatTimeShort(recent[recent.length - 1].timestamp)}
          </text>
        </svg>
      </div>
    </div>
  );
}

export function OverviewPanel({
  routerOnline,
  error,
  status,
  deviceCount,
  wifiCount,
  wiredCount,
  latestSample,
  history,
  revealIds,
  onRunHealthCheck,
  checkingHealth,
}: OverviewPanelProps) {
  const internetUp = latestSample
    ? latestSample.internetOnline
    : status?.wan.status.includes("Connected") ?? false;
  const dnsOk = latestSample
    ? latestSample.dnsRouterOk || latestSample.dnsDirectOk
    : (status?.wan.dnsServers.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      {!routerOnline && (
        <div
          role="alert"
          className="surface-card border-[var(--status-danger)] bg-[var(--status-danger-soft)] p-4 flex items-start gap-3"
        >
          <XCircle className="h-5 w-5 text-[var(--status-danger)] shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-sm text-[var(--status-danger)]">
              Router is currently unreachable
            </p>
            <p className="text-sm text-[var(--text-primary)] mt-0.5">
              {error || "Unable to connect to your router. If the router is restarting, wait 40–60 seconds and refresh."}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-sm text-[var(--text-secondary)]">
            <span>Router</span>
            {routerOnline ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--status-ok)]" />
            ) : (
              <XCircle className="h-4 w-4 text-[var(--status-danger)]" />
            )}
          </div>
          <div className="mt-2 text-lg font-semibold">
            {routerOnline ? "Online" : "Offline"}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] font-mono-data">
            {revealIds ? status?.lan.ip ?? "—" : maskIp(status?.lan.ip)}
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-sm text-[var(--text-secondary)]">
            <span>Internet</span>
            <Globe className={`h-4 w-4 ${internetUp ? "text-[var(--status-ok)]" : "text-[var(--status-danger)]"}`} />
          </div>
          <div className="mt-2 text-lg font-semibold">
            {internetUp ? "Connected" : "Unreachable"}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] font-mono-data">
            {latestSample?.internetAvgMs !== null && latestSample?.internetAvgMs !== undefined
              ? `${latestSample.internetAvgMs} ms • ${latestSample.internetLossPct}% loss`
              : status?.wan.status ?? "Unknown"}
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-sm text-[var(--text-secondary)]">
            <span>Uptime</span>
            <Clock className="h-4 w-4 text-[var(--text-secondary)]" />
          </div>
          <div className="mt-2 text-lg font-semibold font-mono-data">
            {status?.uptimeText ?? "—"}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] font-mono-data">
            FW {status?.firmware ?? "—"}
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-sm text-[var(--text-secondary)]">
            <span>Connected devices</span>
            <Users className="h-4 w-4 text-[var(--text-secondary)]" />
          </div>
          <div className="mt-2 text-lg font-semibold font-mono-data">
            {deviceCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            {wifiCount} Wi-Fi • {wiredCount} Wired
          </div>
        </div>
      </div>

      <section className="surface-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Activity className="h-4 w-4 text-[var(--accent)]" />
              Latency and packet loss history
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Session-scoped ICMP checks to gateway and 1.1.1.1.
              {latestSample && (
                <span className="ml-1 font-mono-data">
                  Last check: {formatTimeShort(latestSample.timestamp)}
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onRunHealthCheck}
            disabled={checkingHealth}
            className="btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${checkingHealth ? "animate-spin" : ""}`} />
            {checkingHealth ? "Checking..." : "Run health check"}
          </button>
        </div>

        <LatencyChart history={history} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="surface-card p-5">
          <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
            <Wifi className="h-4 w-4 text-[var(--accent)]" />
            Wireless status
          </h2>
          <dl className="divide-y divide-[var(--border-subtle)] text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">SSID</dt>
              <dd className="font-medium font-mono-data">
                {revealIds ? status?.wireless.ssid || "—" : "•••••• (hidden)"}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Radio state</dt>
              <dd className="font-medium">
                {status?.wireless.enabled ? "Enabled" : "Disabled"}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Standard & band</dt>
              <dd className="font-medium">{status?.wireless.bandLabel ?? "—"}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Channel & width</dt>
              <dd className="font-medium font-mono-data">
                Ch {status?.wireless.channel ?? "—"} • {status?.wireless.channelWidthMHz ?? "—"} MHz
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Security</dt>
              <dd className="font-medium">{status?.wireless.encryption ?? "—"}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">BSSID</dt>
              <dd className="font-mono-data">
                {revealIds ? status?.wireless.bssid || "—" : maskMac(status?.wireless.bssid)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold flex items-center gap-2 mb-4">
            <Globe className="h-4 w-4 text-[var(--accent)]" />
            WAN, LAN & DNS
          </h2>
          <dl className="divide-y divide-[var(--border-subtle)] text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">WAN IP / Gateway</dt>
              <dd className="font-mono-data">
                {revealIds
                  ? `${status?.wan.ip ?? "—"} → ${status?.wan.gateway ?? "—"}`
                  : `${maskIp(status?.wan.ip)} → ${maskIp(status?.wan.gateway)}`}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">DNS resolution</dt>
              <dd className="font-medium">
                {dnsOk ? "Working" : "Failing"}
                {latestSample?.dnsRouterMs !== null && latestSample?.dnsRouterMs !== undefined
                  ? ` (Router ${latestSample.dnsRouterMs} ms / 1.1.1.1 ${latestSample.dnsDirectMs} ms)`
                  : ""}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Configured DNS</dt>
              <dd className="font-mono-data text-right">
                {status?.wan.dnsServers.length ? status.wan.dnsServers.join(", ") : "Auto"}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">LAN Gateway / DHCP</dt>
              <dd className="font-mono-data">
                {revealIds ? status?.lan.ip ?? "—" : maskIp(status?.lan.ip)} (
                {status?.lan.dhcpEnabled ? "DHCP On" : "Off"})
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Gateway RTT / Loss</dt>
              <dd className="font-mono-data">
                {latestSample?.gatewayAvgMs !== null && latestSample?.gatewayAvgMs !== undefined
                  ? `${latestSample.gatewayAvgMs} ms • ${latestSample.gatewayLossPct}% loss`
                  : "Run health check"}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--text-secondary)]">Build date</dt>
              <dd className="font-mono-data">{status?.buildTime ?? "—"}</dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="surface-card p-4 flex items-start gap-3 text-sm text-[var(--text-secondary)]">
        <AlertTriangle className="h-4 w-4 text-[var(--status-warn)] shrink-0 mt-0.5" />
        <div>
          <span className="font-medium text-[var(--text-primary)]">
            Privacy masking active:
          </span>{" "}
          {revealIds
            ? "Network identifiers (IPs, MACs, SSID) are currently visible. Click Hide IDs in the header to mask them."
            : "Network identifiers (IPs, MACs, SSID) are masked by default. Click Reveal IDs in the header to inspect exact addresses."}
        </div>
      </div>
    </div>
  );
}
