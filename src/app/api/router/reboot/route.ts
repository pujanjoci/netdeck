import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { rebootRouter } from "@/lib/router-client";
import { getSessionRouterProfile } from "@/lib/router-session";

export async function POST(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const profile = getSessionRouterProfile(auth.session.sid);
  if (!profile) {
    return NextResponse.json({ error: "No router connected." }, { status: 400 });
  }

  let body: { confirm?: boolean };
  try {
    body = (await req.json()) as { confirm?: boolean };
  } catch {
    return NextResponse.json({ error: "Confirmation payload required." }, { status: 400 });
  }

  if (body.confirm !== true) {
    return NextResponse.json(
      { error: "Explicit confirmation is required to restart the router." },
      { status: 400 }
    );
  }

  try {
    await rebootRouter(profile);
    return NextResponse.json({
      ok: true,
      message: "Router restart command accepted. Temporary disconnection expected.",
      initiatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to trigger router restart." },
      { status: 502 }
    );
  }
}
