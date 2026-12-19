import type {
  ConnectedDevice,
  InterfaceStats,
  RouterConnectionProfile,
  RouterStatus,
  WifiDnsConfig,
} from "./types";

export class RouterError extends Error {
  code: "AUTH_FAILED" | "UNREACHABLE" | "HTTP_ERROR" | "VALIDATION";
  constructor(
    code: "AUTH_FAILED" | "UNREACHABLE" | "HTTP_ERROR" | "VALIDATION",
    message: string
  ) {
    super(message);
    this.code = code;
  }
}

function buildAuthHeader(profile: RouterConnectionProfile): string {
  return (
    "Basic " +
    Buffer.from(`${profile.username}:${profile.password}`, "ascii").toString("base64")
  );
}

export async function routerFetch(
  profile: RouterConnectionProfile,
  path: string,
  init: RequestInit = {},
  timeoutMs = 5000
): Promise<Response> {
  const host = profile.hostUrl.replace(/\/+$/, "");
  const url = `${host}${path.startsWith("/") ? path : `/${path}`}`;

  let resp: Response;
  try {
    resp = await fetch(url, {
      ...init,
      headers: {
        Authorization: buildAuthHeader(profile),
        ...(init.headers || {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    throw new RouterError("UNREACHABLE", `Router unreachable: ${msg}`);
  }

  if (resp.status === 401) {
    throw new RouterError("AUTH_FAILED", "Router rejected admin credentials (401).");
  }
  if (!resp.ok) {
    throw new RouterError("HTTP_ERROR", `Router returned HTTP ${resp.status} for ${path}.`);
  }
  return resp;
}

async function routerGetText(
  profile: RouterConnectionProfile,
  path: string,
  timeoutMs = 5000
): Promise<string> {
  const resp = await routerFetch(profile, path, { method: "GET" }, timeoutMs);
  return resp.text();
}

export async function testRouterConnection(
  profile: RouterConnectionProfile
): Promise<{ detectedModel: string }> {
  const statusHtml = await routerGetText(profile, "/status.htm", 5000);
  const titleHtml = await routerGetText(profile, "/title.htm", 4000).catch(() => "");

  const vendor = /var\s+vendor\s*=\s*"([^"]+)"/i.exec(titleHtml)?.[1]?.trim() ?? "";
  const modelDisp =
    /var\s+modelDisp\s*=\s*"([^"]+)"/i.exec(titleHtml)?.[1]?.trim() ??
    /<td>([A-Z0-9-]{3,24})<\/td>/i.exec(statusHtml)?.[1]?.trim() ??
    "";

  const detectedModel = [vendor, modelDisp].filter(Boolean).join(" ").trim() || profile.label;
  return { detectedModel };
}

function bandLabelFromCode(code: number): string {
  switch (code) {
    case 1:
      return "2.4 GHz (B)";
    case 2:
      return "2.4 GHz (G)";
    case 3:
      return "2.4 GHz (B+G)";
    case 8:
      return "2.4 GHz (N)";
    case 10:
      return "2.4 GHz (G+N)";
    case 11:
      return "2.4 GHz (B+G+N)";
    default:
      return `2.4 GHz (Mode ${code})`;
  }
}

function parseUptimeFromStatus(html: string): { seconds: number; text: string } {
  const match =
    /(\d+)<script>putmsg\(mDay\);<\/script>\s*(\d+)<script>putmsg\(mHour\);<\/script>\s*(\d+)<script>putmsg\(mMin\);<\/script>\s*(\d+)<script>putmsg\(mSec\);<\/script>/i.exec(
      html
    );
  if (!match) {
    return { seconds: 0, text: "Unavailable" };
  }
  const d = Number(match[1]);
  const h = Number(match[2]);
  const m = Number(match[3]);
  const s = Number(match[4]);
  const seconds = d * 86400 + h * 3600 + m * 60 + s;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0 || d > 0) parts.push(`${h}h`);
  parts.push(`${m}m`);
  parts.push(`${s}s`);
  return { seconds, text: parts.join(" ") };
}

