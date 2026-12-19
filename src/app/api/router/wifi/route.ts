import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getWifiAndDnsConfig, RouterError, updateWifiSettings } from "@/lib/router-client";
import { getSessionRouterProfile } from "@/lib/router-session";

export async function PATCH(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const profile = getSessionRouterProfile(auth.session.sid);
  if (!profile) {
    return NextResponse.json({ error: "No router connected." }, { status: 400 });
  }

  let body: {
    channel?: number;
    channelWidthMHz?: 20 | 40;
    bandOption?: 9 | 10 | 7;
    txPowerIndex?: number;
    protection11g?: boolean;
    rebootNow?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  try {
    const result = await updateWifiSettings(profile, {
      channel: Number(body.channel ?? 6),
      channelWidthMHz: body.channelWidthMHz === 40 ? 40 : 20,
      bandOption: body.bandOption === 10 || body.bandOption === 7 ? body.bandOption : 9,
      txPowerIndex: Number(body.txPowerIndex ?? 0),
      protection11g: Boolean(body.protection11g ?? true),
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
      { error: err instanceof Error ? err.message : "Failed to update Wi-Fi settings." },
      { status: code }
    );
  }
}
