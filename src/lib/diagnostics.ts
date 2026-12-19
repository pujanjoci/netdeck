import { execFile } from "child_process";
import { Resolver } from "dns/promises";
import { promisify } from "util";
import type {
  DiagnosticSuiteResult,
  DnsLookupResult,
  PingResult,
} from "./types";

const execFileAsync = promisify(execFile);

const IPV4_RE =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const HOSTNAME_RE = /^(?!-)[a-zA-Z0-9-]{1,63}(?:\.(?!-)[a-zA-Z0-9-]{1,63})*$/;

export function validateDiagnosticTarget(raw: string): string {
  const target = raw.trim();
  if (!target || target.length > 120) {
    throw new Error("Target must be between 1 and 120 characters.");
  }
  if (!IPV4_RE.test(target) && !HOSTNAME_RE.test(target)) {
    throw new Error("Target must be a valid IPv4 address or hostname.");
  }
  return target;
}

export async function runPing(target: string, count = 4): Promise<PingResult> {
  const cleanTarget = validateDiagnosticTarget(target);
  const safeCount = Math.min(Math.max(Math.trunc(count), 1), 10);
  const isWin = process.platform === "win32";

  const cmd = isWin ? "ping.exe" : "ping";
  const args = isWin
    ? ["-n", String(safeCount), "-w", "1500", cleanTarget]
    : ["-c", String(safeCount), "-W", "2", cleanTarget];

  let stdout = "";
  try {
    const res = await execFileAsync(cmd, args, {
      timeout: safeCount * 2200 + 2000,
      windowsHide: true,
    });
    stdout = res.stdout;
  } catch (err) {
    const execErr = err as { stdout?: string; message?: string };
    stdout = execErr.stdout ?? "";
    if (!stdout) {
      return {
        target: cleanTarget,
        sent: safeCount,
        received: 0,
        packetLossPct: 100,
        minMs: null,
        avgMs: null,
        maxMs: null,
        samplesMs: [],
        reachable: false,
        error: execErr.message || "Ping failed",
      };
    }
  }

  const samplesMs: number[] = [];
  const timeRegex = /time([<=])([\d.]+)\s*ms/gi;
  let m: RegExpExecArray | null;
  while ((m = timeRegex.exec(stdout)) !== null) {
    samplesMs.push(m[1] === "<" ? 0.5 : Math.round(Number(m[2])));
  }

  let sent = safeCount;
  let received = samplesMs.length;
  let packetLossPct = Math.round(((sent - received) / sent) * 100);
  let minMs: number | null = samplesMs.length > 0 ? Math.min(...samplesMs) : null;
  let maxMs: number | null = samplesMs.length > 0 ? Math.max(...samplesMs) : null;
  let avgMs: number | null =
    samplesMs.length > 0
      ? Math.round(samplesMs.reduce((a, b) => a + b, 0) / samplesMs.length)
      : null;

  if (isWin) {
    const statsMatch =
      /Sent\s*=\s*(\d+),\s*Received\s*=\s*(\d+),\s*Lost\s*=\s*(\d+)\s*\((\d+)%\s*loss\)/i.exec(
        stdout
      );
    if (statsMatch) {
      sent = Number(statsMatch[1]);
      received = Number(statsMatch[2]);
      packetLossPct = Number(statsMatch[4]);
    }
    const rttMatch =
      /Minimum\s*=\s*(\d+)ms,\s*Maximum\s*=\s*(\d+)ms,\s*Average\s*=\s*(\d+)ms/i.exec(stdout);
    if (rttMatch) {
      minMs = Number(rttMatch[1]);
      maxMs = Number(rttMatch[2]);
      avgMs = Number(rttMatch[3]);
    }
  } else {
    const posixStats =
      /(\d+)\s+packets transmitted,\s+(\d+)\s+(?:packets )?received/i.exec(stdout);
    if (posixStats) {
      sent = Number(posixStats[1]);
      received = Number(posixStats[2]);
      packetLossPct = sent > 0 ? Math.round(((sent - received) / sent) * 100) : 100;
    }
    const posixRtt =
      /(?:rtt|round-trip)\s+min\/avg\/max(?:\/mdev)?\s*=\s*([\d.]+)\/([\d.]+)\/([\d.]+)/i.exec(
        stdout
      );
    if (posixRtt) {
      minMs = Math.round(Number(posixRtt[1]));
      avgMs = Math.round(Number(posixRtt[2]));
      maxMs = Math.round(Number(posixRtt[3]));
    }
  }

  return {
    target: cleanTarget,
    sent,
    received,
    packetLossPct,
    minMs,
    avgMs,
    maxMs,
    samplesMs,
    reachable: received > 0,
  };
}

export async function runDnsLookup(
  domain: string,
  serverIp: string
): Promise<DnsLookupResult> {
  const cleanDomain = validateDiagnosticTarget(domain);
  const cleanServer = validateDiagnosticTarget(serverIp);

  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  resolver.setServers([cleanServer]);

  const start = performance.now();
  try {
    const addresses = await resolver.resolve4(cleanDomain);
    const latencyMs = Math.round(performance.now() - start);
    return {
      domain: cleanDomain,
      server: cleanServer,
      ok: addresses.length > 0,
      latencyMs,
      addresses,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      domain: cleanDomain,
      server: cleanServer,
      ok: false,
      latencyMs,
      addresses: [],
      error: err instanceof Error ? err.message : "DNS resolution failed",
    };
  }
}

export async function runDiagnosticSuite(
  gatewayIp: string,
  upstreamIp?: string | null
): Promise<DiagnosticSuiteResult> {
  const [gatewayPing, upstreamOntPing, internetPing, dnsViaRouter, dnsViaCloudflare] =
    await Promise.all([
      runPing(gatewayIp, 4),
      upstreamIp && upstreamIp !== "0.0.0.0" ? runPing(upstreamIp, 4) : Promise.resolve(null),
      runPing("1.1.1.1", 4),
      runDnsLookup("cloudflare.com", gatewayIp),
      runDnsLookup("cloudflare.com", "1.1.1.1"),
    ]);

  return {
    timestamp: new Date().toISOString(),
    gatewayPing,
    upstreamOntPing,
    internetPing,
    dnsViaRouter,
    dnsViaCloudflare,
  };
}