export async function getRouterStatus(
  profile: RouterConnectionProfile
): Promise<RouterStatus> {
  const [statusHtml, wlBasicHtml, tcpipWanHtml, titleHtml] = await Promise.all([
    routerGetText(profile, "/status.htm"),
    routerGetText(profile, "/wlbasic.htm"),
    routerGetText(profile, "/tcpipwan.htm"),
    routerGetText(profile, "/title.htm").catch(() => ""),
  ]);

  const uptime = parseUptimeFromStatus(statusHtml);
  const firmware = /<td>(\d+\.\d+\.\d+\s*\([^)]+\))<\/td>/i.exec(statusHtml)?.[1] ?? "Unknown";
  const buildTime = /id="btime">([^<]+)</i.exec(statusHtml)?.[1] ?? "Unknown";

  const vendor = /var\s+vendor\s*=\s*"([^"]+)"/i.exec(titleHtml)?.[1]?.trim() ?? "";
  const modelDisp = /var\s+modelDisp\s*=\s*"([^"]+)"/i.exec(titleHtml)?.[1]?.trim() ?? "";
  const model = [vendor, modelDisp].filter(Boolean).join(" ").trim() || profile.label;

  const ssid = /ssid_drv\[0\]\s*=\s*'([^']*)'/i.exec(statusHtml)?.[1] ?? "";
  const bssid = /bssid_drv\[0\]\s*=\s*'([^']*)'/i.exec(statusHtml)?.[1] ?? "";
  const channel = Number(/channel_drv\[0\]\s*=\s*'(\d+)'/i.exec(statusHtml)?.[1] ?? "0");
  const bandCode = Number(/band\[0\]\s*=\s*(\d+)/i.exec(statusHtml)?.[1] ?? "10");
  const encryption = /wep\[0\]\s*=\s*'([^']*)'/i.exec(statusHtml)?.[1] ?? "WPA2";
  const clientCount = Number(/clientnum\[0\]\s*=\s*'(\d+)'/i.exec(statusHtml)?.[1] ?? "0");
  const wlanDisabled = /wlanDisabled\[0\]\s*=\s*(\d+)/i.exec(statusHtml)?.[1] === "1";
  const use40m = /use_40m\s*=\s*(\d+)/i.exec(wlBasicHtml)?.[1] === "1";

  const dns1 = /dns1\s*=\s*'([^']*)'/i.exec(statusHtml)?.[1] ?? "";
  const dns2 = /dns2\s*=\s*'([^']*)'/i.exec(statusHtml)?.[1] ?? "";
  const dns3 = /dns3\s*=\s*'([^']*)'/i.exec(statusHtml)?.[1] ?? "";
  const dnsServers = [dns1, dns2, dns3].filter((d) => d && d !== "0.0.0.0");

  const initialDnsModeMatch = /initialDnsMode\s*=\s*(\d+)/i.exec(tcpipWanHtml);
  const dnsMode: "dnsAuto" | "dnsManual" | "unknown" = initialDnsModeMatch
    ? initialDnsModeMatch[1] === "0"
      ? "dnsAuto"
      : "dnsManual"
    : "unknown";

  const wanSection = statusHtml.split("LAN ")[0] ?? statusHtml;
  const wanIpMatch =
    /<th>'\+mIp\+'<\/th>\s*<td>(\d+\.\d+\.\d+\.\d+)<\/td>\s*<tr>\s*<th>'\+mMask\+'<\/th>\s*<td>(\d+\.\d+\.\d+\.\d+)<\/td>\s*<tr>\s*<th>'\+mGw\+'<\/th>\s*<td>(\d+\.\d+\.\d+\.\d+)<\/td>\s*<tr>\s*<th>'\+mMac\+'<\/th>\s*<td>([0-9A-F:]+)<\/td>/i.exec(
      wanSection
    );
  const wanConnected = /mStDhcpConnected|mStFixedIpConn|mStPppConnected/i.test(wanSection);

  const gatewayHost = new URL(profile.hostUrl).hostname;
  const lanSection = statusHtml.split("LAN ")[1] ?? "";
  const lanIp = /<td>(\d+\.\d+\.\d+\.\d+)<\/td>/i.exec(lanSection)?.[1] ?? gatewayHost;
  const lanMask = /<td>(255\.\d+\.\d+\.\d+)<\/td>/i.exec(lanSection)?.[1] ?? "255.255.255.0";
  const lanMac = /<td>([0-9A-F]{2}(?::[0-9A-F]{2}){5})<\/td>/i.exec(lanSection)?.[1] ?? "";
  const dhcpChoice = Number(/choice\s*=\s*(\d+)/i.exec(lanSection)?.[1] ?? "2");

  const has5GHz = /Band2G5GSupport[^>]*value="2"|wlan_support_8812e\s*=\s*1/i.test(wlBasicHtml);

  return {
    routerOnline: true,
    checkedAt: new Date().toISOString(),
    model,
    firmware,
    buildTime,
    uptimeSeconds: uptime.seconds,
    uptimeText: uptime.text,
    lan: {
      ip: lanIp,
      mask: lanMask,
      gateway: lanIp,
      mac: lanMac,
      dhcpEnabled: dhcpChoice === 2 || dhcpChoice === 15 || dhcpChoice === 19,
    },
    wan: {
      status: wanConnected ? "Connected (DHCP)" : "Disconnected",
      ip: wanIpMatch?.[1] ?? "0.0.0.0",
      mask: wanIpMatch?.[2] ?? "0.0.0.0",
      gateway: wanIpMatch?.[3] ?? "0.0.0.0",
      mac: wanIpMatch?.[4] ?? "",
      dnsMode,
      dnsServers,
    },
    wireless: {
      enabled: !wlanDisabled,
      ssid,
      bssid,
      bandLabel: bandLabelFromCode(bandCode),
      bandCode,
      channel,
      channelWidthMHz: use40m ? 40 : 20,
      encryption,
      clientCount,
      has5GHz,
    },
  };
}

