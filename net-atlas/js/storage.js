const HISTORY_KEY = 'netatlas_history';
const SETTINGS_KEY = 'netatlas_settings';
const MAX_HISTORY = 50;

/**
 * @param {import('./utils.js').Host[]} hosts
 * @param {number} durationMs
 */
export function saveScanSnapshot(hosts, durationMs) {
  const history = loadHistory();
  history.unshift({
    timestamp: new Date().toISOString(),
    durationMs,
    hostCount: hosts.length,
    hosts: hosts.map((h) => ({ ...h, recentlyUpdated: false })),
  });
  if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    /* quota exceeded — trim further */
    history.length = 10;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }
}

export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * @param {Object} settings
 */
export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * @param {import('./utils.js').Host[]} hosts
 */
export function getUptimeTrend(hosts) {
  const history = loadHistory();
  if (history.length < 2) return null;

  const prev = history[1]?.hosts || [];
  const prevMap = new Map(prev.map((h) => [h.id, h]));

  return hosts.map((h) => {
    const old = prevMap.get(h.id);
    if (!old) return { id: h.id, trend: 'new' };
    if (old.status === 'offline' && h.status !== 'offline') return { id: h.id, trend: 'recovered' };
    if (old.status !== 'offline' && h.status === 'offline') return { id: h.id, trend: 'down' };
    if (old.latency && h.latency && h.latency > old.latency * 1.5) {
      return { id: h.id, trend: 'slow' };
    }
    return { id: h.id, trend: 'stable' };
  });
}
