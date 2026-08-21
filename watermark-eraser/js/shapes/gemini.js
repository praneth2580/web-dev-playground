/**
 * Google Gemini / AI sparkle — four-pointed star with concave waists.
 * Path is drawn in local space centered at origin, sized to rx/ry half-extents.
 */

export function geminiSparklePath(ctx, rx, ry) {
  const ax = Math.max(1, rx);
  const ay = Math.max(1, ry);
  // Waist controls how "skinny" the mid-sides are (classic ✦ / Gemini look)
  const wx = ax * 0.22;
  const wy = ay * 0.22;

  ctx.beginPath();
  ctx.moveTo(0, -ay);
  ctx.bezierCurveTo(wx * 0.35, -wy * 1.1, wx * 1.1, -wy * 0.35, ax, 0);
  ctx.bezierCurveTo(wx * 1.1, wy * 0.35, wx * 0.35, wy * 1.1, 0, ay);
  ctx.bezierCurveTo(-wx * 0.35, wy * 1.1, -wx * 1.1, wy * 0.35, -ax, 0);
  ctx.bezierCurveTo(-wx * 1.1, -wy * 0.35, -wx * 0.35, -wy * 1.1, 0, -ay);
  ctx.closePath();
}

/** SVG path `d` for a unit sparkle scaled into width/height (viewBox -1..1). */
export function geminiSparkleSvgPath(w, h) {
  const ax = Math.max(1, w / 2);
  const ay = Math.max(1, h / 2);
  const wx = ax * 0.22;
  const wy = ay * 0.22;
  // Translate so path sits in 0..w, 0..h with center at (ax, ay)
  const t = (x, y) => `${(x + ax).toFixed(2)} ${(y + ay).toFixed(2)}`;
  return [
    `M ${t(0, -ay)}`,
    `C ${t(wx * 0.35, -wy * 1.1)} ${t(wx * 1.1, -wy * 0.35)} ${t(ax, 0)}`,
    `C ${t(wx * 1.1, wy * 0.35)} ${t(wx * 0.35, wy * 1.1)} ${t(0, ay)}`,
    `C ${t(-wx * 0.35, wy * 1.1)} ${t(-wx * 1.1, wy * 0.35)} ${t(-ax, 0)}`,
    `C ${t(-wx * 1.1, -wy * 0.35)} ${t(-wx * 0.35, -wy * 1.1)} ${t(0, -ay)}`,
    "Z",
  ].join(" ");
}

/** Local-space hit test (lx, ly relative to mask center, unrotated). */
export function hitTestGeminiLocal(lx, ly, hw, hh) {
  if (Math.abs(lx) > hw || Math.abs(ly) > hh) return false;
  // Approximate: inside if farther from axes than a diamond waist would allow
  // Use canvas path for accuracy when available
  const c = hitTestGeminiLocal._canvas || (hitTestGeminiLocal._canvas = document.createElement("canvas"));
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext("2d");
  geminiSparklePath(ctx, hw, hh);
  return ctx.isPointInPath(lx, ly);
}
