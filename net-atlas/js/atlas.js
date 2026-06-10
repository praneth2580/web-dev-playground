import { STATUS_COLORS } from './utils.js';

/**
 * Interactive SVG network topology view.
 */
export class AtlasView {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    this.container = container;
    this.hosts = [];
    this.searchQuery = '';
    this.selectedId = null;
    this.groupBySubnet = true;

    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.isPanning = false;
    this.dragNode = null;
    this._nodeDragStart = null;
    this._nodeWasDragged = false;
    this.onNodeClick = null;

    this.nodePositions = new Map();

    this._eventsBound = false;
    this._bindEvents();
    this._tick();
  }

  _build() {
    this.container.innerHTML = `
      <div class="atlas-container" id="atlas-stage">
        <svg class="atlas-svg" id="atlas-svg">
          <g id="atlas-world">
            <g id="atlas-links"></g>
            <g id="atlas-subnet-labels"></g>
            <g id="atlas-nodes"></g>
          </g>
        </svg>
        <div class="atlas-legend">
          <div class="legend-item"><span class="legend-dot healthy"></span> Healthy</div>
          <div class="legend-item"><span class="legend-dot warning"></span> Warning</div>
          <div class="legend-item"><span class="legend-dot offline"></span> Offline</div>
          <div class="legend-item"><span class="legend-dot unknown"></span> Unknown</div>
        </div>
        <div class="atlas-controls">
          <button type="button" id="atlas-zoom-in" title="Zoom in">+</button>
          <button type="button" id="atlas-zoom-out" title="Zoom out">−</button>
          <button type="button" id="atlas-fit" title="Fit view">⊡</button>
          <button type="button" id="atlas-layout" title="Auto-layout">↻</button>
        </div>
      </div>
    `;

    this.stage = this.container.querySelector('#atlas-stage');
    this.svg = this.container.querySelector('#atlas-svg');
    this.world = this.container.querySelector('#atlas-world');
    this.linksG = this.container.querySelector('#atlas-links');
    this.nodesG = this.container.querySelector('#atlas-nodes');
    this.subnetG = this.container.querySelector('#atlas-subnet-labels');

    this.container.querySelector('#atlas-zoom-in').addEventListener('click', () => this._zoomBy(1.2));
    this.container.querySelector('#atlas-zoom-out').addEventListener('click', () => this._zoomBy(0.8));
    this.container.querySelector('#atlas-fit').addEventListener('click', () => this._fitView());
    this.container.querySelector('#atlas-layout').addEventListener('click', () => {
      this.nodePositions.clear();
      this._autoLayout();
      this._renderSubnetLabels();
      this._renderLinks();
      this._renderNodes();
      this._fitView();
    });

    this._bindStageEvents();
  }

  _bindStageEvents() {
    this.stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      this._zoomBy(factor, e.offsetX, e.offsetY);
    }, { passive: false });

    this.stage.addEventListener('mousedown', (e) => {
      if (e.target.closest('.node-group')) return;
      this.isPanning = true;
      this.stage.classList.add('grabbing');
      this._panStart = { x: e.clientX - this.panX, y: e.clientY - this.panY };
    });
  }

  _bindEvents() {
    if (this._eventsBound) return;
    this._eventsBound = true;

    window.addEventListener('mousemove', (e) => {
      if (this.isPanning && this._panStart) {
        this.panX = e.clientX - this._panStart.x;
        this.panY = e.clientY - this._panStart.y;
        this._applyTransform();
      }
      if (this.dragNode) {
        if (this._nodeDragStart) {
          const dist = Math.hypot(e.clientX - this._nodeDragStart.x, e.clientY - this._nodeDragStart.y);
          if (dist > 4) this._nodeWasDragged = true;
        }
        const pt = this._clientToSvg(e.clientX, e.clientY);
        this.nodePositions.set(this.dragNode, { x: pt.x, y: pt.y });
        this._renderNodes();
        this._renderLinks();
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.dragNode && !this._nodeWasDragged) {
        this.onNodeClick?.(this.dragNode);
      }
      this.isPanning = false;
      this.dragNode = null;
      this._nodeDragStart = null;
      this._nodeWasDragged = false;
      this.stage?.classList.remove('grabbing');
    });
  }

  /**
   * @param {import('./utils.js').Host[]} hosts
   */
  setHosts(hosts) {
    const prevIds = new Set(this.hosts.map((h) => h.id));
    const changed =
      hosts.length !== this.hosts.length || hosts.some((h) => !prevIds.has(h.id));
    if (changed) this.nodePositions.clear();
    this.hosts = hosts;
    this._render();
  }

  setSearch(query) {
    this.searchQuery = query.toLowerCase();
    if (this.nodesG) this._renderNodes();
  }

  /**
   * @param {string|null} id
   */
  setSelected(id) {
    this.selectedId = id;
    if (this.nodesG) this._renderNodes();
  }

  setGroupBySubnet(value) {
    this.groupBySubnet = value;
    this.nodePositions.clear();
    this._render();
  }

  _getStageRect() {
    const el = this.stage || this.container;
    const rect = el.getBoundingClientRect();
    return {
      width: rect.width || 800,
      height: rect.height || 600,
    };
  }

  /** Minimum center-to-center distance between nodes (circle + label). */
  static MIN_NODE_SPACING = 78;

  /**
   * @param {import('./utils.js').Host[]} groupHosts
   * @param {number} cx
   * @param {number} cy
   * @returns {number} bounding radius of the laid-out cluster
   */
  _layoutCluster(groupHosts, cx, cy) {
    const n = groupHosts.length;
    const spacing = AtlasView.MIN_NODE_SPACING;
    let maxDist = 0;

    const place = (host, x, y) => {
      const importance = host.importance || 1;
      const radius = Math.min(10 + importance * 2, 16);
      this.nodePositions.set(host.id, { x: cx + x, y: cy + y, radius });
      maxDist = Math.max(maxDist, Math.hypot(x, y) + radius + 22);
    };

    if (n <= 14) {
      const ringR = Math.max(70, (n * spacing) / (2 * Math.PI));
      groupHosts.forEach((host, i) => {
        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
        place(host, Math.cos(angle) * ringR, Math.sin(angle) * ringR);
      });
      return maxDist;
    }

    if (n <= 56) {
      const perRing = 14;
      const rings = Math.ceil(n / perRing);
      let idx = 0;
      for (let ring = 0; ring < rings; ring++) {
        const inRing = Math.min(perRing, n - idx);
        const ringR = 80 + ring * spacing * 1.1;
        for (let i = 0; i < inRing; i++) {
          const angle = (i / inRing) * Math.PI * 2 - Math.PI / 2 + ring * 0.4;
          place(groupHosts[idx], Math.cos(angle) * ringR, Math.sin(angle) * ringR);
          idx++;
        }
      }
      return maxDist;
    }

    const cols = Math.ceil(Math.sqrt(n * 1.5));
    const rows = Math.ceil(n / cols);
    groupHosts.forEach((host, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = (col - (cols - 1) / 2) * spacing;
      const y = (row - (rows - 1) / 2) * spacing;
      place(host, x, y);
    });
    return maxDist;
  }

  _autoLayout() {
    if (!this.hosts.length) return;

    const subnets = new Map();
    for (const host of this.hosts) {
      const sn = this.groupBySubnet ? host.subnet : 'all';
      if (!subnets.has(sn)) subnets.set(sn, []);
      subnets.get(sn).push(host);
    }

    const rect = this._getStageRect();
    const groups = [...subnets.entries()];
    const groupCount = groups.length;

    const clusterSizes = groups.map(([, hosts]) => {
      const n = hosts.length;
      if (n <= 14) return Math.max(90, (n * AtlasView.MIN_NODE_SPACING) / (2 * Math.PI)) + 40;
      if (n <= 56) return 80 + Math.ceil(n / 14) * AtlasView.MIN_NODE_SPACING * 1.1 + 50;
      const cols = Math.ceil(Math.sqrt(n * 1.5));
      const rows = Math.ceil(n / cols);
      return Math.max(cols, rows) * AtlasView.MIN_NODE_SPACING * 0.55 + 60;
    });

    const maxCluster = Math.max(...clusterSizes, 120);
    const orbitGap = maxCluster * 2.2 + 80;
    const orbitRadius =
      groupCount <= 1 ? 0 : Math.max(orbitGap, Math.min(rect.width, rect.height) * 0.38);

    const canvasCx = rect.width / 2;
    const canvasCy = rect.height / 2;

    groups.forEach(([, groupHosts], groupIndex) => {
      const angle =
        groupCount <= 1 ? 0 : (groupIndex / groupCount) * Math.PI * 2 - Math.PI / 2;
      const gx = canvasCx + Math.cos(angle) * orbitRadius;
      const gy = canvasCy + Math.sin(angle) * orbitRadius;
      this._layoutCluster(groupHosts, gx, gy);
    });
  }

  _render() {
    if (!this.hosts.length) {
      this.container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🛰️</div>
          <h3>Network Atlas</h3>
          <p>Run a scan to map your network. Hosts will appear as interactive nodes with health status colors.</p>
        </div>
      `;
      this.svg = null;
      this.stage = null;
      return;
    }

    if (!this.stage || !this.svg) {
      this._build();
    }
    if (this.nodePositions.size === 0) this._autoLayout();
    this._renderSubnetLabels();
    this._renderLinks();
    this._renderNodes();
    this._fitView();
  }

  _renderSubnetLabels() {
    if (!this.groupBySubnet) {
      this.subnetG.innerHTML = '';
      return;
    }

    const subnets = new Map();
    for (const host of this.hosts) {
      if (!subnets.has(host.subnet)) subnets.set(host.subnet, []);
      subnets.get(host.subnet).push(host.id);
    }

    this.subnetG.innerHTML = '';
    for (const [subnet, ids] of subnets) {
      const positions = ids.map((id) => this.nodePositions.get(id)).filter(Boolean);
      if (!positions.length) continue;
      const cx = positions.reduce((s, p) => s + p.x, 0) / positions.length;
      const cy = positions.reduce((s, p) => s + p.y, 0) / positions.length - 50;

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', String(cx));
      text.setAttribute('y', String(cy));
      text.setAttribute('class', 'subnet-group-label');
      text.setAttribute('text-anchor', 'middle');
      text.textContent = subnet;
      this.subnetG.appendChild(text);
    }
  }

  _renderLinks() {
    this.linksG.innerHTML = '';
    const bySubnet = new Map();
    for (const host of this.hosts) {
      if (!bySubnet.has(host.subnet)) bySubnet.set(host.subnet, []);
      bySubnet.get(host.subnet).push(host);
    }

    for (const [, group] of bySubnet) {
      const gateway = group.find((h) => h.ip.endsWith('.1')) || group[0];
      const gwPos = this.nodePositions.get(gateway?.id);
      if (!gwPos) continue;

      for (const host of group) {
        if (host.id === gateway.id) continue;
        const pos = this.nodePositions.get(host.id);
        if (!pos) continue;

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(gwPos.x));
        line.setAttribute('y1', String(gwPos.y));
        line.setAttribute('x2', String(pos.x));
        line.setAttribute('y2', String(pos.y));
        line.setAttribute('class', 'link-line');
        if (host.status === 'offline') line.style.opacity = '0.15';
        this.linksG.appendChild(line);
      }
    }
  }

  _renderNodes() {
    this.nodesG.innerHTML = '';

    for (const host of this.hosts) {
      const pos = this.nodePositions.get(host.id);
      if (!pos) continue;

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'node-group');
      g.setAttribute('transform', `translate(${pos.x}, ${pos.y})`);
      g.dataset.id = host.id;

      if (host.status === 'healthy') g.classList.add('pulse');
      if (host.recentlyUpdated) g.classList.add('glow');
      if (host.status === 'offline') g.classList.add('fade');
      if (this.selectedId === host.id) g.classList.add('selected');

      const matchesSearch =
        !this.searchQuery ||
        host.hostname.toLowerCase().includes(this.searchQuery) ||
        host.ip.toLowerCase().includes(this.searchQuery);
      if (this.searchQuery && !matchesSearch) g.style.opacity = '0.2';

      const radius = pos.radius || 12;
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('r', String(radius));
      circle.setAttribute('class', 'node-circle');
      circle.setAttribute('fill', STATUS_COLORS[host.status] || STATUS_COLORS.unknown);
      g.appendChild(circle);

      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('y', String(radius + 16));
      label.setAttribute('class', 'node-label');
      const displayName =
        /^\d{1,3}(\.\d{1,3}){3}$/.test(host.ip)
          ? host.ip
          : host.hostname.length > 14
            ? host.hostname.slice(0, 12) + '…'
            : host.hostname;
      label.textContent = displayName;
      g.appendChild(label);

      g.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        this.dragNode = host.id;
        this.selectedId = host.id;
        this._nodeDragStart = { x: e.clientX, y: e.clientY };
        this._nodeWasDragged = false;
        this._renderNodes();
      });

      this.nodesG.appendChild(g);
    }
  }

  _zoomBy(factor, ox, oy) {
    if (!this.stage) return;
    const rect = this._getStageRect();
    const px = ox ?? rect.width / 2;
    const py = oy ?? rect.height / 2;

    this.panX = px - (px - this.panX) * factor;
    this.panY = py - (py - this.panY) * factor;
    this.zoom = Math.max(0.2, Math.min(4, this.zoom * factor));
    this._applyTransform();
  }

  _fitView() {
    if (!this.world || this.nodePositions.size === 0) {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this._applyTransform();
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const pos of this.nodePositions.values()) {
      const pad = (pos.radius || 12) + 24;
      minX = Math.min(minX, pos.x - pad);
      maxX = Math.max(maxX, pos.x + pad);
      minY = Math.min(minY, pos.y - pad);
      maxY = Math.max(maxY, pos.y + pad);
    }

    const graphW = Math.max(maxX - minX, 1);
    const graphH = Math.max(maxY - minY, 1);
    const rect = this._getStageRect();
    const padding = 56;

    const scaleX = (rect.width - padding * 2) / graphW;
    const scaleY = (rect.height - padding * 2) / graphH;
    this.zoom = Math.max(0.15, Math.min(scaleX, scaleY, 1.2));

    const graphCx = (minX + maxX) / 2;
    const graphCy = (minY + maxY) / 2;
    this.panX = rect.width / 2 - graphCx * this.zoom;
    this.panY = rect.height / 2 - graphCy * this.zoom;
    this._applyTransform();
  }

  _applyTransform() {
    if (this.world) {
      this.world.setAttribute(
        'transform',
        `translate(${this.panX}, ${this.panY}) scale(${this.zoom})`
      );
    }
  }

  /**
   * @param {number} cx
   * @param {number} cy
   */
  _clientToSvg(cx, cy) {
    if (!this.svg) return { x: 0, y: 0 };
    const rect = this.svg.getBoundingClientRect();
    const x = (cx - rect.left - this.panX) / this.zoom;
    const y = (cy - rect.top - this.panY) / this.zoom;
    return { x, y };
  }

  _tick() {
    requestAnimationFrame(() => this._tick());
  }
}
