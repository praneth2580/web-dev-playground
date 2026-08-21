export const DEFAULT_FILTERS = Object.freeze({
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  invert: 0,
  // Finish / advanced
  temperature: 0, // -100 cool … +100 warm
  tint: 0, // -100 green … +100 magenta
  highlights: 0, // -100 … +100
  shadows: 0, // -100 … +100
  clarity: 0, // 0 … 100
  sharpen: 0, // 0 … 100
  vignette: 0, // 0 … 100
  grain: 0, // 0 … 100
});

export function cloneFilters(filters = DEFAULT_FILTERS) {
  return { ...DEFAULT_FILTERS, ...filters };
}

export function filtersAreActive(filters) {
  return cssFiltersActive(filters) || advancedFiltersActive(filters);
}

export function cssFiltersActive(filters) {
  const f = filters || DEFAULT_FILTERS;
  return (
    f.brightness !== 100 ||
    f.contrast !== 100 ||
    f.saturation !== 100 ||
    f.hue !== 0 ||
    f.blur !== 0 ||
    f.grayscale !== 0 ||
    f.sepia !== 0 ||
    f.invert !== 0
  );
}

export function advancedFiltersActive(filters) {
  const f = filters || DEFAULT_FILTERS;
  return (
    f.temperature !== 0 ||
    f.tint !== 0 ||
    f.highlights !== 0 ||
    f.shadows !== 0 ||
    f.clarity !== 0 ||
    f.sharpen !== 0 ||
    f.vignette !== 0 ||
    f.grain !== 0
  );
}

/** CSS filter string for CanvasRenderingContext2D.filter (basic only). */
export function buildCssFilter(filters) {
  const f = { ...DEFAULT_FILTERS, ...filters };
  if (!cssFiltersActive(f)) return "none";
  return [
    `brightness(${f.brightness}%)`,
    `contrast(${f.contrast}%)`,
    `saturate(${f.saturation}%)`,
    `hue-rotate(${f.hue}deg)`,
    f.blur > 0 ? `blur(${f.blur}px)` : null,
    f.grayscale > 0 ? `grayscale(${f.grayscale}%)` : null,
    f.sepia > 0 ? `sepia(${f.sepia}%)` : null,
    f.invert > 0 ? `invert(${f.invert}%)` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Apply pixel-based finish filters in-place on a canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {object} filters
 * @param {HTMLCanvasElement} [scratch] optional same-size scratch canvas for blur/clarity
 */
export function applyAdvancedFilters(canvas, filters, scratch = null) {
  const f = { ...DEFAULT_FILTERS, ...filters };
  if (!advancedFiltersActive(f)) return;

  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  let blurData = null;
  if (f.clarity > 0 || f.sharpen > 0) {
    const sc =
      scratch && scratch.width === w && scratch.height === h
        ? scratch
        : (() => {
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            return c;
          })();
    const sctx = sc.getContext("2d");
    sctx.clearRect(0, 0, w, h);
    const radius = f.clarity > 0 ? 2.5 : 1.2;
    sctx.filter = `blur(${radius}px)`;
    sctx.drawImage(canvas, 0, 0);
    sctx.filter = "none";
    blurData = sctx.getImageData(0, 0, w, h).data;
  }

  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const cx = (w - 1) * 0.5;
  const cy = (h - 1) * 0.5;
  const maxDist = Math.sqrt(cx * cx + cy * cy) || 1;
  const tempAmt = f.temperature / 100;
  const tintAmt = f.tint / 100;
  const hiAmt = f.highlights / 100;
  const shAmt = f.shadows / 100;
  const clarityAmt = f.clarity / 100;
  const sharpenAmt = f.sharpen / 100;
  const vigAmt = f.vignette / 100;
  const grainAmt = f.grain / 100;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // Clarity + sharpen via unsharp (original + amount * (original - blur))
      if (blurData) {
        const br = blurData[i];
        const bg = blurData[i + 1];
        const bb = blurData[i + 2];
        if (clarityAmt > 0) {
          const c = clarityAmt * 1.35;
          r = r + (r - br) * c;
          g = g + (g - bg) * c;
          b = b + (b - bb) * c;
        }
        if (sharpenAmt > 0) {
          const s = sharpenAmt * 1.8;
          r = r + (r - br) * s;
          g = g + (g - bg) * s;
          b = b + (b - bb) * s;
        }
      }

      // Temperature / tint
      if (tempAmt !== 0 || tintAmt !== 0) {
        r += tempAmt * 28 - tintAmt * 10;
        g += tintAmt * 22;
        b += -tempAmt * 28 + tintAmt * 8;
      }

      // Highlights / shadows (luma-weighted)
      if (hiAmt !== 0 || shAmt !== 0) {
        const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        const hiMask = smoothstep(0.45, 1, luma);
        const shMask = 1 - smoothstep(0, 0.55, luma);
        const lift = hiMask * hiAmt * 55 + shMask * shAmt * 55;
        r += lift;
        g += lift;
        b += lift;
      }

      // Vignette
      if (vigAmt > 0) {
        const dx = (x - cx) / maxDist;
        const dy = (y - cy) / maxDist;
        const d = Math.sqrt(dx * dx + dy * dy);
        const falloff = Math.pow(clamp01(d), 1.65);
        const darken = 1 - falloff * vigAmt * 0.85;
        r *= darken;
        g *= darken;
        b *= darken;
      }

      // Film grain
      if (grainAmt > 0) {
        const n = (hash2(x, y) - 0.5) * grainAmt * 48;
        r += n;
        g += n;
        b += n;
      }

      data[i] = clampByte(r);
      data[i + 1] = clampByte(g);
      data[i + 2] = clampByte(b);
    }
  }

  ctx.putImageData(image, 0, 0);
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}

