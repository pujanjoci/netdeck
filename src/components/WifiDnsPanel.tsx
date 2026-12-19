"use client";

import { Lock, Save } from "lucide-react";
import { useEffect, useState } from "react";
import type { InterfaceStats, WifiDnsConfig } from "@/lib/types";

interface WifiDnsPanelProps {
  stats: InterfaceStats | null;
  revealIds: boolean;
  onConfigSaved: () => Promise<void>;
}

export function WifiDnsPanel({ stats, revealIds, onConfigSaved }: WifiDnsPanelProps) {
  const [config, setConfig] = useState<WifiDnsConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [channel, setChannel] = useState(6);
  const [channelWidthMHz, setChannelWidthMHz] = useState<20 | 40>(20);
  const [bandOption, setBandOption] = useState<9 | 10 | 7>(9);
  const [txPowerIndex, setTxPowerIndex] = useState(0);
  const [protection11g, setProtection11g] = useState(true);
  const [savingWifi, setSavingWifi] = useState(false);
  const [wifiFeedback, setWifiFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [dnsMode, setDnsMode] = useState<"dnsAuto" | "dnsManual">("dnsManual");
  const [dns1, setDns1] = useState("1.1.1.1");
  const [dns2, setDns2] = useState("8.8.8.8");
  const [dns3, setDns3] = useState("9.9.9.9");
  const [savingDns, setSavingDns] = useState(false);
  const [dnsFeedback, setDnsFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch("/api/router/config", { cache: "no-store" });
        const data = (await res.json()) as { ok?: boolean; config?: WifiDnsConfig; error?: string };
        if (!res.ok || !data.config) {
          if (active) setLoadError(data.error || "Unable to load router configuration.");
          return;
        }
        if (!active) return;
        const c = data.config;
        setConfig(c);
        setChannel(c.channel);
        setChannelWidthMHz(c.channelWidthMHz);
        setBandOption(c.bandCode === 11 ? 10 : c.bandCode === 8 ? 7 : 9);
        setTxPowerIndex(c.txPowerIndex);
        setProtection11g(c.protection11g);
        setDnsMode(c.dnsMode);
        setDns1(c.dns1 || "1.1.1.1");
        setDns2(c.dns2 || "8.8.8.8");
        setDns3(c.dns3 || "9.9.9.9");
      } catch {
        if (active) setLoadError("Network error while loading router configuration.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function saveWifi(e: React.FormEvent) {
    e.preventDefault();
    setSavingWifi(true);
    setWifiFeedback(null);
    try {
      const res = await fetch("/api/router/wifi", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          channelWidthMHz,
          bandOption,
          txPowerIndex,
          protection11g,
          rebootNow: false,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setWifiFeedback({ ok: false, text: data.error || "Failed to save Wi-Fi settings." });
        return;
      }
      setWifiFeedback({
        ok: true,
        text: "Wi-Fi settings saved to flash. Restart the router in Controls for radio changes to take full effect.",
      });
      await onConfigSaved();
    } catch {
      setWifiFeedback({ ok: false, text: "Request failed while saving Wi-Fi settings." });
    } finally {
      setSavingWifi(false);
    }
  }

  async function saveDns(e: React.FormEvent) {
    e.preventDefault();
    setSavingDns(true);
    setDnsFeedback(null);
    try {
      const res = await fetch("/api/router/dns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dnsMode,
          dns1,
          dns2,
          dns3,
          rebootNow: false,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setDnsFeedback({ ok: false, text: data.error || "Failed to save DNS settings." });
        return;
      }
      setDnsFeedback({
        ok: true,
        text: "WAN DNS settings saved. Restart the router in Controls if active DHCP/DNS leases need a refresh.",
      });
      await onConfigSaved();
    } catch {
      setDnsFeedback({ ok: false, text: "Request failed while saving DNS settings." });
    } finally {
      setSavingDns(false);
    }
  }

  if (loading) {
    return (
      <div className="surface-card p-8 text-center text-sm text-[var(--text-secondary)]">
        Reading live wireless and WAN configuration from connected router...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="surface-card p-6 text-sm text-[var(--status-danger)]">
        {loadError}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="surface-card p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Lock className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <div className="text-sm">
            <span className="font-medium">Protected Wi-Fi credentials:</span>{" "}
            SSID{" "}
            <span className="font-mono-data font-medium">
              {revealIds ? config?.ssid || "—" : "••••••"}
            </span>{" "}
            and your wireless password are preserved automatically and cannot be changed here.
          </div>
        </div>
        <span className="text-xs font-mono-data text-[var(--text-secondary)] whitespace-nowrap">
          2.4 GHz
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={saveWifi} className="surface-card p-5 space-y-4">
          <h2 className="text-base font-semibold">2.4 GHz radio tuning</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wifi-channel" className="block text-sm font-medium mb-1">
                Channel
              </label>
              <select
                id="wifi-channel"
                value={channel}
                onChange={(e) => setChannel(Number(e.target.value))}
                className="input-field w-full"
              >
                <option value={0}>Auto</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((ch) => (
                  <option key={ch} value={ch}>
                    Channel {ch}
                    {ch === 1 || ch === 6 || ch === 11
                      ? " (Non-overlapping)"
                      : ch >= 12
                        ? " (Compatibility risk)"
                        : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="wifi-width" className="block text-sm font-medium mb-1">
                Channel width
              </label>
              <select
                id="wifi-width"
                value={channelWidthMHz}
                onChange={(e) => setChannelWidthMHz(Number(e.target.value) === 40 ? 40 : 20)}
                className="input-field w-full"
              >
                <option value={20}>20 MHz (Recommended for stability)</option>
                <option value={40}>40 MHz</option>
              </select>
            </div>

            <div>
              <label htmlFor="wifi-band" className="block text-sm font-medium mb-1">
                Wireless standard
              </label>
              <select
                id="wifi-band"
                value={bandOption}
                onChange={(e) => setBandOption(Number(e.target.value) as 9 | 10 | 7)}
                className="input-field w-full"
              >
                <option value={9}>2.4 GHz (G + N) — Recommended</option>
                <option value={10}>2.4 GHz (B + G + N)</option>
                <option value={7}>2.4 GHz (N only)</option>
              </select>
            </div>

            <div>
              <label htmlFor="wifi-power" className="block text-sm font-medium mb-1">
                Transmission power
              </label>
              <select
                id="wifi-power"
                value={txPowerIndex}
                onChange={(e) => setTxPowerIndex(Number(e.target.value))}
                className="input-field w-full"
              >
                <option value={0}>100%</option>
                <option value={1}>70%</option>
                <option value={2}>50%</option>
                <option value={3}>35%</option>
                <option value={4}>15%</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={protection11g}
              onChange={(e) => setProtection11g(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>Enable 802.11g protection (reduces collisions in dense 2.4 GHz areas)</span>
          </label>

          {wifiFeedback && (
            <div
              className={`rounded-lg px-3.5 py-2.5 text-sm border ${
                wifiFeedback.ok
                  ? "border-[var(--status-ok)] bg-[var(--accent-soft)] text-[var(--status-ok)]"
                  : "border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
              }`}
            >
              {wifiFeedback.text}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={savingWifi}
              className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm"
            >
              <Save className="h-4 w-4" />
              {savingWifi ? "Saving..." : "Save Wi-Fi settings"}
            </button>
          </div>
        </form>

        <form onSubmit={saveDns} className="surface-card p-5 space-y-4">
          <h2 className="text-base font-semibold">WAN DNS configuration</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            WAN connection stays on ISP DHCP (<span className="font-mono-data">autoIp</span>). Only DNS resolvers are configured here.
          </p>

          <div className="flex gap-4 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="dnsMode"
                checked={dnsMode === "dnsManual"}
                onChange={() => setDnsMode("dnsManual")}
                className="accent-[var(--accent)]"
              />
              Manual DNS
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="dnsMode"
                checked={dnsMode === "dnsAuto"}
                onChange={() => setDnsMode("dnsAuto")}
                className="accent-[var(--accent)]"
              />
              ISP Auto DNS
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="dns1" className="block text-xs text-[var(--text-secondary)] mb-1">
                Primary DNS
              </label>
              <input
                id="dns1"
                type="text"
                disabled={dnsMode === "dnsAuto"}
                value={dns1}
                onChange={(e) => setDns1(e.target.value)}
                className="input-field w-full font-mono-data text-sm disabled:opacity-50"
              />
            </div>
            <div>
              <label htmlFor="dns2" className="block text-xs text-[var(--text-secondary)] mb-1">
                Secondary DNS
              </label>
              <input
                id="dns2"
                type="text"
                disabled={dnsMode === "dnsAuto"}
                value={dns2}
                onChange={(e) => setDns2(e.target.value)}
                className="input-field w-full font-mono-data text-sm disabled:opacity-50"
              />
            </div>
            <div>
              <label htmlFor="dns3" className="block text-xs text-[var(--text-secondary)] mb-1">
                Tertiary DNS
              </label>
              <input
                id="dns3"
                type="text"
                disabled={dnsMode === "dnsAuto"}
                value={dns3}
                onChange={(e) => setDns3(e.target.value)}
                className="input-field w-full font-mono-data text-sm disabled:opacity-50"
              />
            </div>
          </div>

          {dnsFeedback && (
            <div
              className={`rounded-lg px-3.5 py-2.5 text-sm border ${
                dnsFeedback.ok
                  ? "border-[var(--status-ok)] bg-[var(--accent-soft)] text-[var(--status-ok)]"
                  : "border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
              }`}
            >
              {dnsFeedback.text}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={savingDns}
              className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm"
            >
              <Save className="h-4 w-4" />
              {savingDns ? "Saving..." : "Save DNS settings"}
            </button>
          </div>
        </form>
      </div>

      {stats && (
        <section className="surface-card p-5">
          <h2 className="text-base font-semibold mb-3">Interface packet counters</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <th className="py-2 pr-4 font-medium">Interface</th>
                  <th className="py-2 px-4 font-medium">TX Packets</th>
                  <th className="py-2 pl-4 font-medium">RX Packets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono-data">
                <tr>
                  <td className="py-2 pr-4 font-sans">Wireless LAN</td>
                  <td className="py-2 px-4">{stats.wirelessTxPackets.toLocaleString()}</td>
                  <td className="py-2 pl-4">{stats.wirelessRxPackets.toLocaleString()}</td>
                </tr>
                {stats.lanPorts.map((p) => (
                  <tr key={p.name}>
                    <td className="py-2 pr-4 font-sans">{p.name}</td>
                    <td className="py-2 px-4">{p.txPackets.toLocaleString()}</td>
                    <td className="py-2 pl-4">{p.rxPackets.toLocaleString()}</td>
                  </tr>
                ))}
                <tr>
                  <td className="py-2 pr-4 font-sans">Ethernet WAN</td>
                  <td className="py-2 px-4">{stats.wanTxPackets.toLocaleString()}</td>
                  <td className="py-2 pl-4">{stats.wanRxPackets.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
