import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { RouterError, testRouterConnection } from "@/lib/router-client";
import {
  clearSessionRouterProfile,
  getSessionRouterMeta,
  setSessionRouterProfile,
  validatePrivateRouterUrl,
} from "@/lib/router-session";
import type { RouterAdapterId } from "@/lib/types";

export async function GET(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;
  return NextResponse.json(getSessionRouterMeta(auth.session.sid));
}

export async function POST(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;

  let body: {
    label?: string;
    hostUrl?: string;
    username?: string;
    password?: string;
    adapter?: RouterAdapterId;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const label = (body.label || "").trim() || "Local Router";
  const username = (body.username || "").trim();
  const password = body.password || "";
  const adapter: RouterAdapterId = body.adapter === "realtek-boa" ? "realtek-boa" : "realtek-boa";

  if (!body.hostUrl || !username || !password) {
    return NextResponse.json(
      { error: "Router URL, username, and password are required." },
      { status: 400 }
    );
  }

  let normalizedUrl: string;
  try {
    normalizedUrl = validatePrivateRouterUrl(body.hostUrl).normalizedUrl;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid router URL." },
      { status: 400 }
    );
  }

  const profile = {
    label,
    hostUrl: normalizedUrl,
    username,
    password,
    adapter,
  };

  try {
    const { detectedModel } = await testRouterConnection(profile);
    setSessionRouterProfile(auth.session.sid, {
      ...profile,
      label: body.label?.trim() ? label : detectedModel,
    });
    return NextResponse.json({
      ok: true,
      detectedModel,
      meta: getSessionRouterMeta(auth.session.sid),
    });
  } catch (err) {
    const status = err instanceof RouterError && err.code === "AUTH_FAILED" ? 401 : 502;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to connect to router." },
      { status }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await requireApiAuth(req);
  if ("errorResponse" in auth) return auth.errorResponse;
  clearSessionRouterProfile(auth.session.sid);
  return NextResponse.json({ ok: true });
}