function hash2(x, y) {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

export const FILTER_PRESETS = Object.freeze({
  none: { ...DEFAULT_FILTERS },

  // Golden-hour warmth
  warm: {
    ...DEFAULT_FILTERS,
    brightness: 108,
    contrast: 108,
    saturation: 118,
    temperature: 42,
    tint: -8,
    highlights: -8,
    shadows: 18,
    clarity: 12,
    sharpen: 8,
    vignette: 18,
    grain: 6,
  },

  // Blue / teal cast
  cool: {
    ...DEFAULT_FILTERS,
    brightness: 100,
    contrast: 112,
    saturation: 108,
    temperature: -48,
    tint: 12,
    highlights: -12,
    shadows: 10,
    clarity: 18,
    sharpen: 12,
    vignette: 22,
    grain: 4,
  },

  // Moody film look
  cinematic: {
    ...DEFAULT_FILTERS,
    brightness: 94,
    contrast: 122,
    saturation: 82,
    hue: -4,
    temperature: -10,
    tint: 6,
    highlights: -22,
    shadows: 20,
    clarity: 28,
    sharpen: 10,
    vignette: 48,
    grain: 16,
  },

  // Punchy color
  vivid: {
    ...DEFAULT_FILTERS,
    brightness: 106,
    contrast: 120,
    saturation: 155,
    temperature: 8,
    tint: -4,
    highlights: -6,
    shadows: 8,
    clarity: 32,
    sharpen: 22,
    vignette: 12,
    grain: 0,
  },

  // Detail / edge emphasis
  crisp: {
    ...DEFAULT_FILTERS,
    brightness: 102,
    contrast: 114,
    saturation: 105,
    highlights: -4,
    shadows: 6,
    clarity: 48,
    sharpen: 55,
    vignette: 16,
    grain: 3,
  },

  // B&W print
  mono: {
    ...DEFAULT_FILTERS,
    brightness: 102,
    contrast: 124,
    grayscale: 100,
    highlights: -14,
    shadows: 16,
    clarity: 30,
    sharpen: 18,
    vignette: 28,
    grain: 22,
  },

  // Soft / dreamy
  soft: {
    ...DEFAULT_FILTERS,
    brightness: 110,
    contrast: 92,
    saturation: 108,
    blur: 0.8,
    temperature: 18,
    tint: -4,
    highlights: 12,
    shadows: 22,
    vignette: 20,
    grain: 8,
  },

  // Faded retro
  fade: {
    ...DEFAULT_FILTERS,
    brightness: 108,
    contrast: 88,
    saturation: 78,
    sepia: 12,
    temperature: 22,
    tint: 4,
    highlights: 18,
    shadows: 28,
    clarity: 8,
    vignette: 32,
    grain: 18,
  },
});
