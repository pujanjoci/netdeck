import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getSessionLatencyHistory } from "@/lib/router-session";

export async function GET(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  const history = getSessionLatencyHistory(auth.session.sid);
  return NextResponse.json({ history });
}
