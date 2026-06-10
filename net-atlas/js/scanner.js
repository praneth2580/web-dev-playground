import {
  STATUS,
  getSubnet,
  isPrivateIp,
  seededRandom,
  getServiceName,
} from './utils.js';
import {
  checkPath,
  isPathEnumTarget,
  getPathEnumPorts,
} from './enumerate.js';

/**
 * @typedef {Object} ScanOptions
 * @property {boolean} http
 * @property {boolean} https
 * @property {boolean} dns
 * @property {boolean} portScan
 * @property {number[]} ports
 * @property {boolean} pathEnum
 * @property {string[]} paths
 * @property {number} latencyThreshold
 */

const HTTP_PORTS = new Set([80, 8000, 8080, 8888, 3000, 4200, 5173]);
const HTTPS_PORTS = new Set([443, 8443, 465, 993, 995]);

/** Ports often open on gateways / servers (simulation weights). */
const SIM_OPEN_WEIGHTS = {
  22: 0.72,
  23: 0.08,
  25: 0.12,
  53: 0.35,
  80: 0.88,
  110: 0.05,
  143: 0.06,
  443: 0.9,
  445: 0.22,
  3306: 0.18,
  3389: 0.2,
  5432: 0.14,
  6379: 0.1,
  8080: 0.45,
  8443: 0.3,
};

/**
 * @param {string} target
 * @param {ScanOptions} options
 */
async function checkHttp(target, options) {
  const url = target.startsWith('http') ? target : `https://${target}`;
  const start = performance.now();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(url, {
      method: 'HEAD',
      mode: 'no-cors',
      signal: controller.signal,
      cache: 'no-store',
    });

    clearTimeout(timeout);
    const latency = performance.now() - start;

    return {
      status: latency > options.latencyThreshold ? STATUS.WARNING : STATUS.HEALTHY,
      latency,
      protocol: url.startsWith('https') ? 'HTTPS' : 'HTTP',
      port: url.startsWith('https') ? 443 : 80,
      statusCode: response.type === 'opaque' ? 200 : response.status,
    };
  } catch {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const start2 = performance.now();
      await fetch(url, { method: 'GET', mode: 'no-cors', signal: controller.signal });
      clearTimeout(timeout);
      const latency = performance.now() - start2;
      return {
        status: latency > options.latencyThreshold ? STATUS.WARNING : STATUS.HEALTHY,
        latency,
        protocol: 'HTTP',
        port: 80,
        statusCode: 200,
      };
    } catch {
      return {
        status: STATUS.OFFLINE,
        latency: null,
        protocol: 'HTTP',
        port: 80,
        statusCode: null,
      };
    }
  }
}

/**
 * @param {string} host
 * @param {number} port
 * @param {ScanOptions} options
 */
async function checkHttpPort(host, port, options) {
  const scheme = HTTPS_PORTS.has(port) ? 'https' : 'http';
  const url = `${scheme}://${host}${[80, 443].includes(port) ? '' : ':' + port}`;
  const start = performance.now();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    await fetch(url, { method: 'HEAD', mode: 'no-cors', signal: controller.signal });
    clearTimeout(timeout);
    const latency = performance.now() - start;
    return {
      status: latency > options.latencyThreshold ? STATUS.WARNING : STATUS.HEALTHY,
      latency,
      protocol: getServiceName(port),
      port,
      statusCode: 200,
    };
  } catch {
    return {
      status: STATUS.OFFLINE,
      latency: null,
      protocol: getServiceName(port),
      port,
      statusCode: null,
    };
  }
}

/**
 * Simulated port check for LAN / non-HTTP ports.
 * @param {string} ip
 * @param {number} port
 * @param {ScanOptions} options
 */
function simulatePortCheck(ip, port, options) {
  const rand = seededRandom(`${ip}:${port}`);
  const lastOctet = Number(ip.split('.').pop());
  const isGateway = lastOctet === 1;
  const isBroadcast = lastOctet === 0 || lastOctet === 255;

  if (isBroadcast) {
    return {
      status: STATUS.UNKNOWN,
      latency: null,
      protocol: getServiceName(port),
      port,
      simulated: true,
    };
  }

  let openChance = SIM_OPEN_WEIGHTS[port] ?? 0.08;
  if (isGateway) openChance = Math.min(0.95, openChance + 0.25);
  else openChance *= 0.65;

  if (rand() > openChance) {
    return {
      status: STATUS.OFFLINE,
      latency: null,
      protocol: getServiceName(port),
      port,
      simulated: true,
    };
  }

  const latency = 2 + Math.floor(rand() * (isGateway ? 12 : 55));
  return {
    status: latency > options.latencyThreshold ? STATUS.WARNING : STATUS.HEALTHY,
    latency,
    protocol: getServiceName(port),
    port,
    simulated: true,
  };
}

