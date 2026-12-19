import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { downloadConfigBackup } from "@/lib/router-client";
import { getSessionRouterProfile } from "@/lib/router-session";

export async function GET(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const profile = getSessionRouterProfile(auth.session.sid);
  if (!profile) {
    return NextResponse.json({ error: "No router connected." }, { status: 400 });
  }

  try {
    const buf = await downloadConfigBackup(profile);
    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="router-config-${date}.dat"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup download failed." },
      { status: 502 }
    );
  }
}
