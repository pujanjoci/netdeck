"use client";

import {
  Activity,
  Eye,
  EyeOff,
  LayoutDashboard,
  LogOut,
  Power,
  RefreshCw,
  Router,
  SlidersHorizontal,
  Unplug,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type {
  ConnectedDevice,
  InterfaceStats,
  LatencySample,
  RouterConnectionMeta,
  RouterStatus,
} from "@/lib/types";
import { ConnectRouterPanel } from "./ConnectRouterPanel";
import { ControlsPanel } from "./ControlsPanel";
import { DevicesPanel } from "./DevicesPanel";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import { OverviewPanel } from "./OverviewPanel";
import { ThemeToggle } from "./ThemeToggle";
import { WifiDnsPanel } from "./WifiDnsPanel";

type TabId = "overview" | "devices" | "wifi" | "diagnostics" | "controls";

interface OverviewResponse {
  connected: boolean;
  meta?: RouterConnectionMeta;
  routerOnline: boolean;
  error?: string;
  status: RouterStatus | null;
  devices: ConnectedDevice[];
  stats: InterfaceStats | null;
  latestSample: LatencySample | null;
  history: LatencySample[];
}

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "devices", label: "Devices", icon: Users },
  { id: "wifi", label: "Wi-Fi & DNS", icon: SlidersHorizontal },
  { id: "diagnostics", label: "Diagnostics", icon: Activity },
  { id: "controls", label: "Controls", icon: Power },
];

export function DashboardApp({ username }: { username: string }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [revealIds, setRevealIds] = useState(false);

  const fetchOverview = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      try {
        const res = await fetch("/api/router/overview", { cache: "no-store" });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const json = (await res.json()) as OverviewResponse;
        setData(json);
      } catch {
        setData((prev) => ({
          connected: prev?.connected ?? false,
          meta: prev?.meta,
          routerOnline: false,
          error: "Unable to reach local console API.",
          status: prev?.status ?? null,
          devices: prev?.devices ?? [],
          stats: prev?.stats ?? null,
          latestSample: prev?.latestSample ?? null,
          history: prev?.history ?? [],
        }));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router]
  );

  const runHealthCheck = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch("/api/router/health?record=1", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      await fetchOverview(false);
    } finally {
      setCheckingHealth(false);
    }
  }, [fetchOverview, router]);

  useEffect(() => {
    let active = true;
    async function loadOverview() {
      try {
        const res = await fetch("/api/router/overview", { cache: "no-store" });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        const json = (await res.json()) as OverviewResponse;
        if (active) setData(json);
      } catch {
        if (active) {
          setData((prev) => ({
            connected: prev?.connected ?? false,
            meta: prev?.meta,
            routerOnline: false,
            error: "Unable to reach local console API.",
            status: prev?.status ?? null,
            devices: prev?.devices ?? [],
            stats: prev?.stats ?? null,
            latestSample: prev?.latestSample ?? null,
            history: prev?.history ?? [],
          }));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadOverview();
    const id = setInterval(() => {
      void loadOverview();
    }, 30000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [router]);

  async function handleDisconnect() {
    await fetch("/api/router/connection", { method: "DELETE" });
    setRevealIds(false);
    setActiveTab("overview");
    await fetchOverview(false);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const connected = data?.connected ?? false;
  const devices = data?.devices ?? [];
  const wifiCount = devices.filter((d) => d.connectionType === "wifi").length;
  const wiredCount = devices.filter((d) => d.connectionType === "wired").length;

  const headerTitle = connected
    ? data?.status?.model || data?.meta?.label || "Connected Router"
    : "NetDeck Console";

  const headerSubtitle = connected
    ? `${revealIds ? data?.meta?.gatewayHost ?? data?.status?.lan.ip ?? "Gateway" : data?.meta?.maskedHost ?? "•••.•••.•••.•••"} • SSID ${revealIds ? data?.status?.wireless.ssid || "—" : "••••••"}`
    : "No router connected in this session";

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-0">
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Router className="h-5 w-5 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm sm:text-base truncate">
                  {headerTitle}
                </span>
                {connected && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                      data?.routerOnline
                        ? "bg-[var(--accent-soft)] text-[var(--status-ok)]"
                        : "bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        data?.routerOnline ? "bg-[var(--status-ok)]" : "bg-[var(--status-danger)]"
                      }`}
                    />
                    {data?.routerOnline ? "Online" : "Offline"}
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--text-secondary)] font-mono-data truncate">
                {headerSubtitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {connected && (
              <>
                <button
                  type="button"
                  onClick={() => setRevealIds((v) => !v)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-sm"
                  aria-label={revealIds ? "Hide network identifiers" : "Reveal network identifiers"}
                >
                  {revealIds ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  <span className="hidden lg:inline">{revealIds ? "Hide IDs" : "Reveal IDs"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fetchOverview(true)}
                  disabled={refreshing}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-sm"
                  aria-label="Refresh router status"
                >
                  <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-sm"
                  aria-label="Disconnect router from session"
                >
                  <Unplug className="h-4 w-4" />
                  <span className="hidden md:inline">Disconnect</span>
                </button>
              </>
            )}
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-sm"
              aria-label={`Sign out (${username})`}
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col md:flex-row gap-6">
        {loading && !data ? (
          <div className="flex-1 surface-card p-8 text-center text-sm text-[var(--text-secondary)]">
            Loading session...
          </div>
        ) : !connected ? (
          <main className="flex-1 py-4">
            <ConnectRouterPanel onConnected={() => fetchOverview(false)} />
          </main>
        ) : (
          <>
            <nav aria-label="Dashboard sections" className="hidden md:block w-52 shrink-0">
              <ul className="space-y-1 sticky top-22">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          active
                            ? "bg-[var(--accent)] text-white"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <main className="flex-1 min-w-0">
              {activeTab === "overview" && (
                <OverviewPanel
                  routerOnline={data?.routerOnline ?? false}
                  error={data?.error ?? null}
                  status={data?.status ?? null}
                  deviceCount={devices.length}
                  wifiCount={wifiCount}
                  wiredCount={wiredCount}
                  latestSample={data?.latestSample ?? null}
                  history={data?.history ?? []}
                  revealIds={revealIds}
                  onRunHealthCheck={runHealthCheck}
                  checkingHealth={checkingHealth}
                />
              )}
              {activeTab === "devices" && (
                <DevicesPanel devices={devices} revealIds={revealIds} />
              )}
              {activeTab === "wifi" && (
                <WifiDnsPanel
                  stats={data?.stats ?? null}
                  revealIds={revealIds}
                  onConfigSaved={() => fetchOverview(false)}
                />
              )}
              {activeTab === "diagnostics" && (
                <DiagnosticsPanel
                  history={data?.history ?? []}
                  revealIds={revealIds}
                  gatewayHost={data?.meta?.gatewayHost ?? "Gateway"}
                  onHistoryUpdated={(next) =>
                    setData((prev) => (prev ? { ...prev, history: next } : prev))
                  }
                />
              )}
              {activeTab === "controls" && (
                <ControlsPanel
                  routerName={data?.status?.model || data?.meta?.label || "router"}
                  ssid={data?.status?.wireless.ssid || ""}
                  revealIds={revealIds}
                  onRecovered={() => fetchOverview(false)}
                />
              )}
            </main>
          </>
        )}
      </div>

      {connected && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-20 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          <div className="grid grid-cols-5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex flex-col items-center justify-center py-2.5 px-1 text-[11px] font-medium ${
                    active ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Icon className="h-4 w-4 mb-1" />
                  <span className="truncate max-w-full">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
