import { degToRad } from "./utils.js";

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
 * Draw source (video/image) into dest, then blend a blurred copy inside the mask.
 */
export function drawErasedFrame(ctx, source, mask, stageW, stageH) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  if (!sw || !sh) return;

  ensureBuffers(stageW, stageH);

  ctx.clearRect(0, 0, stageW, stageH);
  ctx.drawImage(source, 0, 0, stageW, stageH);
  if (!mask) return;

  const blurRadius = Math.max(4, Math.round(mask.feather * 0.6) + 12);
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
  ctx.globalAlpha = Math.min(1, Math.max(0, mask.opacity / 100));
  ctx.drawImage(blurCanvas, 0, 0);
  ctx.restore();
}

export function drawSoftMask(ctx, mask, stageW, stageH) {
  ctx.clearRect(0, 0, stageW, stageH);
  ctx.save();
  ctx.translate(mask.x, mask.y);
  ctx.rotate(degToRad(mask.rotation));

  const feather = Math.max(0, mask.feather);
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

export function hitTestMask(px, py, mask) {
  const dx = px - mask.x;
  const dy = py - mask.y;
  const rad = degToRad(-mask.rotation);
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
  const handles = getHandlePoints(mask);
  const threshold = 10;
  for (const handle of handles) {
    if (Math.hypot(px - handle.x, py - handle.y) <= threshold) return handle.id;
  }
  return null;
}

export function getHandlePoints(mask) {
  const rad = degToRad(mask.rotation);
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
