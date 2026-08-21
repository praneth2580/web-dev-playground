import { degToRad } from "./utils.js";
import { getPaintCanvas } from "./brush-buffers.js";

let blurCanvas;
let maskCanvas;

function ensureBuffers(w, h) {
  if (!blurCanvas || blurCanvas.width !== w || blurCanvas.height !== h) {
    blurCanvas = document.createElement("canvas");
    blurCanvas.width = w;
    blurCanvas.height = h;
    maskCanvas = document.createElement("canvas");
    maskCanvas.width = w;
    maskCanvas.height = h;
  }
}

/**
 * Draw source into dest, then blend blurred copies inside each visible mask.
 * @param {CanvasRenderingContext2D} ctx
 * @param {CanvasImageSource} source
 * @param {object|object[]} masksOrSingle
 * @param {number} stageW
 * @param {number} stageH
 * @param {{ compareSplit?: number|null }} [opts]
 */
export function drawErasedFrame(ctx, source, masksOrSingle, stageW, stageH, opts = {}) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  if (!sw || !sh) return;

  ensureBuffers(stageW, stageH);

  const masks = (Array.isArray(masksOrSingle) ? masksOrSingle : [masksOrSingle]).filter(
    (m) => m && m.visible !== false,
  );

  ctx.clearRect(0, 0, stageW, stageH);
  ctx.drawImage(source, 0, 0, stageW, stageH);
  if (!masks.length) return;

  for (const mask of masks) {
    applyMaskErase(ctx, source, mask, stageW, stageH);
  }

  // Before/after: restore original on the left of the split
  if (opts.compareSplit != null && opts.compareSplit > 0) {
    const splitX = Math.round(stageW * clamp01(opts.compareSplit));
    if (splitX > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, stageH);
      ctx.clip();
      ctx.drawImage(source, 0, 0, stageW, stageH);
      ctx.restore();
    }
  }
}

function applyMaskErase(ctx, source, mask, stageW, stageH) {
  const blurRadius = Math.max(4, Math.round((mask.feather || 0) * 0.6) + 12);
  const octx = blurCanvas.getContext("2d");
  octx.clearRect(0, 0, stageW, stageH);
  octx.filter = `blur(${blurRadius}px)`;
  octx.drawImage(source, 0, 0, stageW, stageH);
  octx.filter = "none";

  const mctx = maskCanvas.getContext("2d");
  drawSoftMask(mctx, mask, stageW, stageH);

  octx.globalCompositeOperation = "destination-in";
  octx.drawImage(maskCanvas, 0, 0);
  octx.globalCompositeOperation = "source-over";

  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, (mask.opacity ?? 100) / 100));
  ctx.drawImage(blurCanvas, 0, 0);
  ctx.restore();
}

export function drawSoftMask(ctx, mask, stageW, stageH) {
  ctx.clearRect(0, 0, stageW, stageH);

  if (mask.shape === "brush") {
    const paint = getPaintCanvas(mask.id);
    if (!paint) return;
    ctx.save();
    const feather = Math.max(0, mask.feather || 0);
    if (feather > 0) {
      ctx.filter = `blur(${feather * 0.35}px)`;
    }
    ctx.drawImage(paint, 0, 0, stageW, stageH);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(mask.x, mask.y);
  ctx.rotate(degToRad(mask.rotation || 0));

  const feather = Math.max(0, mask.feather || 0);
  const hw = mask.w / 2;
  const hh = mask.h / 2;

  if (mask.shape === "rect") {
    roundRectPath(ctx, -hw, -hh, mask.w, mask.h, Math.min(12, hw, hh));
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, hw), Math.max(1, hh), 0, 0, Math.PI * 2);
  }

  ctx.fillStyle = "#fff";
  if (feather > 0) {
    ctx.shadowColor = "#fff";
    ctx.shadowBlur = feather;
    ctx.fill();
    ctx.fill();
  } else {
    ctx.fill();
  }
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

export function hitTestMask(px, py, mask) {
  if (!mask || mask.visible === false) return false;

  if (mask.shape === "brush") {
    const paint = getPaintCanvas(mask.id);
    if (!paint) return false;
    const ctx = paint.getContext("2d", { willReadFrequently: true });
    const x = Math.round(px);
    const y = Math.round(py);
    const r = 6;
    const x0 = Math.max(0, x - r);
    const y0 = Math.max(0, y - r);
    const x1 = Math.min(paint.width - 1, x + r);
    const y1 = Math.min(paint.height - 1, y + r);
    if (x1 < x0 || y1 < y0) return false;
    const data = ctx.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 20) return true;
    }
    return false;
  }

  const dx = px - mask.x;
  const dy = py - mask.y;
  const rad = degToRad(-(mask.rotation || 0));
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  const hw = mask.w / 2;
  const hh = mask.h / 2;

  if (mask.shape === "rect") {
    return Math.abs(lx) <= hw && Math.abs(ly) <= hh;
  }
  return (lx * lx) / (hw * hw) + (ly * ly) / (hh * hh) <= 1;
}

export function hitTestHandle(px, py, mask) {
  if (!mask || mask.shape === "brush") return null;
  const handles = getHandlePoints(mask);
  const threshold = 10;
  for (const handle of handles) {
    if (Math.hypot(px - handle.x, py - handle.y) <= threshold) return handle.id;
  }
  return null;
}

export function getHandlePoints(mask) {
  const rad = degToRad(mask.rotation || 0);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = mask.w / 2;
  const hh = mask.h / 2;

  return [
    { id: "n", lx: 0, ly: -hh },
    { id: "s", lx: 0, ly: hh },
    { id: "w", lx: -hw, ly: 0 },
    { id: "e", lx: hw, ly: 0 },
    { id: "rotate", lx: 0, ly: -hh - 28 },
  ].map(({ id, lx, ly }) => ({
    id,
    x: mask.x + lx * cos - ly * sin,
    y: mask.y + lx * sin + ly * cos,
  }));
}

/** Hit-test all masks from top (last) to bottom; returns mask id or null. */
export function hitTestMasks(px, py, masks) {
  for (let i = masks.length - 1; i >= 0; i--) {
    if (hitTestMask(px, py, masks[i])) return masks[i].id;
  }
  return null;
}
