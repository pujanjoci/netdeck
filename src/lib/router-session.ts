import crypto from "crypto";
import type {
  LatencySample,
  RouterAdapterId,
  RouterConnectionMeta,
  RouterConnectionProfile,
} from "./types";

interface VaultEntry {
  encryptedBlob: Buffer;
  iv: Buffer;
  tag: Buffer;
  label: string;
  adapter: RouterAdapterId;
  connectedAt: string;
  maskedHost: string;
  gatewayHost: string;
  history: LatencySample[];
}

const MAX_SAMPLES = 120;

const globalForVault = globalThis as unknown as {
  __netdeckRouterVault?: Map<string, VaultEntry>;
};

function getVault(): Map<string, VaultEntry> {
  if (!globalForVault.__netdeckRouterVault) {
    globalForVault.__netdeckRouterVault = new Map<string, VaultEntry>();
  }
  return globalForVault.__netdeckRouterVault;
}

function deriveSessionKey(sid: string): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET is missing or too short.");
  }
  return crypto.createHash("sha256").update(`${secret}:${sid}`, "utf8").digest();
}

export function validatePrivateRouterUrl(rawUrl: string): { normalizedUrl: string; hostname: string } {
  let parsed: URL;
  try {
    const trimmed = rawUrl.trim();
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
    parsed = new URL(withScheme);
  } catch {
    throw new Error("Router URL must be a valid http:// or https:// address.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS protocols are supported.");
  }

  const host = parsed.hostname;
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4Match) {
    throw new Error("Router host must be a private IPv4 address (e.g., 192.168.1.1).");
  }

  const [a, b, c, d] = ipv4Match.slice(1).map(Number);
  if ([a, b, c, d].some((oct) => oct < 0 || oct > 255)) {
    throw new Error("Invalid IPv4 address.");
  }

  const isPrivate =
    a === 10 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 127 && b === 0 && c === 0 && d === 1);

  if (!isPrivate) {
    throw new Error("Router address must be a private local network IP (RFC1918).");
  }

  const portPart = parsed.port ? `:${parsed.port}` : "";
  return {
    normalizedUrl: `${parsed.protocol}//${host}${portPart}`,
    hostname: host,
  };
}

function maskHostIp(hostname: string): string {
  const parts = hostname.split(".");
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.•••.•••`;
  }
  return "•••.•••.•••.•••";
}

export function setSessionRouterProfile(sid: string, profile: RouterConnectionProfile): void {
  const { normalizedUrl, hostname } = validatePrivateRouterUrl(profile.hostUrl);
  const cleanProfile: RouterConnectionProfile = {
    label: profile.label.trim() || "Local Router",
    hostUrl: normalizedUrl,
    username: profile.username,
    password: profile.password,
    adapter: profile.adapter || "realtek-boa",
  };

  const key = deriveSessionKey(sid);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(cleanProfile), "utf8");
  const encryptedBlob = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  const existing = getVault().get(sid);
  getVault().set(sid, {
    encryptedBlob,
    iv,
    tag,
    label: cleanProfile.label,
    adapter: cleanProfile.adapter,
    connectedAt: new Date().toISOString(),
    maskedHost: maskHostIp(hostname),
    gatewayHost: hostname,
    history: existing?.history ?? [],
  });
}

export function getSessionRouterProfile(sid: string): RouterConnectionProfile | null {
  const entry = getVault().get(sid);
  if (!entry) return null;

  try {
    const key = deriveSessionKey(sid);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, entry.iv);
    decipher.setAuthTag(entry.tag);
    const plaintext = Buffer.concat([
      decipher.update(entry.encryptedBlob),
      decipher.final(),
    ]);
    return JSON.parse(plaintext.toString("utf8")) as RouterConnectionProfile;
  } catch {
    getVault().delete(sid);
    return null;
  }
}

export function getSessionRouterMeta(sid: string): RouterConnectionMeta {
  const entry = getVault().get(sid);
  if (!entry) {
    return { connected: false };
  }
  return {
    connected: true,
    label: entry.label,
    adapter: entry.adapter,
    connectedAt: entry.connectedAt,
    maskedHost: entry.maskedHost,
    gatewayHost: entry.gatewayHost,
  };
}

export function clearSessionRouterProfile(sid: string): void {
  getVault().delete(sid);
}

export function getSessionLatencyHistory(sid: string): LatencySample[] {
  return getVault().get(sid)?.history ?? [];
}

export function appendSessionLatencySample(
  sid: string,
  sample: LatencySample
): LatencySample[] {
  const entry = getVault().get(sid);
  if (!entry) return [];
  entry.history = [...entry.history, sample].slice(-MAX_SAMPLES);
  return entry.history;
}
