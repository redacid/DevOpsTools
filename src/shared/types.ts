export type LogLevel = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR'

export interface LogEntry {
  time: number
  level: LogLevel
  tag: string
  message: string
  error?: string
}

/** Arch-keyed asset glob patterns: deb_based / rpm_based / package / binary. */
export type ArchPatterns = Record<string, string[]>

/** Mirrors ~/.devopstools/settings.json from the Kotlin app (kept file-compatible). */
export interface Settings {
  settings: {
    install_path: string
    temp_path: string
    tasks_url: string
    github_token: string
    log_level: LogLevel | 'DEV'
    application_patterns: {
      os: Record<string, { arch: Record<string, ArchPatterns> }>
    }
    package_managers: Record<string, Record<string, string>>
    package_installers: Record<string, Record<string, string>>
    /** Self-update: off, notify (ask before updating) or auto. Missing in older files = notify. */
    update_mode?: UpdateMode
    /** Closing the window keeps the app in the tray (default off) */
    tray_on_close?: boolean
    /** Desktop notification when package updates appear (default on) */
    notify_package_updates?: boolean
    /** Electron accelerator that shows the window with the page switcher; '' disables */
    global_hotkey?: string
  }
}

export type UpdateMode = 'off' | 'notify' | 'auto'

/** How this copy of the app was installed, which decides how it updates itself. */
export type InstallKind = 'deb' | 'rpm' | 'appimage' | 'dev' | 'unknown'

export interface UpdateInfo {
  current: string
  latest: string
  available: boolean
  kind: InstallKind
  /** Why this copy can't update itself, when it can't */
  unsupported?: string
  releaseUrl: string
  notes: string
  checkedAt: number
}

export interface AfterCmd {
  flag: boolean
  sudo: boolean
  cmd: string
}

/** Asset install kind, same keys as application_patterns. */
export type AssetType = 'deb_based' | 'rpm_based' | 'package' | 'binary'

/** One entry of ~/.devopstools/tasks.json (Kotlin-compatible). */
export interface Task {
  name: string
  description: string
  binary_name: string
  install_type: string
  version_cmd: string
  version_pattern?: string
  enabled: boolean
  install_version: string
  disable_version_check?: boolean
  github?: {
    url: string
    api_url: string
    parse_release_notes: boolean
    asset?: string
    asset_type?: string
    after_install_cmd?: AfterCmd
  }
  package?: {
    link: string
    /** sha256 hex, or an https URL of a checksum file (sha256sum format) */
    sha256?: string
    after_unpack_install_cmd?: AfterCmd
    after_install_cmd?: AfterCmd
  }
}

export type LoadStrategy = 'REPLACE_ALL' | 'ADD_TO_EXISTING' | 'ADD_MISSING' | 'UPDATE_AND_ADD'

export interface ReleaseAsset {
  name: string
  url: string
  sha256?: string
  type: AssetType
  score: number
}

/** What an install will do; shown to the user before anything runs. */
export interface InstallPlan {
  url: string
  fileName: string
  type: AssetType
  version: string
  /** Expected hex sha256 of the download, when the source publishes one. */
  sha256?: string
  /** Human-readable steps, privileged ones prefixed with "sudo". */
  steps: string[]
}

export interface InstallProgress {
  task: string
  stage?: string
  /** 0..1 while downloading */
  percent?: number
  line?: string
}

export interface InstallResult {
  ok: boolean
  message: string
  installedVersion?: string
}

export type OsFamily = 'linux' | 'windows' | 'macos' | 'unix' | 'unknown'

export interface SystemInfo {
  osName: string
  osVersion: string
  /** Node arch mapped to pattern arch keys: amd64 | 386 | arm64 | arm */
  arch: string
  osFamily: OsFamily
  distribution: string
  supportsDeb: boolean
  supportsRpm: boolean
  packageManagers: string[]
  userHome: string
  userName: string
  totalMemory: number
  freeMemory: number
  cpuCount: number
  cpuModel: string
  kernel: string
  /** seconds */
  uptime: number
  /** 1, 5 and 15 minute load averages */
  loadavg: number[]
}

export interface CertInfo {
  subject: [string, string][]
  issuer: [string, string][]
  subjectCN: string
  issuerCN: string
  /** DNS names and IPs from subjectAltName */
  san: string[]
  /** ms since epoch */
  validFrom: number
  validTo: number
  serial: string
  fingerprint256: string
  /** e.g. "RSA 2048 bit", "EC prime256v1" */
  key: string
  isCA: boolean
  selfSigned: boolean
  /** Leaf certificate only: whether it covers the requested host. */
  hostMatches?: boolean
  pem: string
}

