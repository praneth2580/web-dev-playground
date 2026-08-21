const STAGE_W = 800;
const STAGE_H = 450;

/** @type {Map<string, { canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D }>} */
const buffers = new Map();

function createBuffer(w = STAGE_W, h = STAGE_H) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  return { canvas, ctx };
}

export function getPaintBuffer(id, w = STAGE_W, h = STAGE_H) {
  let entry = buffers.get(id);
  if (!entry) {
    entry = createBuffer(w, h);
    buffers.set(id, entry);
  } else if (entry.canvas.width !== w || entry.canvas.height !== h) {
    const next = createBuffer(w, h);
    next.ctx.drawImage(entry.canvas, 0, 0);
    buffers.set(id, next);
    entry = next;
  }
  return entry;
}

export function hasPaint(id) {
  return buffers.has(id);
}

export function clearPaint(id) {
  const entry = buffers.get(id);
  if (!entry) return;
  entry.ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
}

export function deletePaint(id) {
  buffers.delete(id);
}

export function strokePaint(id, x0, y0, x1, y1, { size = 24, erase = false, hardness = 0.65 } = {}) {
  const { ctx } = getPaintBuffer(id);
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / (size * 0.25)));
  ctx.save();
  ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const radius = size / 2;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    const alpha = erase ? 1 : 1;
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(hardness, `rgba(255,255,255,${alpha * 0.85})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function snapshotPaints(maskIds) {
  /** @type {Record<string, ImageData | null>} */
  const out = {};
  for (const id of maskIds) {
    const entry = buffers.get(id);
    if (!entry) {
      out[id] = null;
      continue;
    }
    out[id] = entry.ctx.getImageData(0, 0, entry.canvas.width, entry.canvas.height);
  }
  return out;
}

export function restorePaints(paints) {
  const keep = new Set(Object.keys(paints || {}));
  for (const id of [...buffers.keys()]) {
    if (!keep.has(id)) buffers.delete(id);
  }
  for (const [id, data] of Object.entries(paints || {})) {
    if (!data) {
      clearPaint(id);
      continue;
    }
    const entry = getPaintBuffer(id, data.width, data.height);
    entry.ctx.putImageData(data, 0, 0);
  }
}

export function getPaintCanvas(id) {
  return buffers.get(id)?.canvas ?? null;
}
