import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { runDnsLookup, runPing } from "@/lib/diagnostics";
import { getRouterStatus } from "@/lib/router-client";
import {
  appendSessionLatencySample,
  getSessionRouterProfile,
} from "@/lib/router-session";

export async function GET(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const sid = auth.session.sid;
  const profile = getSessionRouterProfile(sid);
  if (!profile) {
    return NextResponse.json(
      { error: "No router connected in this session." },
      { status: 400 }
    );
  }

  const gatewayIp = new URL(profile.hostUrl).hostname;
  const url = new URL(req.url);
  const shouldRecord = url.searchParams.get("record") === "1";

  const [gatewayPing, internetPing, dnsRouter, dnsDirect, routerStatusResult] =
    await Promise.all([
      runPing(gatewayIp, 2),
      runPing("1.1.1.1", 2),
      runDnsLookup("cloudflare.com", gatewayIp),
      runDnsLookup("cloudflare.com", "1.1.1.1"),
      getRouterStatus(profile).catch(() => null),
    ]);

  const routerOnline = routerStatusResult !== null;
  const internetOnline = internetPing.reachable && (dnsRouter.ok || dnsDirect.ok);

  const sample = {
    timestamp: new Date().toISOString(),
    routerOnline,
    internetOnline,
    gatewayAvgMs: gatewayPing.avgMs,
    gatewayLossPct: gatewayPing.packetLossPct,
    internetAvgMs: internetPing.avgMs,
    internetLossPct: internetPing.packetLossPct,
    dnsRouterOk: dnsRouter.ok,
    dnsRouterMs: dnsRouter.latencyMs,
    dnsDirectOk: dnsDirect.ok,
    dnsDirectMs: dnsDirect.latencyMs,
  };

  if (shouldRecord) {
    appendSessionLatencySample(sid, sample);
  }

  return NextResponse.json({
    ...sample,
    uptimeText: routerStatusResult?.uptimeText ?? null,
    uptimeSeconds: routerStatusResult?.uptimeSeconds ?? null,
    ssid: routerStatusResult?.wireless.ssid ?? null,
    channel: routerStatusResult?.wireless.channel ?? null,
  });
}