export interface TlsResult {
  address: string
  protocol: string
  cipher: string
  alpn: string
  /** Chain accepted by Node's CA store for this host */
  authorized: boolean
  authorizationError: string
  /** Leaf first, as sent by the server */
  chain: CertInfo[]
}

export type DnsType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS' | 'SOA' | 'CAA' | 'SRV' | 'PTR'

export interface DnsAnswer {
  type: DnsType
  /** ok: records found; empty: name exists, no records of this type; nxdomain: no such name */
  status: 'ok' | 'empty' | 'nxdomain' | 'error'
  records: { value: string; ttl?: number }[]
  error?: string
  ms: number
}

export interface NetAddress {
  family: 'IPv4' | 'IPv6'
  address: string
  netmask: string
  cidr: string
}

export interface NetInterface {
  name: string
  /** up, down, unknown… from /sys/class/net/<if>/operstate */
  state: string
  mac: string
  mtu: number
  /** Link speed in Mbit/s when the driver reports it */
  speed?: number
  /** Software device (bridge, veth, tun, loopback) rather than hardware */
  virtual: boolean
  rxBytes: number
  txBytes: number
  addresses: NetAddress[]
}

export interface RouteEntry {
  family: 4 | 6
  /** CIDR, e.g. 0.0.0.0/0 */
  destination: string
  gateway: string
  iface: string
  metric: number
  /** U up, G gateway, H host, R reject */
  flags: string
}

export interface ListenSocket {
  proto: 'tcp' | 'tcp6' | 'udp' | 'udp6'
  address: string
  port: number
  user: string
  inode: number
  pid?: number
  process?: string
  cmdline?: string
}

export interface Neighbor {
  ip: string
  mac: string
  iface: string
}

export interface NetworkInfo {
  hostname: string
  interfaces: NetInterface[]
  routes: RouteEntry[]
  sockets: ListenSocket[]
  neighbors: Neighbor[]
  dns: { nameservers: string[]; search: string[]; upstream: string[] }
}

export interface RepoSuggestion {
  name: string
  description: string
  url: string
  apiUrl: string
  latest: string
  parseReleaseNotes: boolean
  /** Best file for this system in the latest release, if any */
  asset?: ReleaseAsset
}

/** A kept install, for rollback and uninstall (~/.devopstools/history). */
export interface InstallRecord {
  name: string
  version: string
  type: AssetType
  /** File name of the kept artifact */
  file: string
  /** ms since epoch */
  at: number
  /** Where a binary was installed */
  target?: string
  /** deb/rpm package name */
  packageName?: string
}

export interface HttpRequestSpec {
  method: string
  url: string
  /** "Name: value" lines */
  headers: string
  body: string
  followRedirects: boolean
  /** Skip TLS certificate checks (self-signed test servers) */
  insecure: boolean
  timeoutMs: number
}

export interface HttpHop {
  url: string
  status: number
  statusText: string
  httpVersion: string
  remoteAddress: string
  headers: [string, string][]
  /** ms from the start of this hop; 0 for phases that didn't happen (reused or plain HTTP) */
  timings: { dns: number; connect: number; tls: number; ttfb: number; total: number }
  tls?: {
    protocol: string
    cipher: string
    subject: string
    issuer: string
    validTo: number
    authorized: boolean
    error?: string
  }
}

export interface HttpResult {
  hops: HttpHop[]
  /** Response body of the last hop, decoded as UTF-8 (base64 when binary) */
  body: string
  bodyBase64: boolean
  size: number
  truncated: boolean
  contentType: string
}

export interface PingReply {
  seq: number
  /** ms; undefined = lost */
  rtt?: number
  ttl?: number
  from?: string
}

export interface TraceHop {
  hop: number
  /** Responding addresses (several when routes are balanced) */
  hosts: string[]
  /** ms per probe; undefined = no answer */
  rtts: (number | undefined)[]
}

/** Streamed to the renderer while a ping or trace runs. */
export type DiagEvent =
  | { id: number; kind: 'ping'; reply: PingReply }
  | { id: number; kind: 'trace'; hop: TraceHop }
  | { id: number; kind: 'line'; line: string }
  | { id: number; kind: 'done'; code: number; error?: string }
