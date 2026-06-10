import { expandCidr, STATUS } from './utils.js';

/**
 * Subnet heatmap visualization.
 */
export class HeatmapView {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    this.container = container;
    this.hosts = [];
    this.onCellClick = null;
    this._build();
  }

  _build() {
    this.container.innerHTML = `
      <div class="view-toolbar">
        <input type="search" id="heatmap-search" placeholder="Filter subnet…" />
        <select class="filter-select" id="heatmap-subnet-select">
          <option value="all">All subnets</option>
        </select>
      </div>
      <div class="heatmap-wrap" id="heatmap-content"></div>
    `;

    this.content = this.container.querySelector('#heatmap-content');
    this.subnetSelect = this.container.querySelector('#heatmap-subnet-select');
    this.searchInput = this.container.querySelector('#heatmap-search');
  }

  /**
   * @param {import('./utils.js').Host[]} hosts
   */
  setHosts(hosts) {
    this.hosts = hosts;
    this._updateSubnetSelect();
    this._render();
  }

  _updateSubnetSelect() {
    const subnets = [...new Set(this.hosts.map((h) => h.subnet))].sort();
    const current = this.subnetSelect.value;
    this.subnetSelect.innerHTML =
      '<option value="all">All subnets</option>' +
      subnets
        .filter((s) => s.includes('/'))
        .map((s) => `<option value="${s}">${s}</option>`)
        .join('');
    if (subnets.includes(current)) this.subnetSelect.value = current;
  }

  _render() {
    const filterSubnet = this.subnetSelect?.value || 'all';
    const search = (this.searchInput?.value || '').toLowerCase();

    const cidrHosts = this.hosts.filter((h) => h.subnet.includes('/'));
    if (!cidrHosts.length) {
      this.content.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🗺️</div>
          <h3>Subnet Heatmap</h3>
          <p>Scan a CIDR subnet (e.g. 192.168.1.0/24) to see an occupancy and health heatmap.</p>
        </div>
      `;
      return;
    }

    const subnets = [...new Set(cidrHosts.map((h) => h.subnet))];
    const toRender =
      filterSubnet === 'all'
        ? subnets
        : subnets.filter((s) => s === filterSubnet);

    const filtered = toRender.filter(
      (s) => !search || s.toLowerCase().includes(search)
    );

    this.content.innerHTML = filtered
      .map((subnet) => this._renderSubnet(subnet, cidrHosts))
      .join('');

    this.content.querySelectorAll('.heatmap-cell[data-ip]').forEach((cell) => {
      cell.addEventListener('click', () => {
        this.onCellClick?.(cell.dataset.ip);
      });
    });
  }

  /**
   * @param {string} subnet
   * @param {import('./utils.js').Host[]} allHosts
   */
  _renderSubnet(subnet, allHosts) {
    const hostsInSubnet = allHosts.filter((h) => h.subnet === subnet);
    const hostMap = new Map();
    for (const h of hostsInSubnet) {
      const prev = hostMap.get(h.ip);
      if (!prev || h.status === STATUS.HEALTHY || (h.status === STATUS.WARNING && prev.status === STATUS.OFFLINE)) {
        hostMap.set(h.ip, h);
      }
    }

    const [base, prefixStr] = subnet.split('/');
    const prefix = Number(prefixStr) || 24;
    const ips = expandCidr(subnet, prefix <= 24 ? 256 : 64);

    const cols = prefix <= 24 ? 16 : 8;
    const alive = hostsInSubnet.filter(
      (h) => h.status === STATUS.HEALTHY || h.status === STATUS.WARNING
    ).length;
    const offline = hostsInSubnet.filter((h) => h.status === STATUS.OFFLINE).length;

    const cells = ips
      .map((ip) => {
        const host = hostMap.get(ip);
        if (!host) {
          return `<div class="heatmap-cell empty" data-tooltip="${ip} — not scanned" data-ip="${ip}"></div>`;
        }
        const tooltip = `${ip} · ${host.status}${host.latency ? ` · ${Math.round(host.latency)}ms` : ''}`;
        return `<div class="heatmap-cell ${host.status}" data-tooltip="${tooltip}" data-ip="${ip}"></div>`;
      })
      .join('');

    return `
      <div class="heatmap-subnet">
        <h3>${subnet}</h3>
        <div class="heatmap-stats">
          <span>${hostsInSubnet.length} scanned</span>
          <span style="color:var(--healthy)">${alive} alive</span>
          <span style="color:var(--offline)">${offline} offline</span>
        </div>
        <div class="heatmap-grid" style="grid-template-columns: repeat(${cols}, 28px)">
          ${cells}
        </div>
      </div>
    `;
  }
}