/**
 * @param {string} host
 * @param {number} port
 * @param {ScanOptions} options
 */
async function checkPort(host, port, options) {
  if (HTTP_PORTS.has(port) || HTTPS_PORTS.has(port)) {
    if (isPrivateIp(host)) {
      return simulatePortCheck(host, port, options);
    }
    return checkHttpPort(host, port, options);
  }

  if (isPrivateIp(host) || !/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return simulatePortCheck(host, port, options);
  }

  return simulatePortCheck(host, port, options);
}

/**
 * Simulated host availability (ping-style, no port scan).
 * @param {string} ip
 * @param {ScanOptions} options
 */
function simulateLanCheck(ip, options) {
  const rand = seededRandom(ip + Date.now().toString().slice(0, -4));
  const lastOctet = Number(ip.split('.').pop());
  const isGateway = lastOctet === 1;
  const isBroadcast = lastOctet === 0 || lastOctet === 255;

  if (isBroadcast) {
    return {
      status: STATUS.UNKNOWN,
      latency: null,
      protocol: 'ICMP',
      port: null,
      simulated: true,
    };
  }

  const aliveChance = isGateway ? 0.95 : 0.72;
  if (rand() > aliveChance) {
    return {
      status: STATUS.OFFLINE,
      latency: null,
      protocol: 'ICMP',
      port: null,
      simulated: true,
    };
  }

  const latency = 1 + Math.floor(rand() * (isGateway ? 8 : 45));
  return {
    status: latency > options.latencyThreshold ? STATUS.WARNING : STATUS.HEALTHY,
    latency,
    protocol: 'ICMP',
    port: null,
    simulated: true,
  };
}

/**
 * @param {string} domain
 * @param {ScanOptions} options
 */
async function checkDns(domain, options) {
  const start = performance.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    await fetch(`https://${domain}`, { method: 'HEAD', mode: 'no-cors', signal: controller.signal });
    clearTimeout(timeout);
    const latency = performance.now() - start;
    return {
      status: latency > options.latencyThreshold ? STATUS.WARNING : STATUS.HEALTHY,
      latency,
      protocol: 'DNS',
      port: 53,
    };
  } catch {
    return {
      status: STATUS.OFFLINE,
      latency: null,
      protocol: 'DNS',
      port: 53,
    };
  }
}

/**
 * @param {import('./utils.js').Host|null} previous
 * @param {Object} result
 * @param {string} hostname
 * @param {string} ip
 * @param {string} target
 * @param {number|null} [scanPort]
 * @param {string|null} [scanPath]
 */
function buildHost(previous, result, hostname, ip, target, scanPort = null, scanPath = null) {
  const now = new Date().toISOString();
  const wasUp = previous?.status === STATUS.HEALTHY || previous?.status === STATUS.WARNING;
  const isUp = result.status === STATUS.HEALTHY || result.status === STATUS.WARNING;
  const port = result.port ?? scanPort;
  const path = result.path ?? scanPath;

  let uptime = previous?.uptime ?? 100;
  if (previous) {
    uptime = isUp ? Math.min(100, uptime + 0.5) : Math.max(0, uptime - 2);
  } else {
    uptime = isUp ? 100 : 0;
  }

  const importance =
    (previous?.importance ?? 1) +
    (isUp && !wasUp ? 2 : 0) +
    (result.latency && result.latency < 20 ? 1 : 0);

  let id = ip || hostname;
  if (port != null) id = `${id}:${port}`;
  if (path) id = `${id}${path}`;

  let displayName = hostname;
  if (port != null) displayName = `${displayName}:${port}`;
  if (path) displayName = `${displayName}${path}`;

  return {
    id,
    hostname: displayName,
    ip: ip || hostname,
    status: result.status,
    latency: result.latency,
    protocol: result.protocol,
    port,
    path: path || null,
    lastSeen: isUp ? now : previous?.lastSeen || now,
    uptime: Math.round(uptime * 10) / 10,
    subnet: ip && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? getSubnet(ip) : 'external',
    importance: Math.min(5, importance),
    simulated: result.simulated || false,
    statusCode: result.statusCode ?? null,
    target,
    recentlyUpdated: true,
  };
}

