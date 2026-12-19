import { NextResponse } from "next/server";
import {
  createSessionToken,
  getClientIpFromRequest,
  isPrivateLanIp,
  SESSION_COOKIE_NAME,
  verifyDashboardCredentials,
} from "@/lib/auth";

export async function POST(req: Request) {
  const clientIp = getClientIpFromRequest(req);
  if (!isPrivateLanIp(clientIp)) {
    return NextResponse.json(
      { error: "Access restricted to local network." },
      { status: 403 }
    );
  }

  let body: { username?: string; password?: string };
  try {
    body = (await req.json()) as { username?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const username = (body.username || "").trim();
  const password = body.password || "";

  if (!username || !password) {
    return NextResponse.json(
      { error: "Username and password are required." },
      { status: 400 }
    );
  }

  if (!verifyDashboardCredentials(username, password)) {
    return NextResponse.json(
      { error: "Invalid dashboard username or password." },
      { status: 401 }
    );
  }

  const token = createSessionToken(username);
  const res = NextResponse.json({ ok: true, user: username });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 12 * 60 * 60,
  });
  return res;
}
