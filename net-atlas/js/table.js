import { formatLatency, formatTime, statusLabel } from './utils.js';

/**
 * Sortable host table view.
 */
export class TableView {
  /**
   * @param {HTMLElement} container
   * @param {(hosts: import('./utils.js').Host[]) => void} [onExport]
   */
  constructor(container) {
    this.container = container;
    this.hosts = [];
    this.sortField = 'hostname';
    this.sortDir = 'asc';
    this.onRowClick = null;
    this.selectedId = null;
    this._build();
  }

  _build() {
    this.container.innerHTML = `
      <div class="view-toolbar">
        <input type="search" id="table-search" placeholder="Search hosts…" />
        <select class="filter-select" id="table-status-filter">
          <option value="all">All statuses</option>
          <option value="healthy">Healthy</option>
          <option value="warning">Warning</option>
          <option value="offline">Offline</option>
          <option value="unknown">Unknown</option>
        </select>
        <button class="btn btn-secondary" id="table-export-csv">CSV</button>
        <button class="btn btn-secondary" id="table-export-json">JSON</button>
      </div>
      <div class="table-wrap">
        <table class="host-table" id="host-table">
          <thead>
            <tr>
              <th data-field="hostname">Host Name</th>
              <th data-field="ip">IP Address</th>
              <th data-field="status">Status</th>
              <th data-field="latency">Latency</th>
              <th data-field="protocol">Protocol</th>
              <th data-field="port">Port</th>
              <th data-field="path">Path</th>
              <th data-field="lastSeen">Last Seen</th>
              <th data-field="uptime">Uptime %</th>
            </tr>
          </thead>
          <tbody id="host-table-body"></tbody>
        </table>
      </div>
    `;

    this.tbody = this.container.querySelector('#host-table-body');
    this.searchInput = this.container.querySelector('#table-search');
    this.statusFilter = this.container.querySelector('#table-status-filter');

    this.container.querySelectorAll('.host-table th').forEach((th) => {
      th.addEventListener('click', () => {
        const field = th.dataset.field;
        if (this.sortField === field) {
          this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          this.sortField = field;
          this.sortDir = 'asc';
        }
        this._updateSortHeaders();
        this.onSortChange?.(this.sortField, this.sortDir);
      });
    });

    this.container.querySelector('#table-export-csv').addEventListener('click', () => {
      this.onExport?.('csv');
    });
    this.container.querySelector('#table-export-json').addEventListener('click', () => {
      this.onExport?.('json');
    });
  }

  /**
   * @param {import('./utils.js').Host[]} hosts
   */
  setHosts(hosts) {
    this.hosts = hosts;
    this._render();
  }

  /**
   * @param {string|null} id
   */
  setSelected(id) {
    this.selectedId = id;
    this._render();
  }

  _updateSortHeaders() {
    this.container.querySelectorAll('.host-table th').forEach((th) => {
      th.classList.remove('sorted-asc', 'sorted-desc');
      if (th.dataset.field === this.sortField) {
        th.classList.add(this.sortDir === 'asc' ? 'sorted-asc' : 'sorted-desc');
      }
    });
  }

  _render() {
    if (!this.hosts.length) {
      this.tbody.innerHTML = `
        <tr><td colspan="9" style="text-align:center;padding:60px;color:var(--muted)">
          No hosts scanned yet. Enter targets and run a scan.
        </td></tr>
      `;
      return;
    }

    this._updateSortHeaders();
    this.tbody.innerHTML = this.hosts
      .map(
        (h) => `
      <tr data-id="${h.id}" class="${this.selectedId === h.id ? 'selected' : ''}">
        <td>${this._esc(h.hostname)}${h.simulated ? ' <span style="color:var(--muted);font-size:10px">(sim)</span>' : ''}</td>
        <td>${this._esc(h.ip)}</td>
        <td><span class="status-badge ${h.status}">${statusLabel(h.status)}</span></td>
        <td>${formatLatency(h.latency)}</td>
        <td>${this._esc(h.protocol)}</td>
        <td>${h.port ?? '—'}</td>
        <td>${h.path ? this._esc(h.path) : '—'}</td>
        <td>${formatTime(h.lastSeen)}</td>
        <td>${h.uptime}%</td>
      </tr>
    `
      )
      .join('');

    this.tbody.querySelectorAll('tr[data-id]').forEach((row) => {
      row.addEventListener('click', () => {
        this.onRowClick?.(row.dataset.id);
      });
    });
  }

  /**
   * @param {string} s
   */
  _esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }
}