export async function getConnectedDevices(
  profile: RouterConnectionProfile
): Promise<ConnectedDevice[]> {
  const [wlHtml, dhcpHtml] = await Promise.all([
    routerGetText(profile, "/wlstatbl.htm"),
    routerGetText(profile, "/dhcptbl.htm"),
  ]);

  const wifiByMac = new Map<
    string,
    {
      mode: string;
      txPackets: number;
      rxPackets: number;
      txRateMbps: number;
      powerSave: boolean;
      idleExpirySec: number;
    }
  >();

  const wlRowRegex =
    /<tr[^>]*><td>([0-9A-F:]{17})<\/td><td>([^<]*)<\/td><td>(\d+)<\/td><td>(\d+)<\/td><td>([\d.]+)<\/td><td><script>putmsg\((mYes|mNo)\)<\/script><\/td><td>(\d+)<\/td><\/tr>/gi;
  let m: RegExpExecArray | null;
  while ((m = wlRowRegex.exec(wlHtml)) !== null) {
    const mac = m[1].toUpperCase();
    wifiByMac.set(mac, {
      mode: m[2].trim(),
      txPackets: Number(m[3]),
      rxPackets: Number(m[4]),
      txRateMbps: Number(m[5]),
      powerSave: m[6] === "mYes",
      idleExpirySec: Number(m[7]),
    });
  }

  const dhcpByMac = new Map<string, { ip: string; leaseRemainingSec: number }>();
  const dhcpRowRegex =
    /<tr[^>]*><td>(\d+\.\d+\.\d+\.\d+)<\/td><td>([0-9A-F:]{17})<\/td><td>(\d+)<\/td><\/tr>/gi;
  while ((m = dhcpRowRegex.exec(dhcpHtml)) !== null) {
    dhcpByMac.set(m[2].toUpperCase(), {
      ip: m[1],
      leaseRemainingSec: Number(m[3]),
    });
  }

  const allMacs = new Set<string>([...wifiByMac.keys(), ...dhcpByMac.keys()]);
  const devices: ConnectedDevice[] = [];

  for (const mac of allMacs) {
    const wifi = wifiByMac.get(mac);
    const dhcp = dhcpByMac.get(mac);
    devices.push({
      mac,
      ip: dhcp?.ip ?? null,
      connectionType: wifi ? "wifi" : "wired",
      mode: wifi?.mode ?? "Ethernet",
      txPackets: wifi?.txPackets ?? null,
      rxPackets: wifi?.rxPackets ?? null,
      txRateMbps: wifi?.txRateMbps ?? null,
      powerSave: wifi?.powerSave ?? null,
      idleExpirySec: wifi?.idleExpirySec ?? null,
      dhcpLeaseRemainingSec: dhcp?.leaseRemainingSec ?? null,
      signalStrengthNote: wifi
        ? "RSSI not exposed by router firmware (see TX Rate)"
        : "Wired LAN",
    });
  }

  devices.sort((a, b) => {
    if (a.connectionType !== b.connectionType) {
      return a.connectionType === "wifi" ? -1 : 1;
    }
    return (a.ip ?? "999").localeCompare(b.ip ?? "999", undefined, { numeric: true });
  });

  return devices;
}

