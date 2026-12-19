import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  runDiagnosticSuite,
  runDnsLookup,
  runPing,
  validateDiagnosticTarget,
} from "@/lib/diagnostics";
import { getRouterStatus } from "@/lib/router-client";
import {
  appendSessionLatencySample,
  getSessionRouterProfile,
} from "@/lib/router-session";

export async function POST(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const sid = auth.session.sid;
  const profile = getSessionRouterProfile(sid);
  if (!profile) {
    return NextResponse.json(
      { error: "Connect a router in this session before running diagnostics." },
      { status: 400 }
    );
  }

  const gatewayIp = new URL(profile.hostUrl).hostname;

  let body: {
    action?: "ping-gateway" | "ping-internet" | "ping-custom" | "dns" | "full-suite";
    target?: string;
    domain?: string;
    count?: number;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  try {
    const action = body.action || "full-suite";
    if (action === "ping-gateway") {
      const ping = await runPing(gatewayIp, body.count ?? 6);
      return NextResponse.json({ ok: true, action, ping });
    }
    if (action === "ping-internet") {
      const target = body.target ? validateDiagnosticTarget(body.target) : "1.1.1.1";
      const ping = await runPing(target, body.count ?? 6);
      return NextResponse.json({ ok: true, action, ping });
    }
    if (action === "ping-custom") {
      if (!body.target) {
        return NextResponse.json({ error: "Target IP or hostname is required." }, { status: 400 });
      }
      const ping = await runPing(body.target, body.count ?? 4);
      return NextResponse.json({ ok: true, action, ping });
    }
    if (action === "dns") {
      const domain = validateDiagnosticTarget(body.domain || "google.com");
      const [viaRouter, viaDirect] = await Promise.all([
        runDnsLookup(domain, gatewayIp),
        runDnsLookup(domain, "1.1.1.1"),
      ]);
      return NextResponse.json({ ok: true, action, viaRouter, viaDirect });
    }

    const status = await getRouterStatus(profile).catch(() => null);
    const upstreamIp = status?.wan.gateway && status.wan.gateway !== "0.0.0.0"
      ? status.wan.gateway
      : null;

    const suite = await runDiagnosticSuite(gatewayIp, upstreamIp);
    const history = appendSessionLatencySample(sid, {
      timestamp: suite.timestamp,
      routerOnline: status !== null,
      internetOnline:
        suite.internetPing.reachable &&
        (suite.dnsViaRouter.ok || suite.dnsViaCloudflare.ok),
      gatewayAvgMs: suite.gatewayPing.avgMs,
      gatewayLossPct: suite.gatewayPing.packetLossPct,
      internetAvgMs: suite.internetPing.avgMs,
      internetLossPct: suite.internetPing.packetLossPct,
      dnsRouterOk: suite.dnsViaRouter.ok,
      dnsRouterMs: suite.dnsViaRouter.latencyMs,
      dnsDirectOk: suite.dnsViaCloudflare.ok,
      dnsDirectMs: suite.dnsViaCloudflare.latencyMs,
    });

    return NextResponse.json({ ok: true, action, suite, history });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Diagnostic check failed." },
      { status: 400 }
    );
  }
}
