/** @typedef {'healthy'|'warning'|'offline'|'unknown'} HostStatus */

/**
 * @typedef {Object} Host
 * @property {string} id
 * @property {string} hostname
 * @property {string} ip
 * @property {HostStatus} status
 * @property {number|null} latency
 * @property {string} protocol
 * @property {number|null} port
 * @property {string} lastSeen
 * @property {number} uptime
 * @property {string} subnet
 * @property {number} importance
 * @property {boolean} [simulated]
 * @property {number} [statusCode]
 * @property {string} [target]
 * @property {string} [path]
 */

export const STATUS = {
  HEALTHY: 'healthy',
  WARNING: 'warning',
  OFFLINE: 'offline',
  UNKNOWN: 'unknown',
};

export const STATUS_COLORS = {
  healthy: '#22c55e',
  warning: '#eab308',
  offline: '#ef4444',
  unknown: '#6b7280',
};

/** Well-known port → service name */
export const PORT_SERVICES = {
  20: 'FTP-DATA',
  21: 'FTP',
  22: 'SSH',
  23: 'Telnet',
  25: 'SMTP',
  53: 'DNS',
  80: 'HTTP',
  110: 'POP3',
  143: 'IMAP',
  443: 'HTTPS',
  445: 'SMB',
  465: 'SMTPS',
  587: 'SMTP',
  993: 'IMAPS',
  995: 'POP3S',
  1433: 'MSSQL',
  1521: 'Oracle',
  3000: 'Dev',
  3306: 'MySQL',
  3389: 'RDP',
  4200: 'Angular',
  5173: 'Vite',
  5432: 'PostgreSQL',
  5900: 'VNC',
  6379: 'Redis',
  8000: 'HTTP-Alt',
  8080: 'HTTP-Proxy',
  8443: 'HTTPS-Alt',
  8888: 'HTTP-Alt',
  9200: 'Elasticsearch',
  27017: 'MongoDB',
};

/**
 * @param {number} port
 */
export function getServiceName(port) {
  return PORT_SERVICES[port] || 'TCP';
}

/**
 * @param {string} text
 * @returns {number[]}
 */
export function parsePorts(text) {
  const ports = new Set();
  for (const part of text.split(/[\s,;]+/)) {
    const range = part.trim().match(/^(\d{1,5})\s*-\s*(\d{1,5})$/);
    if (range) {
      const start = Number(range[1]);
      const end = Math.min(Number(range[2]), start + 100);
      for (let p = start; p <= end; p++) {
        if (p >= 1 && p <= 65535) ports.add(p);
      }
      continue;
    }
    const n = Number(part);
    if (n >= 1 && n <= 65535) ports.add(n);
  }
  return [...ports].sort((a, b) => a - b);
}