/**
 * @param {{type: string, value: string, ip?: string}} target
 */
function resolveTargetMeta(target) {
  let hostname = target.value;
  let ip = target.ip || '';

  if (target.type === 'ip') {
    ip = target.ip;
    hostname = `host-${target.ip.split('.').pop()}`;
  } else if (target.type === 'url') {
    hostname = new URL(target.value).hostname;
    ip = hostname;
  } else if (target.type === 'domain' || target.type === 'hostname') {
    hostname = target.value;
    ip = target.value;
  }

  return { hostname, ip };
}

/**
 * @param {{type: string, value: string, ip?: string}} target
 * @param {ScanOptions} options
 */
async function scanHostCheck(target, options) {
  const { hostname, ip } = resolveTargetMeta(target);
  let result;

  if (target.type === 'ip') {
    if (isPrivateIp(target.ip)) {
      result = simulateLanCheck(target.ip, options);
    } else if (options.https || options.http) {
      result = await checkHttp(target.ip, options);
    } else {
      result = simulateLanCheck(target.ip, options);
    }
  } else if (target.type === 'url') {
    result = await checkHttp(target.value, options);
  } else if (target.type === 'domain' || target.type === 'hostname') {
    if (options.dns) {
      result = await checkDns(target.value, options);
    } else if (options.https || options.http) {
      result = await checkHttp(target.value, options);
    } else {
      result = await checkDns(target.value, options);
    }
  } else {
    result = {
      status: STATUS.UNKNOWN,
      latency: null,
      protocol: '—',
      port: null,
    };
  }

  return buildHost(null, result, hostname, ip, target.value);
}

/**
 * @param {Array<{type: string, value: string, ip?: string}>} targets
 * @param {ScanOptions} options
 * @param {Map<string, import('./utils.js').Host>} previousHosts
 * @param {(progress: {done: number, total: number}) => void} [onProgress]
 */
export function buildScanJobs(targets, options) {
  /** @type {Array<{target: object, port: number|null, path: string|null, kind: string}>} */
  const jobs = [];

  for (const target of targets) {
    if (options.pathEnum && options.paths?.length && isPathEnumTarget(target)) {
      const ports = getPathEnumPorts(target);
      for (const port of ports) {
        for (const path of options.paths) {
          jobs.push({ target, port, path, kind: 'path' });
        }
      }
    } else if (options.portScan && options.ports?.length) {
      for (const port of options.ports) {
        jobs.push({ target, port, path: null, kind: 'port' });
      }
    } else {
      jobs.push({ target, port: null, path: null, kind: 'host' });
    }
  }
  return jobs;
}

export async function runScan(targets, options, previousHosts, onProgress) {
  /** @type {import('./utils.js').Host[]} */
  const hosts = [];
  const jobs = buildScanJobs(targets, options);
  const total = jobs.length;
  let done = 0;
  const concurrency = 10;
  const queue = [...jobs];

  async function processJob(job) {
    const { target, port, path, kind } = job;
    const { hostname, ip } = resolveTargetMeta(target);
    let key = ip || target.value;
    if (port != null) key = `${key}:${port}`;
    if (path) key = `${key}${path}`;
    const previous = previousHosts.get(key) || null;

    let host;
    if (kind === 'path' && path && port != null) {
      const result = await checkPath(ip || hostname, path, port, options.latencyThreshold);
      host = buildHost(previous, result, hostname, ip, target.value, port, path);
    } else if (kind === 'port' && port != null) {
      const result = await checkPort(ip || hostname, port, options);
      host = buildHost(previous, result, hostname, ip, target.value, port);
    } else {
      host = await scanHostCheck(target, options);
      if (previous) {
        host = buildHost(previous, {
          status: host.status,
          latency: host.latency,
          protocol: host.protocol,
          port: host.port,
          simulated: host.simulated,
          statusCode: host.statusCode,
        }, hostname, ip, target.value);
      }
    }

    hosts.push(host);
    done++;
    onProgress?.({ done, total });
  }

  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length) {
      const job = queue.shift();
      if (job) await processJob(job);
    }
  });

  await Promise.all(workers);
  return hosts;
}

export const DEMO_TARGETS = `192.168.1.0/28
example.com
10.0.0.1`;

export const DEMO_PORTS = '22,80,443,8080';

export const DEMO_PATHS = '/,/robots.txt,/admin,/api';
