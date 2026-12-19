import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { factoryResetRouter } from "@/lib/router-client";
import { getSessionRouterProfile } from "@/lib/router-session";

const REQUIRED_PHRASE = "CONFIRM FACTORY RESET";

export async function POST(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const profile = getSessionRouterProfile(auth.session.sid);
  if (!profile) {
    return NextResponse.json({ error: "No router connected." }, { status: 400 });
  }

  let body: { confirm?: boolean; phrase?: string };
  try {
    body = (await req.json()) as { confirm?: boolean; phrase?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  if (body.confirm !== true || body.phrase !== REQUIRED_PHRASE) {
    return NextResponse.json(
      {
        error: `Factory reset blocked. Exact confirmation phrase "${REQUIRED_PHRASE}" is required.`,
      },
      { status: 400 }
    );
  }

  try {
    await factoryResetRouter(profile);
    return NextResponse.json({
      ok: true,
      message: "Factory reset triggered.",
      initiatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Factory reset request failed." },
      { status: 502 }
    );
  }
}
