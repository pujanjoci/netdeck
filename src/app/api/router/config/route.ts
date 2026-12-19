import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getWifiAndDnsConfig, RouterError } from "@/lib/router-client";
import { getSessionRouterProfile } from "@/lib/router-session";

export async function GET(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const profile = getSessionRouterProfile(auth.session.sid);
  if (!profile) {
    return NextResponse.json({ ok: false, error: "No router connected." }, { status: 400 });
  }

  try {
    const config = await getWifiAndDnsConfig(profile);
    return NextResponse.json({ ok: true, config });
  } catch (err) {
    const status = err instanceof RouterError && err.code === "AUTH_FAILED" ? 502 : 503;
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to read config" },
      { status }
    );
  }
}
