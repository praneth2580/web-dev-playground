import {
  parseTargets,
  parsePorts,
  hostToScanTarget,
  getSubnet,
  getServiceName,
  formatLatency,
  statusLabel,
  computeMetrics,
  hostsToCsv,
  downloadFile,
  filterHosts,
  sortHosts,
} from './utils.js';
import { runScan, buildScanJobs, DEMO_TARGETS, DEMO_PORTS, DEMO_PATHS } from './scanner.js';
import { enumerateSubnets } from './enumerate.js';
import {
  SCAN_PRESETS,
  PRESET_BY_ID,
  PORT_PRESETS,
  PORT_PRESET_BY_ID,
  SUBNET_ENUM_PRESETS,
  SUBNET_ENUM_PRESET_BY_ID,
  PATH_PRESETS,
  PATH_PRESET_BY_ID,
} from './presets.js';
import { expandSubnetTargets, parsePaths } from './enumerate.js';
import { AtlasView } from './atlas.js';
import { TableView } from './table.js';
import { HeatmapView } from './heatmap.js';
import { ToastManager, detectAlerts } from './alerts.js';
import { saveScanSnapshot, saveSettings, loadSettings } from './storage.js';
import { initSidebar, updateDiscoveryBadge } from './sidebar.js';

class NetAtlasApp {
  constructor() {
    /** @type {import('./utils.js').Host[]} */
    this.hosts = [];
    /** @type {Map<string, import('./utils.js').Host>} */
    this.hostMap = new Map();
    this.isScanning = false;
    this.monitorTimer = null;
    this.scanStartTime = 0;
    this.scanDuration = 0;

    this.filterQuery = '';
    this.statusFilter = 'all';
    this.sortField = 'hostname';
    this.sortDir = 'asc';
    this.presetMode = 'append';
    /** @type {import('./utils.js').Host|null} */
    this.selectedHost = null;

    this.worker = new Worker(new URL('./worker.js', import.meta.url));
    this.worker.onmessage = (e) => {
      if (e.data.type === 'filtered') {
        this._applyFilteredHosts(e.data.hosts);
      }
    };

    this.toast = new ToastManager(document.getElementById('toast-container'));

    this.atlas = new AtlasView(document.getElementById('atlas-mount'));
    this.table = new TableView(document.getElementById('view-table'));
    this.heatmap = new HeatmapView(document.getElementById('view-heatmap'));

    this._bindUI();
    this._loadSettings();
    initSidebar();
    this._switchView('atlas');
    this.atlas.setHosts([]);
    this.heatmap.setHosts([]);
  }

