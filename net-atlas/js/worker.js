/** Web Worker: filter, search, and sort large host datasets */

/**
 * @param {import('./utils.js').Host[]} hosts
 * @param {string} query
 * @param {string} statusFilter
 */
function filterHosts(hosts, query, statusFilter) {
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
 * @param {import('./utils.js').Host[]} hosts
 * @param {string} field
 * @param {'asc'|'desc'} dir
 */
function sortHosts(hosts, field, dir) {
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

self.onmessage = (e) => {
  const { type, hosts, query, statusFilter, sortField, sortDir } = e.data;

  if (type === 'filter') {
    const filtered = filterHosts(hosts, query || '', statusFilter || 'all');
    self.postMessage({ type: 'filtered', hosts: filtered });
  }

  if (type === 'filterSort') {
    let result = filterHosts(hosts, query || '', statusFilter || 'all');
    if (sortField) {
      result = sortHosts(result, sortField, sortDir || 'asc');
    }
    self.postMessage({ type: 'filtered', hosts: result });
  }
};