export async function getInterfaceStats(
  profile: RouterConnectionProfile
): Promise<InterfaceStats> {
  const html = await routerGetText(profile, "/stats.htm");
  const num = (name: string) => {
    const re = new RegExp(`(?:var\\s+)?${name}(?:\\[0\\])?\\s*=\\s*(\\d+)`, "i");
    return Number(re.exec(html)?.[1] ?? "0");
  };

  return {
    wirelessTxPackets: num("tx_pkt_num"),
    wirelessRxPackets: num("rx_pkt_num"),
    lanPorts: [
      { name: "LAN 1", txPackets: num("lan1Tx"), rxPackets: num("lan1Rx") },
      { name: "LAN 2", txPackets: num("lan2Tx"), rxPackets: num("lan2Rx") },
      { name: "LAN 3", txPackets: num("lan3Tx"), rxPackets: num("lan3Rx") },
      { name: "LAN 4", txPackets: num("lan4Tx"), rxPackets: num("lan4Rx") },
    ],
    wanTxPackets: num("wanTx"),
    wanRxPackets: num("wanRx"),
  };
}

function resolveCountryIdFromHtml(wlBasicHtml: string, countryCode: string): number {
  const escaped = countryCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\[(\\d+),\\s*'${escaped}'`, "i");
  const match = re.exec(wlBasicHtml);
  return match ? Number(match[1]) : 0;
}

export async function getWifiAndDnsConfig(
  profile: RouterConnectionProfile
): Promise<WifiDnsConfig> {
  const [wb, wa, wan, st] = await Promise.all([
    routerGetText(profile, "/wlbasic.htm"),
    routerGetText(profile, "/wladvanced.htm"),
    routerGetText(profile, "/tcpipwan.htm"),
    routerGetText(profile, "/status.htm"),
  ]);

  const ssid =
    /ssid_2g\s*=\s*"([^"]*)"/i.exec(wb)?.[1] ??
    /ssid_drv\[0\]\s*=\s*'([^']*)'/i.exec(st)?.[1] ??
    "";
  const channel = Number(/defaultChan\[wlan_idx\]\s*=\s*(\d+)/i.exec(wb)?.[1] ?? "6");
  const use40m = /use_40m\s*=\s*(\d+)/i.exec(wb)?.[1] === "1";
  const bandCode = Number(/usedBand\[wlan_idx\]\s*=\s*(\d+)/i.exec(wb)?.[1] ?? "10");
  const wmm = /wmm_value\s*=\s*(\d+)/i.exec(wb)?.[1] !== "0";
  const hiddenSsid = /hiddenSSID_value\s*=\s*(\d+)/i.exec(wb)?.[1] === "1";
  const countryCode = /countrystr\s*=\s*"([^"]*)"/i.exec(wb)?.[1] ?? "DB ";
  const regDomain = Number(/regDomain\[wlan_idx\]\s*=\s*(\d+)/i.exec(wb)?.[1] ?? "16");
  const countryId = resolveCountryIdFromHtml(wb, countryCode);

  const prot11gZero =
    /if\s*\(\s*0\s*==\s*0\s*\)\s*[\r\n\s]*document\.advanceSetup\.elements\["11g_protection"\]\[0\]\.checked/i.test(
      wa
    );
  const rfPowerMatch =
    /document\.advanceSetup\.elements\["RFPower"\]\[(\d+)\]\.checked\s*=\s*true/i.exec(wa);
  const rfIdx = Number(rfPowerMatch?.[1] ?? "0");
  const rfMap: Array<100 | 70 | 50 | 35 | 15> = [100, 70, 50, 35, 15];

  const hostName = /name="hostName"[^>]*value="([^"]*)"/i.exec(wan)?.[1] ?? "router";
  const dhcpMtuSize = Number(/name="dhcpMtuSize"[^>]*value="(\d+)"/i.exec(wan)?.[1] ?? "1500");
  const initialDnsMode = Number(/initialDnsMode\s*=\s*(\d+)/i.exec(wan)?.[1] ?? "0");

  const dns1 = /dns1\s*=\s*'([^']*)'/i.exec(st)?.[1] ?? "";
  const dns2 = /dns2\s*=\s*'([^']*)'/i.exec(st)?.[1] ?? "";
  const dns3 = /dns3\s*=\s*'([^']*)'/i.exec(st)?.[1] ?? "";

  return {
    ssid,
    bandCode,
    channel,
    channelWidthMHz: use40m ? 40 : 20,
    txPowerPercent: rfMap[rfIdx] ?? 100,
    txPowerIndex: rfIdx,
    protection11g: prot11gZero,
    shortGI: /if\s*\(\s*1\s*==\s*1\s*\)\s*[\r\n\s]*document\.advanceSetup\.elements\["shortGI0"\]/.test(
      wa
    ),
    aggregation:
      /if\s*\(\s*1\s*!=\s*0\s*\)\s*[\r\n\s]*document\.advanceSetup\.elements\["aggregation"\]/.test(
        wa
      ),
    coexist: /if\s*\(\s*1\s*==\s*1\s*\)\s*[\r\n\s]*document\.advanceSetup\.elements\["coexist_"\]/.test(
      wa
    ),
    wmm,
    hiddenSsid,
    countryCode,
    countryId,
    regDomain,
    wanType: "autoIp",
    hostName,
    dhcpMtuSize,
    dnsMode: initialDnsMode === 0 ? "dnsAuto" : "dnsManual",
    dns1,
    dns2,
    dns3,
  };
}

function computeRatesForBandOption(bandOptionValue: number): {
  basicrates: string;
  operrates: string;
} {
  const band = bandOptionValue + 1;
  let basicRate = 0;
  let operRate = 0;
  if (band & 1) {
    basicRate |= 0xf;
    operRate |= 0xf;
  }
  if ((band & 2) || (band & 4)) {
    operRate |= 0xff0;
    if (!(band & 1)) {
      basicRate = 0x1f0;
    }
  }
  if (band & 8) {
    if (!(band & 3)) operRate |= 0xfff;
    if (band & 1) basicRate = 0xf;
    else if (band & 2) basicRate = 0x1f0;
    else basicRate = 0xf;
  }
  operRate |= basicRate;
  return { basicrates: String(basicRate), operrates: String(operRate) };
}

export async function updateWifiSettings(
  profile: RouterConnectionProfile,
  input: {
    channel: number;
    channelWidthMHz: 20 | 40;
    bandOption: 9 | 10 | 7;
    txPowerIndex: number;
    protection11g: boolean;
    rebootNow?: boolean;
  }
): Promise<{ rebootTriggered: boolean }> {
  if (input.channel < 0 || input.channel > 13) {
    throw new RouterError("VALIDATION", "Channel must be between 0 (Auto) and 13.");
  }
  if (input.txPowerIndex < 0 || input.txPowerIndex > 4) {
    throw new RouterError("VALIDATION", "TX Power index must be between 0 and 4.");
  }

  const current = await getWifiAndDnsConfig(profile);
  const { basicrates, operrates } = computeRatesForBandOption(input.bandOption);

  // Preserve the connected router's live SSID without altering it
  const basicBody = new URLSearchParams({
    wps_clear_configure_by_reg0: "0",
    Band2G5GSupport: "1",
    dsf_enable: "0",
    wlBandMode: "0",
    regdomain0: String(current.regDomain),
    countrystr0: current.countryCode,
    country0: String(current.countryId),
    wlan_support_8812e: "0",
    wlan_support_8192f: "0",
    wlan_support_ac2g: "0",
    band0: String(input.bandOption),
    mode0: "0",
    type0: "0",
    ssid0: current.ssid,
    channelbound0: input.channelWidthMHz === 40 ? "1" : "0",
    controlsideband0: "0",
    chan0: String(input.channel),
    hiddenSSID0: current.hiddenSsid ? "1" : "0",
    wlanwmm0: current.wmm ? "1" : "0",
    txRate0: "0",
    tx_restrict0: "0",
    rx_restrict0: "0",
    "wlan-url": "/wlbasic.htm",
    basicrates0: basicrates,
    operrates0: operrates,
    Action: "",
    save: "Save/Apply",
  });

  await routerFetch(
    profile,
    "/boafrm/formWlanSetup",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: basicBody.toString(),
    },
    10000
  );

  const advBody = new URLSearchParams({
    fragThreshold: "2346",
    rtsThreshold: "2347",
    beaconInterval: "100",
    preamble: "long",
    iapp: "yes",
    hs2: "no",
    "11g_protection": input.protection11g ? "yes" : "no",
    aggregation: current.aggregation ? "enable" : "disable",
    shortGI0: current.shortGI ? "on" : "off",
    block_relay: "disable",
    tx_stbc: "disable",
    tx_ldpc: "disable",
    coexist_: current.coexist ? "enable" : "disable",
    beamforming_: "disable",
    mc2u_: "enable",
    RFPower: String(input.txPowerIndex),
    "submit-url": "/wladvanced.htm",
    save: "Save/Apply",
  });

  await routerFetch(
    profile,
    "/boafrm/formAdvanceSetup",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: advBody.toString(),
    },
    10000
  );

  if (input.rebootNow) {
    await rebootRouter(profile);
    return { rebootTriggered: true };
  }
  return { rebootTriggered: false };
}

const IPV4_RE =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

export async function updateWanDnsSettings(
  profile: RouterConnectionProfile,
  input: {
    dnsMode: "dnsAuto" | "dnsManual";
    dns1?: string;
    dns2?: string;
    dns3?: string;
    rebootNow?: boolean;
  }
): Promise<{ rebootTriggered: boolean }> {
  if (input.dnsMode === "dnsManual") {
    if (!input.dns1 || !IPV4_RE.test(input.dns1)) {
      throw new RouterError("VALIDATION", "Primary DNS must be a valid IPv4 address.");
    }
    if (input.dns2 && !IPV4_RE.test(input.dns2)) {
      throw new RouterError("VALIDATION", "Secondary DNS must be a valid IPv4 address.");
    }
    if (input.dns3 && !IPV4_RE.test(input.dns3)) {
      throw new RouterError("VALIDATION", "Tertiary DNS must be a valid IPv4 address.");
    }
  }

  const current = await getWifiAndDnsConfig(profile);
  const body = new URLSearchParams({
    wanType: "autoIp",
    hostName: current.hostName,
    dhcpMtuSize: String(current.dhcpMtuSize || 1500),
    dnsMode: input.dnsMode,
    dns1: input.dnsMode === "dnsManual" ? input.dns1 || "" : "",
    dns2: input.dnsMode === "dnsManual" ? input.dns2 || "" : "",
    dns3: input.dnsMode === "dnsManual" ? input.dns3 || "" : "",
    wan_macAddr: "000000000000",
    WANPassThru1: "ON",
    WANPassThru2: "ON",
    WANPassThru3: "ON",
    "submit-url": "/tcpipwan.htm",
    save: "Save/Apply",
  });

  await routerFetch(
    profile,
    "/boafrm/formWanTcpipSetup",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    },
    10000
  );

  if (input.rebootNow) {
    await rebootRouter(profile);
    return { rebootTriggered: true };
  }
  return { rebootTriggered: false };
}

export async function rebootRouter(profile: RouterConnectionProfile): Promise<void> {
  const body = new URLSearchParams({
    "submit-url": "/others.htm",
    reboot: "Reboot",
  });
  await routerFetch(
    profile,
    "/boafrm/formRebootCheck",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    },
    6000
  );
}

export async function factoryResetRouter(profile: RouterConnectionProfile): Promise<void> {
  const body = new URLSearchParams({
    reset: "Reset",
  });
  await routerFetch(
    profile,
    "/boafrm/formSaveConfig",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    },
    6000
  );
}

export async function downloadConfigBackup(
  profile: RouterConnectionProfile
): Promise<ArrayBuffer> {
  const resp = await routerFetch(profile, "/config.dat", { method: "GET" }, 10000);
  return resp.arrayBuffer();
}