const IP_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const CIDR_REGEX = /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\/(\d{1,2})$/;
const RANGE_REGEX = /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\s*-\s*(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/;
const URL_REGEX = /^https?:\/\//i;
const DOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

/**
 * @param {string} ip
 */
export function ipToInt(ip) {
  const m = IP_REGEX.exec(ip.trim());
  if (!m) return null;
  const parts = m.slice(1, 5).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

/**
 * @param {number} n
 */
export function intToIp(n) {
  return [
    (n >>> 24) & 255,
    (n >>> 16) & 255,
    (n >>> 8) & 255,
    n & 255,
  ].join('.');
}

/**
 * @param {string} ip
 * @param {number} prefix
 */
export function getSubnet(ip, prefix = 24) {
  const n = ipToInt(ip);
  if (n === null) return 'other';
  const mask = prefix === 32 ? 0xffffffff : (~((1 << (32 - prefix)) - 1)) >>> 0;
  return `${intToIp(n & mask)}/${prefix}`;
}

/**
 * @param {string} cidr
 * @param {number} [maxHosts=256]
 */
export function expandCidr(cidr, maxHosts = 256) {
  const m = CIDR_REGEX.exec(cidr.trim());
  if (!m) return [];

  const base = ipToInt(m[1]);
  const prefix = Number(m[2]);
  if (base === null || prefix < 0 || prefix > 32) return [];

  const hostBits = 32 - prefix;
  const total = Math.min(1 << hostBits, maxHosts);
  const ips = [];

  for (let i = 0; i < total; i++) {
    ips.push(intToIp((base + i) >>> 0));
  }
  return ips;
}

/**
 * @param {string} range
 */
export function expandRange(range) {
  const m = RANGE_REGEX.exec(range.trim());
  if (!m) return [];

  const start = ipToInt(m[1]);
  const end = ipToInt(m[2]);
  if (start === null || end === null || end < start) return [];

  const ips = [];
  const limit = Math.min(end - start + 1, 512);
  for (let i = 0; i < limit; i++) {
    ips.push(intToIp((start + i) >>> 0));
  }
  return ips;
}

/**
 * @param {string} line
 */
export function parseTarget(line) {
  const t = line.trim();
  if (!t) return null;

  if (CIDR_REGEX.test(t)) {
    return { type: 'cidr', value: t, ips: expandCidr(t) };
  }
  if (RANGE_REGEX.test(t)) {
    return { type: 'range', value: t, ips: expandRange(t) };
  }
  if (IP_REGEX.test(t)) {
    return { type: 'ip', value: t, ips: [t] };
  }
  if (URL_REGEX.test(t)) {
    return { type: 'url', value: t, ips: [] };
  }
  if (DOMAIN_REGEX.test(t) || t.includes('.')) {
    return { type: 'domain', value: t.replace(/^https?:\/\//, '').split('/')[0], ips: [] };
  }
  return { type: 'hostname', value: t, ips: [] };
}

/**
 * @param {import('./utils.js').Host} host
 */
export function hostToScanTarget(host) {
  const ip = host.ip;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    return { type: 'ip', value: ip, ip };
  }
  if (host.target && host.target.startsWith('http')) {
    return { type: 'url', value: host.target };
  }
  return { type: 'domain', value: ip, ip };
}

/**
 * @param {string} text
 */
export function parseTargets(text) {
  const lines = text.split(/[\n,;]+/).map((l) => l.trim()).filter(Boolean);
  const targets = [];
  const seen = new Set();

  for (const line of lines) {
    const parsed = parseTarget(line);
    if (!parsed) continue;

    if (parsed.ips.length) {
      for (const ip of parsed.ips) {
        if (!seen.has(ip)) {
          seen.add(ip);
          targets.push({ type: 'ip', value: ip, ip });
        }
      }
    } else {
      const key = parsed.value;
      if (!seen.has(key)) {
        seen.add(key);
        targets.push(parsed);
      }
    }
  }
  return targets;
}

/**
 * @param {HostStatus} status
 */
export function statusLabel(status) {
  return {
    healthy: 'Healthy',
    warning: 'Warning',
    offline: 'Offline',
    unknown: 'Unknown',
  }[status] || 'Unknown';
}

/**
 * @param {number|null|undefined} ms
 */
export function formatLatency(ms) {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1) return '<1 ms';
  return `${Math.round(ms)} ms`;
}

/**
 * @param {string} iso
 */
export function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * @param {Host[]} hosts
 */
export function computeMetrics(hosts) {
  const total = hosts.length;
  const alive = hosts.filter((h) => h.status === STATUS.HEALTHY).length;
  const warning = hosts.filter((h) => h.status === STATUS.WARNING).length;
  const offline = hosts.filter((h) => h.status === STATUS.OFFLINE).length;
  const latencies = hosts
    .map((h) => h.latency)
    .filter((l) => l !== null && l !== undefined);
  const avgLatency =
    latencies.length > 0
      ? latencies.reduce((a, b) => a + b, 0) / latencies.length
      : 0;
  const healthScore =
    total > 0 ? Math.round(((alive + warning * 0.5) / total) * 100) : 0;

  return { total, alive, warning, offline, avgLatency, healthScore };
}

/**
 * @param {string} ip
 */
export function isPrivateIp(ip) {
  const n = ipToInt(ip);
  if (n === null) return false;
  return (
    (n >= ipToInt('10.0.0.0') && n <= ipToInt('10.255.255.255')) ||
    (n >= ipToInt('172.16.0.0') && n <= ipToInt('172.31.255.255')) ||
    (n >= ipToInt('192.168.0.0') && n <= ipToInt('192.168.255.255')) ||
    (n >= ipToInt('127.0.0.0') && n <= ipToInt('127.255.255.255'))
  );
}

/**
 * Deterministic pseudo-random from string seed.
 * @param {string} seed
 */
export function seededRandom(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/**
 * @param {Host[]} hosts
 * @param {string} query
 */
export function filterHosts(hosts, query, statusFilter) {
  const q = query.toLowerCase().trim();
  return hosts.filter((h) => {
    if (statusFilter && statusFilter !== 'all' && h.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      h.hostname.toLowerCase().includes(q) ||
      h.ip.toLowerCase().includes(q) ||
      h.protocol.toLowerCase().includes(q) ||
      String(h.port).includes(q) ||
      (h.path && h.path.toLowerCase().includes(q))
    );
  });
}

/**
 * @param {Host[]} hosts
 * @param {string} field
 * @param {'asc'|'desc'} dir
 */
export function sortHosts(hosts, field, dir) {
  const sorted = [...hosts];
  const mult = dir === 'asc' ? 1 : -1;

  sorted.sort((a, b) => {
    const av = a[field];
    const bv = b[field];
    if (av === bv) return 0;
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * mult;
    }
    return String(av).localeCompare(String(bv)) * mult;
  });
  return sorted;
}

/**
 * @param {Host[]} hosts
 */
export function hostsToCsv(hosts) {
  const headers = [
    'Hostname',
    'IP Address',
    'Status',
    'Latency (ms)',
    'Protocol',
    'Port',
    'Path',
    'Last Seen',
    'Uptime %',
  ];
  const rows = hosts.map((h) => [
    h.hostname,
    h.ip,
    statusLabel(h.status),
    h.latency ?? '',
    h.protocol,
    h.port ?? '',
    h.path ?? '',
    h.lastSeen,
    h.uptime,
  ]);
  return [headers, ...rows]
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
    )
    .join('\n');
}

/**
 * @param {string} content
 * @param {string} filename
 * @param {string} mime
 */
export function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
