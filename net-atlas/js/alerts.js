/** @typedef {'offline'|'online'|'warning'|'info'} AlertType */

const LATENCY_THRESHOLD_DEFAULT = 200;

/**
 * @param {import('./utils.js').Host[]} current
 * @param {Map<string, import('./utils.js').Host>} previous
 * @param {number} latencyThreshold
 */
export function detectAlerts(current, previous, latencyThreshold = LATENCY_THRESHOLD_DEFAULT) {
  /** @type {Array<{type: AlertType, message: string, host: import('./utils.js').Host}>} */
  const alerts = [];

  for (const host of current) {
    const prev = previous.get(host.id);

    if (prev && prev.status !== 'offline' && host.status === 'offline') {
      alerts.push({
        type: 'offline',
        message: `${host.hostname} (${host.ip}) went offline`,
        host,
      });
    }

    if (prev && prev.status === 'offline' && host.status !== 'offline') {
      alerts.push({
        type: 'online',
        message: `${host.hostname} (${host.ip}) is back online`,
        host,
      });
    }

    if (
      host.latency !== null &&
      host.latency > latencyThreshold &&
      (!prev || !prev.latency || prev.latency <= latencyThreshold)
    ) {
      alerts.push({
        type: 'warning',
        message: `High latency on ${host.hostname}: ${Math.round(host.latency)} ms`,
        host,
      });
    }

    if (host.protocol === 'DNS' && host.status === 'offline') {
      alerts.push({
        type: 'warning',
        message: `DNS resolution failed for ${host.hostname}`,
        host,
      });
    }
  }

  return alerts;
}

export class ToastManager {
  constructor(container) {
    this.container = container;
  }

  /**
   * @param {string} message
   * @param {AlertType} type
   */
  show(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    this.container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      toast.style.transition = 'all 0.3s';
      setTimeout(() => toast.remove(), 300);
    }, 5000);
  }

  /**
   * @param {ReturnType<typeof detectAlerts>} alerts
   */
  showAlerts(alerts) {
    for (const alert of alerts.slice(0, 5)) {
      this.show(alert.message, alert.type);
    }
  }
}
