export type RouterAdapterId = "realtek-boa";

export interface RouterConnectionProfile {
  label: string;
  hostUrl: string;
  username: string;
  password: string;
  adapter: RouterAdapterId;
}

export interface RouterConnectionMeta {
  connected: boolean;
  label?: string;
  adapter?: RouterAdapterId;
  connectedAt?: string;
  maskedHost?: string;
  gatewayHost?: string;
}

export interface RouterStatus {
  routerOnline: boolean;
  checkedAt: string;
  model: string;
  firmware: string;
  buildTime: string;
  uptimeSeconds: number;
  uptimeText: string;
  lan: {
    ip: string;
    mask: string;
    gateway: string;
    mac: string;
    dhcpEnabled: boolean;
  };
  wan: {
    status: string;
    ip: string;
    mask: string;
    gateway: string;
    mac: string;
    dnsMode: "dnsAuto" | "dnsManual" | "unknown";
    dnsServers: string[];
  };
  wireless: {
    enabled: boolean;
    ssid: string;
    bssid: string;
    bandLabel: string;
    bandCode: number;
    channel: number;
    channelWidthMHz: 20 | 40;
    encryption: string;
    clientCount: number;
    has5GHz: boolean;
  };
  error?: string;
}

export interface ConnectedDevice {
  mac: string;
  ip: string | null;
  connectionType: "wifi" | "wired";
  mode: string | null;
  txPackets: number | null;
  rxPackets: number | null;
  txRateMbps: number | null;
  powerSave: boolean | null;
  idleExpirySec: number | null;
  dhcpLeaseRemainingSec: number | null;
  signalStrengthNote: string;
}

export interface InterfaceStats {
  wirelessTxPackets: number;
  wirelessRxPackets: number;
  lanPorts: Array<{
    name: string;
    txPackets: number;
    rxPackets: number;
  }>;
  wanTxPackets: number;
  wanRxPackets: number;
}

export interface WifiDnsConfig {
  ssid: string;
  bandCode: number;
  channel: number;
  channelWidthMHz: 20 | 40;
  txPowerPercent: 100 | 70 | 50 | 35 | 15;
  txPowerIndex: number;
  protection11g: boolean;
  shortGI: boolean;
  aggregation: boolean;
  coexist: boolean;
  wmm: boolean;
  hiddenSsid: boolean;
  countryCode: string;
  countryId: number;
  regDomain: number;
  wanType: string;
  hostName: string;
  dhcpMtuSize: number;
  dnsMode: "dnsAuto" | "dnsManual";
  dns1: string;
  dns2: string;
  dns3: string;
}

export interface PingResult {
  target: string;
  sent: number;
  received: number;
  packetLossPct: number;
  minMs: number | null;
  avgMs: number | null;
  maxMs: number | null;
  samplesMs: number[];
  reachable: boolean;
  error?: string;
}

export interface DnsLookupResult {
  domain: string;
  server: string;
  ok: boolean;
  latencyMs: number;
  addresses: string[];
  error?: string;
}

export interface LatencySample {
  timestamp: string;
  routerOnline: boolean;
  internetOnline: boolean;
  gatewayAvgMs: number | null;
  gatewayLossPct: number;
  internetAvgMs: number | null;
  internetLossPct: number;
  dnsRouterOk: boolean;
  dnsRouterMs: number | null;
  dnsDirectOk: boolean;
  dnsDirectMs: number | null;
}

export interface DiagnosticSuiteResult {
  timestamp: string;
  gatewayPing: PingResult;
  upstreamOntPing: PingResult | null;
  internetPing: PingResult;
  dnsViaRouter: DnsLookupResult;
  dnsViaCloudflare: DnsLookupResult;
}
