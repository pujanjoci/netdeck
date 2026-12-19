import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";

export async function GET(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;
  return NextResponse.json({ authenticated: true, user: auth.session.user });
}
