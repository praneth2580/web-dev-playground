import { STATUS, seededRandom, isPrivateIp } from './utils.js';

const CIDR_REGEX = /^(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\/(\d{1,5})$/;
const IP_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * @typedef {Object} SubnetEnumConfig
 * @property {string} base
 * @property {number} octetIndex 1-based octet to vary (3 = third octet)
 * @property {number} start
 * @property {number} end
 * @property {number} [prefix=24]
 */

/**
 * @param {string} text
 * @returns {string[]}
 */
export function parsePaths(text) {
  const paths = new Set();
  for (const part of text.split(/[\n,;]+/)) {
    let p = part.trim();
    if (!p) continue;
    if (!p.startsWith('/')) p = '/' + p;
    paths.add(p);
  }
  return [...paths];
}

/**
 * @param {string} base
 * @param {number} octetIndex 1-4
 * @param {number} start
 * @param {number} end
 * @param {number} [prefix=24]
 * @returns {string[]}
 */
export function enumerateSubnets(base, octetIndex, start, end, prefix = 24) {
  let ip = base;
  let cidrPrefix = prefix;

  const cidrMatch = CIDR_REGEX.exec(base.trim());
  if (cidrMatch) {
    ip = cidrMatch[1];
    cidrPrefix = Number(cidrMatch[2]) || prefix;
  }

  const m = IP_REGEX.exec(ip);
  if (!m) return [];

  const octets = m.slice(1, 5).map(Number);
  if (octets.some((o) => o > 255)) return [];

  const lo = Math.max(0, Math.min(start, end));
  const hi = Math.min(255, Math.max(start, end));
  const results = [];

  for (let v = lo; v <= hi; v++) {
    const o = [...octets];
    o[octetIndex - 1] = v;
    if (o.some((x) => x > 255)) continue;
    if (octetIndex === 4 || cidrPrefix >= 32) {
      results.push(o.join('.'));
    } else {
      results.push(`${o.join('.')}/${cidrPrefix}`);
    }
  }
  return results;
}

/**
 * Expand scan target lines with subnet enumeration enabled.
 * @param {string} targetText
 * @param {SubnetEnumConfig|null} config
 */
export function expandSubnetTargets(targetText, config) {
  if (!config) return targetText;

  const enumerated = enumerateSubnets(
    config.base,
    config.octetIndex,
    config.start,
    config.end,
    config.prefix ?? 24
  );

  const lines = targetText.split('\n').map((l) => l.trim()).filter(Boolean);
  const withoutBase = lines.filter((l) => l !== config.base && !l.startsWith(config.base.split('/')[0] + '/'));
  return [...enumerated, ...withoutBase].join('\n');
}

/** Paths more likely to exist (simulation weights). */
const PATH_WEIGHTS = {
  '/': 0.98,
  '/robots.txt': 0.55,
  '/sitemap.xml': 0.4,
  '/favicon.ico': 0.7,
  '/login': 0.35,
  '/admin': 0.28,
  '/api': 0.42,
  '/api/v1': 0.3,
  '/health': 0.45,
  '/status': 0.38,
  '/.well-known/security.txt': 0.15,
  '/wp-admin': 0.12,
  '/dashboard': 0.2,
  '/graphql': 0.18,
  '/swagger': 0.15,
  '/.env': 0.05,
};

/**
 * @param {string} host
 * @param {string} path
 * @param {number} port
 * @param {number} latencyThreshold
 */
function simulatePathCheck(host, path, port, latencyThreshold) {
  const rand = seededRandom(`${host}:${port}${path}`);
  const weight = PATH_WEIGHTS[path] ?? 0.12;
  const isGateway = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) && host.endsWith('.1');
  const openChance = isGateway ? Math.min(0.9, weight + 0.2) : weight * 0.7;

  if (rand() > openChance) {
    return {
      status: STATUS.OFFLINE,
      latency: null,
      protocol: 'HTTP',
      port,
      path,
      statusCode: 404,
      simulated: true,
    };
  }

  const latency = 3 + Math.floor(rand() * 80);
  const statusCode = path === '/' ? 200 : rand() > 0.3 ? 200 : 301;
  return {
    status: latency > latencyThreshold ? STATUS.WARNING : STATUS.HEALTHY,
    latency,
    protocol: 'HTTP',
    port,
    path,
    statusCode,
    simulated: true,
  };
}

/**
 * @param {string} host
 * @param {string} path
 * @param {number} port
 * @param {number} latencyThreshold
 */
export async function checkPath(host, path, port, latencyThreshold) {
  const scheme = port === 443 || port === 8443 ? 'https' : 'http';
  const portPart = [80, 443].includes(port) ? '' : `:${port}`;
  const url = `${scheme}://${host}${portPart}${path}`;
  const start = performance.now();

  if (isPrivateIp(host)) {
    return simulatePathCheck(host, path, port, latencyThreshold);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    await fetch(url, { method: 'HEAD', mode: 'no-cors', signal: controller.signal });
    clearTimeout(timeout);
    const latency = performance.now() - start;
    return {
      status: latency > latencyThreshold ? STATUS.WARNING : STATUS.HEALTHY,
      latency,
      protocol: 'HTTP',
      port,
      path,
      statusCode: 200,
    };
  } catch {
    return simulatePathCheck(host, path, port, latencyThreshold);
  }
}

/**
 * @param {{type: string, value: string, ip?: string}} target
 */
export function isPathEnumTarget(target) {
  return ['url', 'domain', 'hostname'].includes(target.type) ||
    (target.type === 'ip' && target.ip && !isPrivateIp(target.ip));
}

/**
 * Default HTTP ports for path enumeration.
 */
export function getPathEnumPorts(target) {
  if (target.type === 'url') {
    try {
      const u = new URL(target.value);
      return [u.port ? Number(u.port) : u.protocol === 'https:' ? 443 : 80];
    } catch {
      return [443, 80];
    }
  }
  return [443, 80];
}
