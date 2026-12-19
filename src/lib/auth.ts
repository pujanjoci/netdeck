import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "netdeck_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface SessionPayload {
  sid: string;
  user: string;
  exp: number;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET is missing or too short in environment.");
  }
  return secret;
}

export function getDashboardCredentials(): { user: string; pass: string } {
  const user = process.env.DASHBOARD_ADMIN_USER || "admin";
  const pass = process.env.DASHBOARD_ADMIN_PASSWORD;
  if (!pass) {
    throw new Error("DASHBOARD_ADMIN_PASSWORD is missing in environment.");
  }
  return { user, pass };
}

export function verifyDashboardCredentials(username: string, password: string): boolean {
  const expected = getDashboardCredentials();
  const userBuf = Buffer.from(username, "utf8");
  const expectedUserBuf = Buffer.from(expected.user, "utf8");
  const passBuf = Buffer.from(password, "utf8");
  const expectedPassBuf = Buffer.from(expected.pass, "utf8");

  if (userBuf.length !== expectedUserBuf.length || passBuf.length !== expectedPassBuf.length) {
    return false;
  }
  return (
    crypto.timingSafeEqual(userBuf, expectedUserBuf) &&
    crypto.timingSafeEqual(passBuf, expectedPassBuf)
  );
}

export function createSessionToken(user: string): string {
  const payload: SessionPayload = {
    sid: crypto.randomBytes(16).toString("hex"),
    user,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.sid || !parsed.user || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isPrivateLanIp(rawIp: string | null | undefined): boolean {
  if (!rawIp) return true;
  const ip = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
  if (ip === "127.0.0.1" || ip === "::1" || ip === "localhost") return true;
  if (ip.startsWith("192.168.") || ip.startsWith("10.")) return true;
  if (ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) return true;

  const match172 = /^172\.(\d{1,3})\./.exec(ip);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function getClientIpFromRequest(req: Request): string | null {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded;
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp;
  return null;
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireApiAuth(
  req: Request
): Promise<{ session: SessionPayload } | { errorResponse: NextResponse }> {
  const clientIp = getClientIpFromRequest(req);
  if (!isPrivateLanIp(clientIp)) {
    return {
      errorResponse: NextResponse.json(
        { error: "Access restricted to local network." },
        { status: 403 }
      ),
    };
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  return { session };
}