  _bindUI() {
    document.querySelectorAll('.view-tab').forEach((tab) => {
      tab.addEventListener('click', () => this._switchView(tab.dataset.view));
    });

    document.getElementById('btn-scan').addEventListener('click', () => this.startScan());
    document.getElementById('btn-demo').addEventListener('click', () => {
      this._setTargets(DEMO_TARGETS, true);
      const portCheck = document.getElementById('check-port-scan');
      portCheck.checked = true;
      portCheck.dispatchEvent(new Event('change'));
      document.getElementById('scan-ports').value = DEMO_PORTS;
      this.startScan();
    });

    this._renderPresets();
    this._renderPortPresets();
    this._renderSubnetEnumPresets();
    this._renderPathPresets();

    ['check-subnet-enum', 'check-path-enum', 'check-port-scan'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        updateDiscoveryBadge();
        this._persistSettings();
      });
    });
    ['subnet-enum-base', 'subnet-enum-octet', 'subnet-enum-range', 'scan-paths', 'scan-ports'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => this._persistSettings());
      el.addEventListener('change', () => this._persistSettings());
    });

    document.getElementById('preset-mode-append').addEventListener('click', () => {
      this._setPresetMode('append');
    });
    document.getElementById('preset-mode-replace').addEventListener('click', () => {
      this._setPresetMode('replace');
    });
    document.getElementById('monitor-toggle').addEventListener('click', (e) => {
      const el = e.currentTarget;
      el.classList.toggle('active');
      const on = el.classList.contains('active');
      document.getElementById('monitor-interval').disabled = !on;
      if (on) this.startMonitoring();
      else this.stopMonitoring();
      this._persistSettings();
    });

    document.getElementById('monitor-interval').addEventListener('change', () => {
      if (this.monitorTimer) {
        this.stopMonitoring();
        this.startMonitoring();
      }
      this._persistSettings();
    });

    document.getElementById('group-subnet').addEventListener('change', (e) => {
      this.atlas.setGroupBySubnet(e.target.checked);
    });

    document.getElementById('atlas-search').addEventListener('input', (e) => {
      this.atlas.setSearch(e.target.value);
    });

    this.atlas.onNodeClick = (id) => this.selectHost(id);
    this.table.onRowClick = (id) => this.selectHost(id);
    this.heatmap.onCellClick = (ip) => this.selectHost(ip);

    document.getElementById('btn-scan-host-ports').addEventListener('click', () => {
      this.scanSelectedHostPorts();
    });
    document.getElementById('btn-scan-host-paths').addEventListener('click', () => {
      this.scanSelectedHostPaths();
    });
    document.getElementById('host-detail-close').addEventListener('click', () => {
      document.getElementById('host-detail-panel').hidden = true;
      this.selectedHost = null;
      this.atlas.setSelected(null);
      this.table.setSelected(null);
    });

    this.table.onSortChange = (field, dir) => {
      this.sortField = field;
      this.sortDir = dir;
      this._requestFilter();
    };

    this.table.searchInput.addEventListener('input', (e) => {
      this.filterQuery = e.target.value;
      this._requestFilter();
    });
    this.table.statusFilter.addEventListener('change', (e) => {
      this.statusFilter = e.target.value;
      this._requestFilter();
    });

    this.table.onExport = (format) => this._export(format);

    this.heatmap.subnetSelect.addEventListener('change', () => this.heatmap._render());
    this.heatmap.searchInput.addEventListener('input', () => this.heatmap._render());

    ['http', 'https', 'dns'].forEach((id) => {
      document.getElementById(`check-${id}`).addEventListener('change', () => {
        this._persistSettings();
      });
    });

    document.getElementById('latency-threshold').addEventListener('change', () => {
      this._persistSettings();
    });
  }

  _renderSubnetEnumPresets() {
    const container = document.getElementById('subnet-enum-preset-list');
    container.innerHTML = SUBNET_ENUM_PRESETS.map(
      (group) => `
        <div class="preset-group">
          <div class="preset-group-label">${group.category}</div>
          <div class="preset-list">
            ${group.items
              .map(
                (item) =>
                  `<button type="button" class="preset-chip subnet-enum-chip" data-id="${item.id}" title="${item.description || item.label}">${item.label}</button>`
              )
              .join('')}
          </div>
        </div>
      `
    ).join('');

    container.querySelectorAll('.subnet-enum-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const preset = SUBNET_ENUM_PRESET_BY_ID.get(chip.dataset.id);
        if (!preset) return;
        const subnetCheck = document.getElementById('check-subnet-enum');
        subnetCheck.checked = true;
        subnetCheck.dispatchEvent(new Event('change'));
        document.getElementById('subnet-enum-base').value = preset.base;
        document.getElementById('subnet-enum-octet').value = String(preset.octetIndex);
        document.getElementById('subnet-enum-range').value = `${preset.start}-${preset.end}`;
        document.getElementById('subnet-enum-prefix').value = String(preset.prefix ?? 24);
        this.toast.show(`Subnet preset: ${preset.label}`, 'info');
        this._persistSettings();
      });
    });
  }

  _renderPathPresets() {
    const container = document.getElementById('path-preset-list');
    container.innerHTML = PATH_PRESETS.map(
      (group) => `
        <div class="preset-group">
          <div class="preset-group-label">${group.category}</div>
          <div class="preset-list">
            ${group.items
              .map(
                (item) =>
                  `<button type="button" class="preset-chip path-preset-chip" data-id="${item.id}" title="${item.description || item.label}">${item.label}</button>`
              )
              .join('')}
          </div>
        </div>
      `
    ).join('');

    container.querySelectorAll('.path-preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const preset = PATH_PRESET_BY_ID.get(chip.dataset.id);
        if (!preset) return;
        const pathCheck = document.getElementById('check-path-enum');
        pathCheck.checked = true;
        pathCheck.dispatchEvent(new Event('change'));
        this._setPaths(preset.paths, this.presetMode === 'replace');
        this.toast.show(`Path preset: ${preset.label}`, 'info');
      });
    });
  }

  /**
   * @param {string} paths
   * @param {boolean} [replace]
   */
  _setPaths(paths, replace = false) {
    const textarea = document.getElementById('scan-paths');
    const normalized = paths.split(/[,;]+/).map((p) => p.trim()).filter(Boolean).join('\n');
    if (replace) {
      textarea.value = normalized;
    } else {
      const existing = parsePaths(textarea.value);
      const incoming = parsePaths(paths);
      const merged = [...new Set([...existing, ...incoming])];
      textarea.value = merged.join('\n');
    }
    this._persistSettings();
  }

  _parseSubnetRange(text) {
    const m = text.trim().match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
    if (m) return { start: Number(m[1]), end: Number(m[2]) };
    const n = Number(text);
    if (!Number.isNaN(n)) return { start: n, end: n };
    return { start: 0, end: 2 };
  }

  _getSubnetEnumConfig() {
    if (!document.getElementById('check-subnet-enum').checked) return null;
    const range = this._parseSubnetRange(document.getElementById('subnet-enum-range').value);
    let { start, end } = range;
    if (end - start > 63) {
      end = start + 63;
    }
    return {
      base: document.getElementById('subnet-enum-base').value.trim(),
      octetIndex: Number(document.getElementById('subnet-enum-octet').value) || 3,
      start,
      end,
      prefix: Number(document.getElementById('subnet-enum-prefix').value) || 24,
    };
  }

  _renderPortPresets() {
    const container = document.getElementById('port-preset-list');
    container.innerHTML = PORT_PRESETS.map(
      (group) => `
        <div class="preset-group">
          <div class="preset-group-label">${group.category}</div>
          <div class="preset-list">
            ${group.items
              .map(
                (item) =>
                  `<button type="button" class="preset-chip port-preset-chip" data-port-preset-id="${item.id}" title="${item.description || item.label}">${item.label}</button>`
              )
              .join('')}
          </div>
        </div>
      `
    ).join('');

    container.querySelectorAll('.port-preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const preset = PORT_PRESET_BY_ID.get(chip.dataset.portPresetId);
        if (!preset) return;
        const portCheck = document.getElementById('check-port-scan');
        portCheck.checked = true;
        portCheck.dispatchEvent(new Event('change'));
        this._setPorts(preset.ports, this.presetMode === 'replace');
        this.toast.show(`Port preset: ${preset.label}`, 'info');
      });
    });
  }

  /**
   * @param {string} ports
   * @param {boolean} [replace]
   */
  _setPorts(ports, replace = false) {
    const input = document.getElementById('scan-ports');
    if (replace) {
      input.value = ports;
    } else {
      const existing = parsePorts(input.value);
      const incoming = parsePorts(ports);
      const merged = [...new Set([...existing, ...incoming])].sort((a, b) => a - b);
      input.value = merged.join(',');
    }
    this._persistSettings();
  }

  _renderPresets() {
    const container = document.getElementById('preset-list');
    container.innerHTML = SCAN_PRESETS.map(
      (group) => `
        <div class="preset-group">
          <div class="preset-group-label">${group.category}</div>
          <div class="preset-list">
            ${group.items
              .map(
                (item) =>
                  `<button type="button" class="preset-chip" data-preset-id="${item.id}" title="${item.description || item.label}">${item.label}</button>`
              )
              .join('')}
          </div>
        </div>
      `
    ).join('');

    container.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const preset = PRESET_BY_ID.get(chip.dataset.presetId);
        if (preset) this._applyPreset(preset.targets);
      });
    });
  }

  /**
   * @param {'append'|'replace'} mode
   */
  _setPresetMode(mode) {
    this.presetMode = mode;
    document.getElementById('preset-mode-append').classList.toggle('active', mode === 'append');
    document.getElementById('preset-mode-replace').classList.toggle('active', mode === 'replace');
  }

  /**
   * @param {string} targets
   * @param {boolean} [replace]
   */
  _setTargets(targets, replace = false) {
    const textarea = document.getElementById('scan-targets');
    if (replace) {
      textarea.value = targets;
    } else {
      const existing = textarea.value.trim();
      textarea.value = existing ? `${existing}\n${targets}` : targets;
    }
    this._persistSettings();
  }

  /**
   * @param {string} targets
   */
  _applyPreset(targets) {
    this._setTargets(targets, this.presetMode === 'replace');
    this.toast.show(
      this.presetMode === 'replace' ? 'Preset loaded' : 'Preset added',
      'info'
    );
  }

  _loadSettings() {
    const saved = loadSettings();
    if (!saved) {
      document.getElementById('scan-targets').value = DEMO_TARGETS;
      document.getElementById('scan-ports').value = DEMO_PORTS;
      document.getElementById('scan-paths').value = DEMO_PATHS;
      return;
    }

    if (saved.targets) document.getElementById('scan-targets').value = saved.targets;
    if (saved.portScan) {
      document.getElementById('check-port-scan').checked = true;
    }
    if (saved.ports) document.getElementById('scan-ports').value = saved.ports;
    if (saved.monitorInterval) {
      document.getElementById('monitor-interval').value = saved.monitorInterval;
    }
    if (saved.monitoring) {
      document.getElementById('monitor-toggle').classList.add('active');
      document.getElementById('monitor-interval').disabled = false;
    }
    ['http', 'https', 'dns'].forEach((id) => {
      if (saved.checks?.[id] !== undefined) {
        document.getElementById(`check-${id}`).checked = saved.checks[id];
      }
    });
    if (saved.latencyThreshold) {
      document.getElementById('latency-threshold').value = saved.latencyThreshold;
    }
    if (saved.subnetEnum) {
      document.getElementById('check-subnet-enum').checked = true;
    }
    if (saved.subnetEnumBase) document.getElementById('subnet-enum-base').value = saved.subnetEnumBase;
    if (saved.subnetEnumOctet) document.getElementById('subnet-enum-octet').value = saved.subnetEnumOctet;
    if (saved.subnetEnumRange) document.getElementById('subnet-enum-range').value = saved.subnetEnumRange;
    if (saved.subnetEnumPrefix) document.getElementById('subnet-enum-prefix').value = saved.subnetEnumPrefix;
    if (saved.pathEnum) {
      document.getElementById('check-path-enum').checked = true;
    }
    if (saved.paths) document.getElementById('scan-paths').value = saved.paths;
  }

  _persistSettings() {
    saveSettings({
      targets: document.getElementById('scan-targets').value,
      monitorInterval: document.getElementById('monitor-interval').value,
      monitoring: document.getElementById('monitor-toggle').classList.contains('active'),
      checks: {
        http: document.getElementById('check-http').checked,
        https: document.getElementById('check-https').checked,
        dns: document.getElementById('check-dns').checked,
      },
      portScan: document.getElementById('check-port-scan').checked,
      ports: document.getElementById('scan-ports').value,
      subnetEnum: document.getElementById('check-subnet-enum').checked,
      subnetEnumBase: document.getElementById('subnet-enum-base').value,
      subnetEnumOctet: document.getElementById('subnet-enum-octet').value,
      subnetEnumRange: document.getElementById('subnet-enum-range').value,
      subnetEnumPrefix: document.getElementById('subnet-enum-prefix').value,
      pathEnum: document.getElementById('check-path-enum').checked,
      paths: document.getElementById('scan-paths').value,
      latencyThreshold: Number(document.getElementById('latency-threshold').value),
    });
  }

  /**
   * @param {string} idOrIp
   */
  selectHost(idOrIp) {
    let host =
      this.hostMap.get(idOrIp) ||
      this.hosts.find((h) => h.id === idOrIp) ||
      this.hosts.find((h) => h.ip === idOrIp);

    if (!host && /^\d{1,3}(\.\d{1,3}){3}$/.test(idOrIp)) {
      host = {
        id: idOrIp,
        hostname: `host-${idOrIp.split('.').pop()}`,
        ip: idOrIp,
        status: 'unknown',
        latency: null,
        protocol: '—',
        port: null,
        lastSeen: '',
        uptime: 0,
        subnet: getSubnet(idOrIp),
        importance: 1,
        target: idOrIp,
      };
    }

    if (!host) return;

    this.selectedHost = host;
    this._renderHostDetail();
    this.atlas.setSelected(host.id);
    this.table.setSelected(host.id);

    const panel = document.getElementById('host-detail-panel');
    panel.hidden = false;
    requestAnimationFrame(() => {
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  _renderHostDetail() {
    const host = this.selectedHost;
    const summary = document.getElementById('host-detail-summary');
    const portsEl = document.getElementById('host-known-ports');
    const portsInput = document.getElementById('host-scan-ports');

    if (!host) {
      document.getElementById('host-detail-panel').hidden = true;
      return;
    }

    const baseIp = host.ip;
    const portEntries = this.hosts.filter((h) => h.ip === baseIp && h.port != null && !h.path);
    const pathEntries = this.hosts.filter((h) => h.ip === baseIp && h.path);

    summary.innerHTML = `
      <div class="detail-ip">${baseIp}</div>
      <div><span class="status-badge ${host.status}">${statusLabel(host.status)}</span></div>
      <div style="color:var(--muted);margin-top:6px">
        ${host.protocol}${host.port ? ` · :${host.port}` : ''}${host.path ? ` · ${host.path}` : ''} · ${formatLatency(host.latency)}
        ${host.simulated ? ' · simulated' : ''}
      </div>
    `;

    let portsHtml = '';
    if (portEntries.length) {
      portsHtml += `
        <div style="font-size:11px;color:var(--muted)">Known ports</div>
        <div class="host-port-list">
          ${portEntries
            .map(
              (p) =>
                `<span class="host-port-tag ${p.status === 'healthy' || p.status === 'warning' ? 'open' : 'closed'}">${p.port} ${getServiceName(p.port)}</span>`
            )
            .join('')}
        </div>
      `;
    }
    if (pathEntries.length) {
      portsHtml += `
        <div style="font-size:11px;color:var(--muted);margin-top:8px">Discovered paths</div>
        <div class="host-port-list">
          ${pathEntries
            .map(
              (p) =>
                `<span class="host-port-tag ${p.status === 'healthy' || p.status === 'warning' ? 'open' : 'closed'}">${p.path}${p.statusCode ? ` (${p.statusCode})` : ''}</span>`
            )
            .join('')}
        </div>
      `;
    }
    portsEl.innerHTML = portsHtml || `<div style="font-size:11px;color:var(--muted)">No port/path data yet</div>`;

    portsInput.value =
      document.getElementById('scan-ports').value.trim() || '22,80,443,8080';
    document.getElementById('host-scan-paths').value =
      document.getElementById('scan-paths').value.trim() || '/,/robots.txt,/admin,/api';
  }

  async scanSelectedHostPorts() {
    if (!this.selectedHost) {
      this.toast.show('Select a host first', 'warning');
      return;
    }
    if (this.isScanning) return;

    const ports = parsePorts(document.getElementById('host-scan-ports').value);
    if (!ports.length) {
      this.toast.show('Enter at least one port', 'warning');
      return;
    }

    const target = hostToScanTarget(this.selectedHost);
    const baseIp = this.selectedHost.ip;
    const options = {
      ...this._getScanOptions(),
      portScan: true,
      ports,
    };

    this.isScanning = true;
    this.scanStartTime = performance.now();
    const jobCount = ports.length;
    this._setScanStatus(true, `Port scan 0 / ${jobCount}`);
    document.getElementById('btn-scan-host-ports').disabled = true;

    const previousMap = new Map(this.hostMap);

    try {
      const results = await runScan([target], options, previousMap, ({ done, total }) => {
        this._setScanStatus(true, `Port scan ${done} / ${total}`);
      });

      this._mergeHostPortResults(baseIp, results);
      this.scanDuration = performance.now() - this.scanStartTime;

      saveScanSnapshot(this.hosts, this.scanDuration);
      this._renderHostDetail();
      this._updateAllViews();
      this._updateMetrics();

      const open = results.filter((r) => r.status === 'healthy' || r.status === 'warning').length;
      this.toast.show(`${baseIp}: ${open}/${results.length} ports open`, 'info');
    } catch (err) {
      console.error(err);
      this.toast.show('Port scan failed: ' + err.message, 'warning');
    } finally {
      this.isScanning = false;
      document.getElementById('btn-scan-host-ports').disabled = false;
      this._setScanStatus(false, 'Idle');
    }
  }

  /**
   * @param {string} baseIp
   * @param {import('./utils.js').Host[]} portResults
   */
  _mergeHostPortResults(baseIp, portResults) {
    const others = this.hosts.filter((h) => !(h.ip === baseIp && h.port != null && !h.path));
    this.hosts = [...others, ...portResults];
    this.hostMap = new Map(this.hosts.map((h) => [h.id, h]));
    this.selectedHost =
      portResults.find((h) => h.ip === baseIp) || this.hostMap.get(baseIp) || this.selectedHost;
  }

  /**
   * @param {string} baseIp
   * @param {import('./utils.js').Host[]} pathResults
   */
  _mergeHostPathResults(baseIp, pathResults) {
    const others = this.hosts.filter((h) => !(h.ip === baseIp && h.path));
    this.hosts = [...others, ...pathResults];
    this.hostMap = new Map(this.hosts.map((h) => [h.id, h]));
    this.selectedHost = pathResults[0] || this.selectedHost;
  }

  async scanSelectedHostPaths() {
    if (!this.selectedHost) {
      this.toast.show('Select a host first', 'warning');
      return;
    }
    if (this.isScanning) return;

    const paths = parsePaths(document.getElementById('host-scan-paths').value);
    if (!paths.length) {
      this.toast.show('Enter at least one path', 'warning');
      return;
    }

    const target = hostToScanTarget(this.selectedHost);
    const baseIp = this.selectedHost.ip;
    const options = {
      ...this._getScanOptions(),
      pathEnum: true,
      paths,
      portScan: false,
    };

    this.isScanning = true;
    this.scanStartTime = performance.now();
    const jobCount = buildScanJobs([target], options).length;
    this._setScanStatus(true, `Path enum 0 / ${jobCount}`);
    document.getElementById('btn-scan-host-paths').disabled = true;

    const previousMap = new Map(this.hostMap);

    try {
      const results = await runScan([target], options, previousMap, ({ done, total }) => {
        this._setScanStatus(true, `Path enum ${done} / ${total}`);
      });

      this._mergeHostPathResults(baseIp, results);
      this.scanDuration = performance.now() - this.scanStartTime;

      saveScanSnapshot(this.hosts, this.scanDuration);
      this._renderHostDetail();
      this._updateAllViews();
      this._updateMetrics();

      const found = results.filter((r) => r.status === 'healthy' || r.status === 'warning').length;
      this.toast.show(`${baseIp}: ${found}/${results.length} paths reachable`, 'info');
    } catch (err) {
      console.error(err);
      this.toast.show('Path enumeration failed: ' + err.message, 'warning');
    } finally {
      this.isScanning = false;
      document.getElementById('btn-scan-host-paths').disabled = false;
      this._setScanStatus(false, 'Idle');
    }
  }

  _getScanOptions() {
    const portScan = document.getElementById('check-port-scan').checked;
    const pathEnum = document.getElementById('check-path-enum').checked;
    const ports = parsePorts(document.getElementById('scan-ports').value);
    const paths = parsePaths(document.getElementById('scan-paths').value);
    return {
      http: document.getElementById('check-http').checked,
      https: document.getElementById('check-https').checked,
      dns: document.getElementById('check-dns').checked,
      portScan,
      ports: portScan ? ports : [],
      pathEnum,
      paths: pathEnum ? paths : [],
      latencyThreshold: Number(document.getElementById('latency-threshold').value) || 200,
    };
  }

  async startScan() {
    if (this.isScanning) return;

    let text = document.getElementById('scan-targets').value;
    const subnetConfig = this._getSubnetEnumConfig();
    if (subnetConfig) {
      const subnets = enumerateSubnets(
        subnetConfig.base,
        subnetConfig.octetIndex,
        subnetConfig.start,
        subnetConfig.end,
        subnetConfig.prefix
      );
      text = expandSubnetTargets(text, subnetConfig);
      this.toast.show(`Subnet enum: ${subnets.length} networks`, 'info');
    }

    const targets = parseTargets(text);

    if (!targets.length) {
      this.toast.show('Enter at least one valid target', 'warning');
      return;
    }

    const options = this._getScanOptions();
    if (options.portScan && !options.ports.length) {
      this.toast.show('Add at least one port to scan', 'warning');
      return;
    }
    if (options.pathEnum && !options.paths.length) {
      this.toast.show('Add at least one path to probe', 'warning');
      return;
    }

    const jobCount = buildScanJobs(targets, options).length;

    if (jobCount > 1024) {
      this.toast.show(`Too many checks (${jobCount}). Max 1024 per scan.`, 'warning');
      return;
    }

    if (targets.length > 512) {
      this.toast.show('Limited to 512 targets per scan', 'warning');
      targets.length = 512;
    }

    this.isScanning = true;
    this.scanStartTime = performance.now();
    this._setScanStatus(true, `Scanning 0 / ${jobCount}`);

    const btn = document.getElementById('btn-scan');
    btn.disabled = true;
    btn.textContent = 'Scanning…';

    const previousMap = new Map(this.hostMap);

    try {
      const results = await runScan(targets, options, previousMap, ({ done, total }) => {
        this._setScanStatus(true, `Scanning ${done} / ${total}`);
      });

      const alerts = detectAlerts(results, previousMap, options.latencyThreshold);
      this.toast.showAlerts(alerts);

      this.hosts = results;
      this.hostMap = new Map(results.map((h) => [h.id, h]));
      this.scanDuration = performance.now() - this.scanStartTime;

      saveScanSnapshot(results, this.scanDuration);
      this._persistSettings();
      this._updateAllViews();
      this._updateMetrics();

      const label = options.pathEnum ? 'path results' : options.portScan ? 'port results' : 'hosts';
      this.toast.show(
        `Scan complete — ${results.length} ${label} in ${(this.scanDuration / 1000).toFixed(1)}s`,
        'info'
      );
    } catch (err) {
      console.error(err);
      this.toast.show('Scan failed: ' + err.message, 'warning');
    } finally {
      this.isScanning = false;
      btn.disabled = false;
      btn.textContent = 'Start Scan';
      this._setScanStatus(false, 'Idle');
    }
  }

  startMonitoring() {
    this.stopMonitoring();
    const interval = Number(document.getElementById('monitor-interval').value) * 1000;
    this.monitorTimer = setInterval(() => {
      if (!this.isScanning) this.startScan();
    }, interval);
    this.toast.show(`Monitoring every ${interval / 1000}s`, 'info');
  }

  stopMonitoring() {
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
    document.getElementById('monitor-toggle').classList.remove('active');
    document.getElementById('monitor-interval').disabled = true;
  }

  _requestFilter() {
    if (this.hosts.length > 100) {
      this.worker.postMessage({
        type: 'filterSort',
        hosts: this.hosts,
        query: this.filterQuery,
        statusFilter: this.statusFilter,
        sortField: this.sortField,
        sortDir: this.sortDir,
      });
    } else {
      let filtered = filterHosts(this.hosts, this.filterQuery, this.statusFilter);
      filtered = sortHosts(filtered, this.sortField, this.sortDir);
      this._applyFilteredHosts(filtered);
    }
  }

  /**
   * @param {import('./utils.js').Host[]} filtered
   */
  _applyFilteredHosts(filtered) {
    this.table.setHosts(filtered);
    if (this.selectedHost) {
      this.table.setSelected(this.selectedHost.id);
    }
  }

  _updateAllViews() {
    setTimeout(() => {
      this.hosts.forEach((h) => {
        h.recentlyUpdated = false;
      });
    }, 2000);

    this.atlas.setHosts(this.hosts);
    this.heatmap.setHosts(this.hosts);
    this._requestFilter();
  }

  _updateMetrics() {
    const m = computeMetrics(this.hosts);
    document.getElementById('metric-total').textContent = String(m.total);
    document.getElementById('metric-alive').textContent = String(m.alive);
    document.getElementById('metric-offline').textContent = String(m.offline);
    document.getElementById('metric-latency').textContent =
      m.avgLatency > 0 ? `${Math.round(m.avgLatency)} ms` : '—';
    document.getElementById('metric-health').textContent = `${m.healthScore}%`;
    document.getElementById('metric-duration').textContent =
      this.scanDuration > 0 ? `${(this.scanDuration / 1000).toFixed(1)}s` : '—';

    const bar = document.getElementById('health-bar-fill');
    bar.style.width = `${m.healthScore}%`;
    bar.style.background =
      m.healthScore >= 80
        ? 'var(--healthy)'
        : m.healthScore >= 50
          ? 'var(--warning)'
          : 'var(--offline)';
  }

  /**
   * @param {boolean} scanning
   * @param {string} text
   */
  _setScanStatus(scanning, text) {
    const el = document.getElementById('scan-status');
    el.textContent = text;
    el.classList.toggle('scanning', scanning);
  }

  /**
   * @param {'atlas'|'table'|'heatmap'} view
   */
  _switchView(view) {
    document.querySelectorAll('.view-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.view === view);
    });
    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('active', v.id === `view-${view}`);
    });
  }

  /**
   * @param {'csv'|'json'} format
   */
  _export(format) {
    const data = this.table.hosts.length ? this.table.hosts : this.hosts;
    if (!data.length) {
      this.toast.show('Nothing to export', 'warning');
      return;
    }

    const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    if (format === 'csv') {
      downloadFile(hostsToCsv(data), `netatlas-${stamp}.csv`, 'text/csv');
    } else {
      downloadFile(JSON.stringify(data, null, 2), `netatlas-${stamp}.json`, 'application/json');
    }
    this.toast.show(`Exported ${data.length} hosts as ${format.toUpperCase()}`, 'info');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.netAtlas = new NetAtlasApp();
});
