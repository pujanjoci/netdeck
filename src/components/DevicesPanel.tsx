"use client";

import { Cable, Search, Wifi } from "lucide-react";
import { useMemo, useState } from "react";
import type { ConnectedDevice } from "@/lib/types";

interface DevicesPanelProps {
  devices: ConnectedDevice[];
  revealIds: boolean;
}

function formatLease(sec: number | null): string {
  if (sec === null) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
}

function maskIp(ip: string | null): string {
  if (!ip) return "No active DHCP";
  const parts = ip.split(".");
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.•••.${parts[3]}` : "•••.•••.•••.•••";
}

function maskMac(mac: string): string {
  return `${mac.slice(0, 5)}:••:••:••:${mac.slice(-2)}`;
}

export function DevicesPanel({ devices, revealIds }: DevicesPanelProps) {
  const [filter, setFilter] = useState<"all" | "wifi" | "wired">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return devices.filter((d) => {
      if (filter !== "all" && d.connectionType !== filter) return false;
      if (!q) return true;
      return (
        d.mac.toLowerCase().includes(q) ||
        (d.ip ?? "").toLowerCase().includes(q) ||
        (d.mode ?? "").toLowerCase().includes(q)
      );
    });
  }, [devices, filter, query]);

  const wifiCount = devices.filter((d) => d.connectionType === "wifi").length;
  const wiredCount = devices.filter((d) => d.connectionType === "wired").length;

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(["all", "wifi", "wired"] as const).map((tab) => {
            const label =
              tab === "all"
                ? `All (${devices.length})`
                : tab === "wifi"
                  ? `Wi-Fi (${wifiCount})`
                  : `Wired (${wiredCount})`;
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-white"
                    : "bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by IP or MAC..."
            aria-label="Filter connected devices by IP or MAC"
            className="input-field w-full pl-9 py-1.5 text-sm"
          />
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
            No matching devices found in the router&apos;s wireless or DHCP tables.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]">
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">IP Address</th>
                  <th className="py-3 px-4 font-medium">MAC Address</th>
                  <th className="py-3 px-4 font-medium">TX Rate</th>
                  <th className="py-3 px-4 font-medium">TX / RX Packets</th>
                  <th className="py-3 px-4 font-medium">DHCP Lease</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((d) => {
                  const lowRate = d.txRateMbps !== null && d.txRateMbps < 15;
                  return (
                    <tr key={d.mac} className="hover:bg-[var(--bg-muted)]/50">
                      <td className="py-3 px-4 whitespace-nowrap">
                        {d.connectionType === "wifi" ? (
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Wifi className="h-4 w-4 text-[var(--accent)]" />
                            Wi-Fi ({d.mode || "11N"})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                            <Cable className="h-4 w-4" />
                            Wired / Lease
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-data whitespace-nowrap">
                        {revealIds ? d.ip ?? "No active DHCP" : maskIp(d.ip)}
                      </td>
                      <td className="py-3 px-4 font-mono-data whitespace-nowrap">
                        {revealIds ? d.mac : maskMac(d.mac)}
                      </td>
                      <td className="py-3 px-4 font-mono-data whitespace-nowrap">
                        {d.txRateMbps !== null ? (
                          <span
                            className={
                              lowRate ? "text-[var(--status-warn)] font-medium" : ""
                            }
                          >
                            {d.txRateMbps} Mbps{lowRate ? " (Weak)" : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-data whitespace-nowrap text-[var(--text-secondary)]">
                        {d.txPackets !== null
                          ? `${d.txPackets.toLocaleString()} / ${d.rxPackets?.toLocaleString() ?? 0}`
                          : "—"}
                      </td>
                      <td className="py-3 px-4 font-mono-data whitespace-nowrap text-[var(--text-secondary)]">
                        {formatLease(d.dhcpLeaseRemainingSec)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-[var(--text-secondary)]">
        Combined from <span className="font-mono-data">/wlstatbl.htm</span> and{" "}
        <span className="font-mono-data">/dhcptbl.htm</span>. When firmware does not expose dBm RSSI or client hostnames, wireless link health is reflected in the live TX Rate column.
      </p>
    </div>
  );
}
