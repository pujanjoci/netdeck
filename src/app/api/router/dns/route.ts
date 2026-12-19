import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getWifiAndDnsConfig, RouterError, updateWanDnsSettings } from "@/lib/router-client";
import { getSessionRouterProfile } from "@/lib/router-session";

export async function PATCH(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const profile = getSessionRouterProfile(auth.session.sid);
  if (!profile) {
    return NextResponse.json({ error: "No router connected." }, { status: 400 });
  }

  let body: {
    dnsMode?: "dnsAuto" | "dnsManual";
    dns1?: string;
    dns2?: string;
    dns3?: string;
    rebootNow?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  try {
    const result = await updateWanDnsSettings(profile, {
      dnsMode: body.dnsMode === "dnsAuto" ? "dnsAuto" : "dnsManual",
      dns1: body.dns1?.trim(),
      dns2: body.dns2?.trim(),
      dns3: body.dns3?.trim(),
      rebootNow: Boolean(body.rebootNow),
    });

    const config = result.rebootTriggered
      ? null
      : await getWifiAndDnsConfig(profile).catch(() => null);
    return NextResponse.json({
      ok: true,
      rebootTriggered: result.rebootTriggered,
      requiresReboot: !result.rebootTriggered,
      config,
    });
  } catch (err) {
    const code = err instanceof RouterError && err.code === "VALIDATION" ? 400 : 502;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update DNS settings." },
      { status: code }
    );
  }
}
