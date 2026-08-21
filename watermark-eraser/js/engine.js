import {
  getState,
  setState,
  updateMask,
  updateFilters,
  resetFilters,
  applyFilterPreset,
  setFilterScope,
  pushHistory,
  undo,
  redo,
  resetMask,
  subscribe,
  getActiveMask,
  setActiveMask,
  addMask,
  removeMask,
  clearActiveBrush,
} from "./state.js";
import { clamp, formatTimecode, formatDurationLabel, downloadBlob, degToRad } from "./utils.js";
import { drawErasedFrame, hitTestHandle, hitTestMasks } from "./erase.js";
import { strokePaint, getPaintCanvas, getPaintBuffer, snapshotPaints, restorePaints, deletePaint } from "./brush-buffers.js";
import { geminiSparklePath, geminiSparkleSvgPath } from "./shapes/gemini.js";
import { filtersAreActive } from "./filters.js";
import { ACTIVE, IDLE } from "./components/tools-panel.js";

/** Preview / edit stage size — matches loaded media aspect ratio. */
let stageW = 800;
let stageH = 450;

/** Cap preview long-edge so huge 4K files stay interactive; export still uses native size. */
const MAX_PREVIEW_EDGE = 1920;
const ZOOM_STEPS = [0.25, 0.35, 0.5, 0.75, 1, 1.25, 1.5, 2];

function evenDim(n) {
  const v = Math.max(2, Math.round(n));
  return v % 2 === 0 ? v : v - 1;
}

/** Stage size preserving aspect ratio of source media. */
function computeStageSize(mw, mh) {
  if (!mw || !mh) return { w: 800, h: 450 };
  let w = mw;
  let h = mh;
  const long = Math.max(w, h);
  if (long > MAX_PREVIEW_EDGE) {
    const s = MAX_PREVIEW_EDGE / long;
    w *= s;
    h *= s;
  }
  return { w: evenDim(w), h: evenDim(h) };
}

function applyCanvasSize(w, h) {
  if (els.canvas) {
    els.canvas.width = w;
    els.canvas.height = h;
  }
  if (els.stage) {
    els.stage.style.width = `${w}px`;
    els.stage.style.height = `${h}px`;
  }
}

function defaultCornerGemini(w, h) {
  const size = Math.max(36, Math.round(Math.min(w, h) * 0.07));
  const inset = Math.max(8, Math.round(Math.min(w, h) * 0.025));
  return {
    shape: "gemini",
    name: "Gemini sparkle",
    x: w - size * 0.75 - inset,
    y: h - size * 0.75 - inset,
    w: size,
    h: size,
    rotation: 0,
    feather: 10,
    opacity: 100,
    lockedAspect: true,
    locked: false,
    visible: true,
  };
}

/**
 * Resize edit stage to match media aspect ratio.
 * @param {number} mw
 * @param {number} mh
 * @param {{ resetMasks?: boolean }} [opts]
 */
function resizeStageToMedia(mw, mh, { resetMasks = true } = {}) {
  const { w, h } = computeStageSize(mw, mh);
  stageW = w;
  stageH = h;
  applyCanvasSize(w, h);

  if (resetMasks) {
    const prev = getState().masks || [];
    for (const m of prev) deletePaint(m.id);
    setState(
      {
        masks: [],
        activeMaskId: null,
        history: [],
        future: [],
        eraseApplied: false,
        tool: "gemini",
      },
      { silent: true },
    );
    addMask(defaultCornerGemini(w, h), { recordHistory: false });
  }
}

function scaleMaskCoords(mask, sx, sy) {
  return {
    ...mask,
    x: mask.x * sx,
    y: mask.y * sy,
    w: mask.w * sx,
    h: mask.h * sy,
    feather: Math.max(0, mask.feather * Math.min(sx, sy)),
  };
}

/** Scale brush paint buffers in-place to a new size (for full-res export). */
function scalePaintBuffersTo(masks, toW, toH) {
  for (const mask of masks) {
    if (mask.shape !== "brush") continue;
    const src = getPaintCanvas(mask.id);
    if (!src) {
      getPaintBuffer(mask.id, toW, toH);
      continue;
    }
    const tmp = document.createElement("canvas");
    tmp.width = toW;
    tmp.height = toH;
    tmp.getContext("2d").drawImage(src, 0, 0, src.width, src.height, 0, 0, toW, toH);
    const buf = getPaintBuffer(mask.id, toW, toH);
    buf.ctx.clearRect(0, 0, toW, toH);
    buf.ctx.drawImage(tmp, 0, 0);
  }
}

function nativeOutputSize(media, videoEl, imageEl) {
  let w = media.width;
  let h = media.height;
  if (media.type === "video" && videoEl?.videoWidth) {
    w = videoEl.videoWidth;
    h = videoEl.videoHeight;
  } else if (media.type === "image" && imageEl?.naturalWidth) {
    w = imageEl.naturalWidth;
    h = imageEl.naturalHeight;
  }
  return { w: evenDim(w), h: evenDim(h) };
}

let els = {};
let drag = null;
let creating = null;
let brushDrawing = false;
let lastBrushPt = null;
let compareDragging = false;
let lastFrameTime = 0;
let lastOverlayKey = "";
let cursorDirty = false;
let compareHold = false;
let compareBeforeHold = false;
let brushOverlayDirty = true;

export function initEngine(root = document) {
  cacheElements(root);
  bindGlobalActions(root);
  bindTools();
  bindProperties();
  bindPreviewInteraction();
  bindTransport();
  bindFileInput();
  bindPresets(root);
  bindCompareDivider();
  bindFilterPresets(root);
  subscribe(syncUI);
  loadDemoMedia();
  syncUI(getState());
  fitStageToView();
  window.addEventListener("resize", onViewportResize);
  startRenderLoop();
}

function cacheElements(root) {
  els = {
    stage: root.querySelector("#preview-stage"),
    canvas: root.querySelector("#preview-canvas"),
    video: root.querySelector("#media-video"),
    image: root.querySelector("#media-image"),
    maskOverlay: root.querySelector("#mask-overlay"),
    brushCursor: root.querySelector("#brush-cursor"),
    compareDivider: root.querySelector("#compare-divider"),
    compareBtn: root.querySelector("#compare-btn"),
    cursorCoords: root.querySelector("#cursor-coords"),
    cursorX: root.querySelector("#cursor-x"),
    cursorY: root.querySelector("#cursor-y"),
    fileInput: root.querySelector("#file-input"),
    mediaName: root.querySelector("#media-name"),
    mediaIcon: root.querySelector("#media-icon"),
    mediaRes: root.querySelector("#media-resolution"),
    mediaFps: root.querySelector("#media-fps"),
    zoomLabel: root.querySelector("#zoom-label"),
    playIcon: root.querySelector("#play-icon"),
    timecodeCurrent: root.querySelector("#timecode-current"),
    timecodeDuration: root.querySelector("#timecode-duration"),
    timelineScrub: root.querySelector("#timeline-scrub"),
    timelineProgress: root.querySelector("#timeline-progress"),
    playhead: root.querySelector("#playhead"),
    timelineMarkers: root.querySelector("#timeline-markers"),
    eraseStatus: root.querySelector("#erase-status"),
    projectName: root.querySelector("#project-name"),
    toolsPanel: root.querySelector("#tools-panel"),
    maskList: root.querySelector("#mask-list"),
    shapeFields: root.querySelector("#shape-fields"),
    brushFields: root.querySelector("#brush-fields"),
    exportProgress: root.querySelector("#export-progress"),
    exportProgressBar: root.querySelector("#export-progress-bar"),
    exportProgressLabel: root.querySelector("#export-progress-label"),
    exportProgressTitle: root.querySelector("#export-progress-title"),
    exportBtn: root.querySelector("#export-btn"),
    exportBtnLabel: root.querySelector("#export-btn-label"),
    exportHint: root.querySelector("#export-hint"),
  };
  els.canvas.width = stageW;
  els.canvas.height = stageH;
  els.ctx = els.canvas.getContext("2d");
}

function bindGlobalActions(root) {
  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    switch (btn.dataset.action) {
      case "undo":
        undo();
        break;
      case "redo":
        redo();
        break;
      case "reset":
        resetMask();
        break;
      case "open-file":
        els.fileInput?.click();
        break;
      case "toggle-play":
        togglePlay();
        break;
      case "skip-prev":
        seekTo(0);
        break;
      case "skip-next":
        seekTo(getState().media.duration);
        break;
      case "apply-erase":
        setState({ eraseApplied: true });
        break;
      case "export":
        if (!getState().exporting) exportResult();
        break;
      case "zoom-cycle":
        cycleZoom();
        break;
      case "toggle-aspect":
        updateMask({ lockedAspect: !getActiveMask()?.lockedAspect });
        break;
      case "toggle-mask-lock": {
        const active = getActiveMask();
        if (active) updateMask({ locked: !active.locked }, { recordHistory: true });
        break;
      }
      case "toggle-mask-overlay":
        setState({ showMaskOverlay: !getState().showMaskOverlay });
        break;
      case "toggle-props":
        document.body.classList.toggle("props-open");
        break;
      case "close-props":
        document.body.classList.remove("props-open");
        break;
      case "toggle-compare":
        setState({
          compareMode: !getState().compareMode,
          eraseApplied: true,
        });
        break;
      case "add-mask":
        addMask({ shape: "ellipse", x: stageW / 2, y: stageH / 2, w: 220, h: 140, rotation: 0 });
        setState({ tool: "ellipse", eraseApplied: true });
        break;
      case "add-brush-mask":
        addBrushMask();
        break;
      case "clear-brush":
        clearActiveBrush();
        break;
      case "reset-filters":
        resetFilters();
        break;
      case "filter-scope":
        setFilterScope(btn.dataset.scope);
        break;
      case "select-mask":
        setActiveMask(btn.dataset.maskId);
        break;
      case "toggle-mask-vis": {
        e.stopPropagation();
        const id = btn.dataset.maskId;
        const mask = getState().masks.find((m) => m.id === id);
        if (mask) updateMask({ visible: !mask.visible }, { id, recordHistory: true });
        break;
      }
      case "delete-mask": {
        e.stopPropagation();
        removeMask(btn.dataset.maskId);
        break;
      }
      case "toggle-accordion": {
        const panel = btn.dataset.panel;
        setState({
          panels: { ...getState().panels, [panel]: !getState().panels[panel] },
        });
        break;
      }
      default:
        break;
    }
  });

  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if ((e.metaKey || e.ctrlKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
      e.preventDefault();
      redo();
    } else if (e.key === " " && !e.target.matches("input, textarea, select")) {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "c" || e.key === "C") {
      if (e.target.matches("input, textarea, select")) return;
      if (!compareHold) {
        compareHold = true;
        compareBeforeHold = getState().compareMode;
        setState({ compareMode: true, eraseApplied: true });
      }
    } else if (e.key === "[" || e.key === "]") {
      if (e.target.matches("input, textarea, select")) return;
      e.preventDefault();
      const delta = e.key === "]" ? 4 : -4;
      setState({ brushSize: clamp(getState().brushSize + delta, 4, 120) });
    } else if (e.key === "b" || e.key === "B") {
      if (!e.target.matches("input, textarea, select")) setState({ tool: "brush" });
    } else if (e.key === "e" || e.key === "E") {
      if (!e.target.matches("input, textarea, select") && !e.metaKey && !e.ctrlKey) {
        setState({ tool: "eraser" });
      }
    } else if (e.key === "v" || e.key === "V") {
      if (!e.target.matches("input, textarea, select")) setState({ tool: "select" });
    } else if (e.key === "Escape") {
      document.body.classList.remove("props-open");
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "c" || e.key === "C") {
      if (compareHold) {
        compareHold = false;
        setState({ compareMode: compareBeforeHold });
      }
    }
  });
}

function addBrushMask() {
  const mask = addMask({
    shape: "brush",
    name: `Brush ${getState().masks.filter((m) => m.shape === "brush").length + 1}`,
    x: stageW / 2,
    y: stageH / 2,
    w: stageW,
    h: stageH,
    rotation: 0,
    feather: 12,
  });
  getPaintBuffer(mask.id, stageW, stageH);
  setState({ tool: "brush", eraseApplied: true });
}

function bindTools() {
  els.toolsPanel?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tool]");
    if (!btn) return;
    const tool = btn.dataset.tool;
    if (tool === "rect" || tool === "ellipse" || tool === "gemini") {
      const active = getActiveMask();
      if (active?.shape === "brush") {
        addMask({
          shape: tool,
          x: tool === "gemini" ? stageW - 48 : stageW / 2,
          y: tool === "gemini" ? stageH - 48 : stageH / 2,
          w: tool === "gemini" ? 56 : 220,
          h: tool === "gemini" ? 56 : 140,
          rotation: 0,
          lockedAspect: tool === "gemini",
        });
      } else if (tool === "gemini") {
        updateMask(
          { shape: "gemini", w: 56, h: 56, rotation: 0, lockedAspect: true },
          { recordHistory: true },
        );
      } else {
        updateMask({ shape: tool }, { recordHistory: true });
      }
    }
    if (tool === "brush" || tool === "eraser") {
      const active = getActiveMask();
      if (!active || active.shape !== "brush") addBrushMask();
    }
    setState({ tool });
  });
}

function bindProperties() {
  const panel = document.querySelector("#properties-panel");
  if (!panel) return;

  panel.addEventListener("input", onPropField);
  panel.addEventListener("change", onPropField);
  panel.addEventListener("pointerdown", (e) => {
    if (e.target.dataset.filterField) pushHistory();
  });

  function onPropField(e) {
    if (e.target.id === "export-format") {
      setState({ exportFormat: e.target.value });
      return;
    }
    if (e.target.id === "export-res") {
      setState({ exportRes: e.target.value });
      return;
    }

    const filterField = e.target.dataset.filterField;
    if (filterField) {
      let value = Number(e.target.value);
      if (Number.isNaN(value)) return;
      updateFilters({ [filterField]: value }, { silent: e.type === "input" });
      syncFilterDisplays(getState());
      return;
    }

    const field = e.target.dataset.maskField;
    if (!field) return;
    let value = Number(e.target.value);
    if (Number.isNaN(value)) return;

    if (field === "brushSize") {
      setState({ brushSize: clamp(value, 4, 120) });
      return;
    }

    if (field === "w" || field === "h") value = Math.max(10, value);

    const mask = getActiveMask();
    if (!mask) return;
    if (mask.locked && ["x", "y", "w", "h", "rotation"].includes(field)) return;
    if (mask.lockedAspect && (field === "w" || field === "h")) {
      const aspect = mask.w / mask.h;
      if (field === "w") updateMask({ w: value, h: Math.max(10, value / aspect) });
      else updateMask({ h: value, w: Math.max(10, value * aspect) });
      return;
    }
    updateMask({ [field]: value });
  }

  ["mask-x", "mask-y", "mask-w", "mask-h"].forEach((id) => {
    document.getElementById(id)?.addEventListener("focus", () => pushHistory());
  });
}

function bindPresets(root) {
  root.addEventListener("click", (e) => {
    const preset = e.target.closest("[data-preset]");
    if (!preset) return;
    const type = preset.dataset.preset;
    const active = getActiveMask();
    pushHistory();

    if (type === "gemini" || type === "gemini-corner") {
      const corner = type === "gemini-corner";
      const size = corner ? 48 : 64;
      const patch = {
        shape: "gemini",
        w: size,
        h: size,
        rotation: 0,
        feather: 10,
        lockedAspect: true,
        x: corner ? stageW - size * 0.75 - 12 : stageW / 2,
        y: corner ? stageH - size * 0.75 - 12 : stageH / 2,
        name: corner ? "Gemini corner" : "Gemini sparkle",
      };
      if (active?.shape === "brush") {
        addMask(patch, { recordHistory: false });
      } else {
        updateMask(patch);
      }
      setState({ tool: "gemini", eraseApplied: true });
      return;
    }

    if (active?.shape === "brush" && type !== "center") {
      addMask(
        {
          shape: type === "rect" ? "rect" : "ellipse",
          w: type === "rect" ? 280 : 300,
          h: type === "rect" ? 160 : 200,
          rotation: type === "rect" ? 0 : 15,
          x: stageW / 2,
          y: stageH / 2,
        },
        { recordHistory: false },
      );
      setState({ tool: type === "rect" ? "rect" : "ellipse" });
      return;
    }
    if (type === "ellipse") updateMask({ shape: "ellipse", w: 300, h: 200 });
    if (type === "rect") updateMask({ shape: "rect", w: 280, h: 160, rotation: 0 });
    if (type === "center") updateMask({ x: stageW / 2, y: stageH / 2 });
    if (type === "ellipse" || type === "rect") setState({ tool: type });
  });
}

function bindFileInput() {
  els.fileInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadFile(file);
    e.target.value = "";
  });
}

function bindTransport() {
  els.timelineScrub?.addEventListener("pointerdown", (e) => {
    scrubTimeline(e);
    const move = (ev) => scrubTimeline(ev);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
}

function bindFilterPresets(root) {
  root.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-filter-preset]");
    if (!btn) return;
    applyFilterPreset(btn.dataset.filterPreset);
  });
}

function scrubTimeline(e) {
  const rect = els.timelineScrub.getBoundingClientRect();
  const t = clamp((e.clientX - rect.left) / rect.width, 0, 1);
  seekTo(t * getState().media.duration);
}

function bindCompareDivider() {
  els.compareDivider?.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    compareDragging = true;
    els.compareDivider.setPointerCapture(e.pointerId);
  });
  els.compareDivider?.addEventListener("pointermove", (e) => {
    if (!compareDragging) return;
    const pt = stagePoint(e);
    setState({ compareSplit: clamp(pt.x / stageW, 0.05, 0.95) }, { silent: true });
    syncCompareDivider(getState());
  });
  els.compareDivider?.addEventListener("pointerup", () => {
    compareDragging = false;
    setState({ ...getState() });
  });
}

function bindPreviewInteraction() {
  const stage = els.stage;
  if (!stage) return;
  stage.addEventListener("pointerdown", onPointerDown);
  stage.addEventListener("pointermove", onPointerMove);
  stage.addEventListener("pointerup", onPointerUp);
  stage.addEventListener("pointercancel", onPointerUp);
  stage.addEventListener("lostpointercapture", onPointerUp);
  stage.addEventListener("pointerleave", () => {
    if (drag || creating || brushDrawing) return;
    setState({ cursor: { ...getState().cursor, visible: false } }, { silent: true });
    cursorDirty = true;
    hideBrushCursor();
  });
  stage.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && getState().tool !== "zoom") return;
      e.preventDefault();
      nudgeZoom(e.deltaY > 0 ? -1 : 1);
    },
    { passive: false },
  );
}

function stagePoint(e) {
  const rect = els.stage.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: 0, y: 0 };
  return {
    x: ((e.clientX - rect.left) / rect.width) * stageW,
    y: ((e.clientY - rect.top) / rect.height) * stageH,
  };
}

function beginDrag(mode, pt, mask) {
  pushHistory();
  drag = {
    mode,
    startX: pt.x,
    startY: pt.y,
    origin: { ...mask },
    maskId: mask.id,
  };
}

function onPointerDown(e) {
  if (e.target.closest("#compare-divider")) return;
  e.preventDefault();

  const { tool, masks } = getState();
  const mask = getActiveMask();
  const pt = stagePoint(e);
  setState({ cursor: { x: Math.round(pt.x), y: Math.round(pt.y), visible: true } }, { silent: true });
  cursorDirty = true;

  if (tool === "zoom") {
    nudgeZoom(e.shiftKey ? -1 : 1);
    return;
  }

  if (tool === "brush" || tool === "eraser") {
    ensureBrushTarget();
    pushHistory();
    brushDrawing = true;
    lastBrushPt = pt;
    paintBrush(pt, pt, tool === "eraser");
    els.stage.setPointerCapture(e.pointerId);
    return;
  }

  // Handles first — works even when a shape tool is still selected
  if (mask && mask.shape !== "brush" && !mask.locked) {
    const handle = hitTestHandle(pt.x, pt.y, mask, handleThreshold());
    if (handle) {
      beginDrag(handle, pt, mask);
      els.stage.setPointerCapture(e.pointerId);
      return;
    }
  }

  // Clicking an existing shape mask selects + moves it (don't recreate)
  const hitId = hitTestMasks(pt.x, pt.y, masks);
  if (hitId) {
    setActiveMask(hitId);
    const hit = getState().masks.find((m) => m.id === hitId);
    if (hit && hit.shape !== "brush" && !hit.locked) {
      beginDrag("move", pt, hit);
      els.stage.setPointerCapture(e.pointerId);
    }
    return;
  }

  // Empty canvas + shape tool → draw a new mask
  if (tool === "rect" || tool === "ellipse" || tool === "gemini") {
    pushHistory();
    const defaults =
      tool === "gemini"
        ? { shape: "gemini", x: pt.x, y: pt.y, w: 24, h: 24, rotation: 0, lockedAspect: true }
        : { shape: tool, x: pt.x, y: pt.y, w: 10, h: 10, rotation: 0 };
    if (!mask || mask.shape === "brush") {
      addMask(defaults, { recordHistory: false });
    } else {
      updateMask(defaults);
    }
    creating = { startX: pt.x, startY: pt.y };
    els.stage.setPointerCapture(e.pointerId);
  }
}

function ensureBrushTarget() {
  const active = getActiveMask();
  if (!active || active.shape !== "brush") {
    addBrushMask();
  } else {
    getPaintBuffer(active.id, stageW, stageH);
  }
}

function onPointerMove(e) {
  const pt = stagePoint(e);
  setState({ cursor: { x: Math.round(pt.x), y: Math.round(pt.y), visible: true } }, { silent: true });
  cursorDirty = true;
  updateBrushCursor(pt);

  if (brushDrawing) {
    const prev = lastBrushPt || pt;
    paintBrush(prev, pt, getState().tool === "eraser");
    lastBrushPt = pt;
    return;
  }

  if (creating) {
    const w = Math.max(10, Math.abs(pt.x - creating.startX) * 2);
    const h = Math.max(10, Math.abs(pt.y - creating.startY) * 2);
    const cx = (pt.x + creating.startX) / 2;
    const cy = (pt.y + creating.startY) / 2;
    const mask = getActiveMask();
    if (mask?.lockedAspect) {
      const size = Math.max(w, h);
      updateMask({ x: cx, y: cy, w: size, h: size }, { silent: true });
    } else {
      updateMask({ x: cx, y: cy, w, h }, { silent: true });
    }
    syncMaskFields(getState());
    return;
  }

  if (!drag) return;

  const dx = pt.x - drag.startX;
  const dy = pt.y - drag.startY;
  const o = drag.origin;
  const opts = { silent: true, id: drag.maskId };

  if (drag.mode === "move") {
    updateMask(
      {
        x: clamp(o.x + dx, 0, stageW),
        y: clamp(o.y + dy, 0, stageH),
      },
      opts,
    );
    syncMaskFields(getState());
    return;
  }

  if (drag.mode === "rotate") {
    const angle = (Math.atan2(pt.y - o.y, pt.x - o.x) * 180) / Math.PI + 90;
    updateMask({ rotation: Math.round(angle) }, opts);
    syncMaskFields(getState());
    return;
  }

  const rad = degToRad(-(o.rotation || 0));
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  let w = o.w;
  let h = o.h;
  if (drag.mode === "e") w = Math.max(10, o.w + lx * 2);
  if (drag.mode === "w") w = Math.max(10, o.w - lx * 2);
  if (drag.mode === "s") h = Math.max(10, o.h + ly * 2);
  if (drag.mode === "n") h = Math.max(10, o.h - ly * 2);
  if (o.lockedAspect) {
    const aspect = o.w / Math.max(1, o.h);
    if (drag.mode === "e" || drag.mode === "w") h = Math.max(10, w / aspect);
    else w = Math.max(10, h * aspect);
  }
  updateMask({ w, h }, opts);
  syncMaskFields(getState());
}

function onPointerUp() {
  if (!drag && !creating && !brushDrawing) return;
  notifyAfterInteraction();
  drag = null;
  creating = null;
  brushDrawing = false;
  lastBrushPt = null;
}

function notifyAfterInteraction() {
  setState({ ...getState() });
}

function syncMaskFields(state) {
  const mask = state.masks.find((m) => m.id === state.activeMaskId) || state.masks[0];
  if (!mask) return;
  syncField("mask-x", Math.round(mask.x));
  syncField("mask-y", Math.round(mask.y));
  syncField("mask-w", Math.round(mask.w));
  syncField("mask-h", Math.round(mask.h));
  syncField("mask-rotation", Math.round(mask.rotation));
  const rotDisp = document.getElementById("mask-rotation-display");
  if (rotDisp) rotDisp.textContent = `${Math.round(mask.rotation)}°`;
}

function paintBrush(from, to, erase) {
  const mask = getActiveMask();
  if (!mask || mask.shape !== "brush") return;
  strokePaint(mask.id, from.x, from.y, to.x, to.y, {
    size: getState().brushSize,
    erase,
  });
  setState({ eraseApplied: true }, { silent: true });
  brushOverlayDirty = true;
  lastOverlayKey = "";
}

function updateBrushCursor(pt) {
  const { tool, brushSize } = getState();
  if (!els.brushCursor) return;
  if (tool !== "brush" && tool !== "eraser") {
    hideBrushCursor();
    return;
  }
  els.brushCursor.classList.remove("hidden");
  const size = brushSize;
  els.brushCursor.style.width = `${size}px`;
  els.brushCursor.style.height = `${size}px`;
  els.brushCursor.style.left = `${pt.x - size / 2}px`;
  els.brushCursor.style.top = `${pt.y - size / 2}px`;
  els.brushCursor.style.borderColor = tool === "eraser" ? "#ef4444" : "#a78bfa";
}

function hideBrushCursor() {
  els.brushCursor?.classList.add("hidden");
}

function handleThreshold() {
  return window.matchMedia("(pointer: coarse)").matches ? 26 : 14;
}

function isCompactLayout() {
  return window.matchMedia("(max-width: 1023px)").matches;
}

let resizeTimer = 0;
function onViewportResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (isCompactLayout()) fitStageToView();
  }, 120);
}

function fitStageToView() {
  const wrap = document.getElementById("preview-stage-wrap");
  if (!wrap) return;
  const pad = isCompactLayout() ? 12 : 24;
  const availW = Math.max(100, wrap.clientWidth - pad);
  const availH = Math.max(100, wrap.clientHeight - pad);
  const scale = Math.min(availW / stageW, availH / stageH, 2);
  const zoom = Math.max(0.2, Math.round(scale * 100) / 100);
  setState({ zoom });
}

function cycleZoom() {
  if (isCompactLayout()) {
    fitStageToView();
    return;
  }
  const { zoom } = getState();
  const idx = ZOOM_STEPS.findIndex((z) => Math.abs(z - zoom) < 0.01);
  setState({ zoom: ZOOM_STEPS[(Math.max(idx, 0) + 1) % ZOOM_STEPS.length] });
}

function nudgeZoom(dir) {
  const { zoom } = getState();
  let idx = ZOOM_STEPS.findIndex((z) => Math.abs(z - zoom) < 0.01);
  if (idx < 0) idx = 2;
  setState({ zoom: ZOOM_STEPS[clamp(idx + dir, 0, ZOOM_STEPS.length - 1)] });
}

async function loadDemoMedia() {
  const demo = createDemoBitmap(stageW, stageH);
  els.image.src = demo;
  els.image.classList.remove("hidden");
  els.video.classList.add("hidden");
  await els.image.decode().catch(() => {});
  setState({
    media: {
      name: "demo_city.png",
      type: "image",
      url: demo,
      width: stageW,
      height: stageH,
      fps: 24,
      duration: 90,
    },
  });
  requestAnimationFrame(() => fitStageToView());
}

function createDemoBitmap(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#0f172a");
  g.addColorStop(0.45, "#4c1d95");
  g.addColorStop(1, "#0e7490");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 40; i++) {
    const x = (i * 97) % w;
    const bh = 40 + ((i * 53) % 180);
    ctx.fillStyle = `rgba(15, 23, 42, ${0.35 + (i % 5) * 0.08})`;
    ctx.fillRect(x, h - bh - 40, 18 + (i % 3) * 8, bh);
  }

  ctx.fillStyle = "rgba(250, 250, 250, 0.85)";
  ctx.font = "bold 28px Geist, sans-serif";
  ctx.fillText("DEMO WATERMARK", w - 320, 60);
  ctx.font = "14px Geist, sans-serif";
  ctx.fillStyle = "rgba(250, 250, 250, 0.55)";
  ctx.fillText("MaskEdit Pro", w - 200, 84);

  // Gemini-style sparkle watermark (bottom-right)
  const sparkleSize = 22;
  const sx = w - 28;
  const sy = h - 28;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.shadowColor = "rgba(255,255,255,0.55)";
  ctx.shadowBlur = 8;
  geminiSparklePath(ctx, sparkleSize, sparkleSize);
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.fill();
  ctx.restore();

  return c.toDataURL("image/png");
}

async function loadFile(file) {
  const url = URL.createObjectURL(file);
  const isVideo = file.type.startsWith("video/");

  if (isVideo) {
    els.image.classList.add("hidden");
    els.video.classList.remove("hidden");
    els.video.src = url;
    await new Promise((resolve, reject) => {
      els.video.onloadedmetadata = resolve;
      els.video.onerror = reject;
    });
    const mw = els.video.videoWidth || 800;
    const mh = els.video.videoHeight || 450;
    resizeStageToMedia(mw, mh, { resetMasks: true });
    setState({
      playing: false,
      playhead: 0,
      eraseApplied: false,
      media: {
        name: file.name,
        type: "video",
        url,
        width: mw,
        height: mh,
        fps: 24,
        duration: els.video.duration || 1,
      },
      projectName: file.name.replace(/\.[^.]+$/, ""),
      exportFormat: "webm",
    });
  } else {
    els.video.pause();
    els.video.classList.add("hidden");
    els.image.classList.remove("hidden");
    els.image.src = url;
    await els.image.decode().catch(() => {});
    const mw = els.image.naturalWidth || 800;
    const mh = els.image.naturalHeight || 450;
    resizeStageToMedia(mw, mh, { resetMasks: true });
    setState({
      playing: false,
      playhead: 0,
      eraseApplied: false,
      media: {
        name: file.name,
        type: "image",
        url,
        width: mw,
        height: mh,
        fps: 24,
        duration: 90,
      },
      projectName: file.name.replace(/\.[^.]+$/, ""),
      exportFormat: "png",
    });
  }
  requestAnimationFrame(() => fitStageToView());
}

function togglePlay() {
  const { media, playing } = getState();
  if (media.type === "video") {
    if (playing) {
      els.video.pause();
      setState({ playing: false });
    } else {
      els.video.play();
      setState({ playing: true });
    }
    return;
  }
  setState({ playing: !playing });
}

function seekTo(seconds) {
  const { media } = getState();
  const t = clamp(seconds, 0, media.duration || 0);
  if (media.type === "video") els.video.currentTime = t;
  setState({ playhead: t });
}

function startRenderLoop() {
  const tick = (now) => {
    requestAnimationFrame(tick);
    try {
      const state = getState();
      if (state.playing) {
        if (state.media.type === "video") {
          setState({ playhead: els.video.currentTime }, { silent: true });
          if (els.video.ended) setState({ playing: false });
          else syncTransportOnly(getState());
        } else {
          const dt = lastFrameTime ? (now - lastFrameTime) / 1000 : 0;
          let next = state.playhead + dt;
          if (next >= state.media.duration) next = 0;
          setState({ playhead: next }, { silent: true });
          syncTransportOnly(getState());
        }
      }
      lastFrameTime = now;
      if (cursorDirty) {
        cursorDirty = false;
        syncCursorOnly(getState());
      }
      renderFrame();
    } catch (err) {
      console.error("[MaskEdit] render error", err);
    }
  };
  requestAnimationFrame(tick);
}

function syncTransportOnly(state) {
  if (els.timecodeCurrent) {
    els.timecodeCurrent.textContent = formatTimecode(state.playhead, state.media.fps);
  }
  const pct = state.media.duration ? (state.playhead / state.media.duration) * 100 : 0;
  if (els.timelineProgress) els.timelineProgress.style.width = `${pct}%`;
  if (els.playhead) els.playhead.style.left = `${pct}%`;
  if (els.playIcon) els.playIcon.textContent = state.playing ? "pause" : "play_arrow";
}

function syncCursorOnly(state) {
  if (els.cursorCoords) {
    els.cursorCoords.classList.toggle("hidden", !state.cursor.visible);
    els.cursorCoords.style.left = `${state.cursor.x + 10}px`;
    els.cursorCoords.style.top = `${state.cursor.y + 10}px`;
  }
  if (els.cursorX) els.cursorX.textContent = state.cursor.x;
  if (els.cursorY) els.cursorY.textContent = state.cursor.y;
}

function getSourceElement() {
  return getState().media.type === "video" ? els.video : els.image;
}

function renderFrame() {
  if (getState().exporting) return;
  const state = getState();
  const source = getSourceElement();
  const useCanvas = state.eraseApplied || filtersAreActive(state.filters);

  if (source && els.ctx) {
    if (useCanvas) {
      const compareSplit = state.compareMode ? state.compareSplit : null;
      drawErasedFrame(els.ctx, source, state.masks, stageW, stageH, {
        compareSplit,
        filters: state.filters,
        filterScope: state.filterScope,
        applyErase: state.eraseApplied,
      });
      els.image.style.opacity = "0";
      els.video.style.opacity = "0";
    } else {
      els.ctx.clearRect(0, 0, stageW, stageH);
      els.image.style.opacity = "1";
      els.video.style.opacity = "1";
    }
  }

  renderMaskOverlay(state);
  syncCompareDivider(state);
}

function syncCompareDivider(state) {
  if (!els.compareDivider) return;
  const processed = state.eraseApplied || filtersAreActive(state.filters);
  const show = state.compareMode && processed;
  els.compareDivider.classList.toggle("hidden", !show);
  if (show) {
    els.compareDivider.style.left = `${state.compareSplit * 100}%`;
  }
  if (els.compareBtn) {
    els.compareBtn.classList.toggle("text-primary", state.compareMode);
    els.compareBtn.classList.toggle("bg-primary/10", state.compareMode);
  }
}

function renderMaskOverlay(state) {
  if (!els.maskOverlay) return;
  const { masks, activeMaskId, tool } = state;

  if (state.showMaskOverlay === false) {
    if (els.maskOverlay.innerHTML) els.maskOverlay.innerHTML = "";
    lastOverlayKey = "hidden";
    return;
  }

  const hideHandles = tool === "brush" || tool === "eraser" || state.compareMode;
  const structureKey =
    masks
      .map((m) =>
        m.shape === "brush"
          ? `${m.id}|brush|${m.visible}|${m.opacity}|${m.locked}`
          : `${m.id}|${m.shape}|${m.x}|${m.y}|${m.w}|${m.h}|${m.rotation}|${m.opacity}|${m.visible}|${m.locked}`,
      )
      .join(";") + `|${activeMaskId}|${hideHandles}|overlay`;

  if (structureKey !== lastOverlayKey) {
    lastOverlayKey = structureKey;
    els.maskOverlay.innerHTML = masks
      .map((mask) => {
        if (mask.visible === false) return "";
        const active = mask.id === activeMaskId;
        const showHandles = active && !hideHandles && !mask.locked;
        if (mask.shape === "brush") {
          return `<canvas data-brush-overlay="${mask.id}" class="absolute inset-0 w-full h-full pointer-events-none" width="${stageW}" height="${stageH}" style="opacity:${clamp(mask.opacity / 100, 0.25, 0.9)}"></canvas>`;
        }
        return renderShapeOverlay(mask, showHandles);
      })
      .join("");
    brushOverlayDirty = true;
  }

  if (brushOverlayDirty || brushDrawing) {
    brushOverlayDirty = false;
    for (const mask of masks) {
      if (mask.shape !== "brush" || mask.visible === false) continue;
      const canvas = els.maskOverlay.querySelector(`[data-brush-overlay="${mask.id}"]`);
      const paint = getPaintCanvas(mask.id);
      if (!canvas || !paint) continue;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, stageW, stageH);
      ctx.fillStyle = "rgba(167, 139, 250, 0.45)";
      ctx.fillRect(0, 0, stageW, stageH);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(paint, 0, 0);
      ctx.globalCompositeOperation = "source-over";
    }
  }
}

function renderShapeOverlay(mask, showHandles) {
  const border = showHandles ? "#a78bfa" : "rgba(167, 139, 250, 0.4)";
  const handles = showHandles
    ? `
      <div class="absolute w-2.5 h-2.5 bg-surface border border-primary rounded-sm top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize"></div>
      <div class="absolute w-2.5 h-2.5 bg-surface border border-primary rounded-sm bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 cursor-ns-resize"></div>
      <div class="absolute w-2.5 h-2.5 bg-surface border border-primary rounded-sm left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize"></div>
      <div class="absolute w-2.5 h-2.5 bg-surface border border-primary rounded-sm right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize"></div>
      <div class="absolute w-px h-6 bg-primary left-1/2 -top-6 -translate-x-1/2"></div>
      <div class="absolute w-3 h-3 bg-surface border-2 border-primary rounded-full left-1/2 -top-6 -translate-x-1/2 -translate-y-1/2 cursor-grab"></div>
    `
    : "";

  if (mask.shape === "gemini") {
    const d = geminiSparkleSvgPath(mask.w, mask.h);
    return `
      <div
        data-mask-shape
        class="absolute pointer-events-none"
        style="
          left: ${mask.x}px;
          top: ${mask.y}px;
          width: ${mask.w}px;
          height: ${mask.h}px;
          transform: translate(-50%, -50%) rotate(${mask.rotation}deg);
          opacity: ${clamp(mask.opacity / 100, 0.25, 1)};
          filter: ${showHandles ? "drop-shadow(0 0 10px rgba(167, 139, 250, 0.45))" : "none"};
        ">
        <svg width="100%" height="100%" viewBox="0 0 ${mask.w} ${mask.h}" overflow="visible">
          <path
            d="${d}"
            fill="rgba(167, 139, 250, 0.12)"
            stroke="${border}"
            stroke-width="2"
            stroke-dasharray="5 4"
            vector-effect="non-scaling-stroke" />
        </svg>
        ${handles}
      </div>
    `;
  }

  const borderRadius = mask.shape === "ellipse" ? "50%" : "4px";
  const borderClass = showHandles ? "border-primary" : "border-primary/40";

  return `
    <div
      data-mask-shape
      class="absolute border-2 border-dashed pointer-events-none ${borderClass}"
      style="
        left: ${mask.x}px;
        top: ${mask.y}px;
        width: ${mask.w}px;
        height: ${mask.h}px;
        border-radius: ${borderRadius};
        transform: translate(-50%, -50%) rotate(${mask.rotation}deg);
        box-shadow: ${showHandles ? "0 0 40px 10px rgba(167, 139, 250, 0.15)" : "none"};
        opacity: ${clamp(mask.opacity / 100, 0.2, 1)};
      ">
      ${handles}
    </div>
  `;
}

function syncMaskList(state) {
  if (!els.maskList) return;
  els.maskList.innerHTML = state.masks
    .map((mask) => {
      const active = mask.id === state.activeMaskId;
      const icon =
        mask.shape === "brush"
          ? "brush"
          : mask.shape === "rect"
            ? "crop_square"
            : mask.shape === "gemini"
              ? "auto_awesome"
              : "radio_button_unchecked";
      const lockBadge = mask.locked
        ? '<span class="material-symbols-outlined text-[12px] text-primary">lock</span>'
        : "";
      return `
        <div
          class="flex items-center gap-1 rounded-lg px-1 py-1 ${active ? "bg-primary/10" : "hover:bg-surface-container-high"}">
          <button
            type="button"
            data-action="select-mask"
            data-mask-id="${mask.id}"
            class="flex-1 flex items-center gap-2 h-8 px-2 rounded text-left text-[11px] font-label ${active ? "text-primary" : "text-on-surface"}">
            <span class="material-symbols-outlined text-[16px]">${icon}</span>
            <span class="truncate">${mask.name}</span>
            ${lockBadge}
          </button>
          <button
            type="button"
            data-action="toggle-mask-vis"
            data-mask-id="${mask.id}"
            class="w-7 h-7 flex items-center justify-center rounded text-on-surface-variant hover:text-on-surface"
            title="Toggle visibility">
            <span class="material-symbols-outlined text-[16px]">${mask.visible === false ? "visibility_off" : "visibility"}</span>
          </button>
          <button
            type="button"
            data-action="delete-mask"
            data-mask-id="${mask.id}"
            class="w-7 h-7 flex items-center justify-center rounded text-on-surface-variant hover:text-error ${state.masks.length <= 1 ? "opacity-30 pointer-events-none" : ""}"
            title="Delete mask">
            <span class="material-symbols-outlined text-[16px]">delete</span>
          </button>
        </div>
      `;
    })
    .join("");
}

function syncUI(state) {
  document.querySelectorAll("[data-tool]").forEach((btn) => {
    const active = btn.dataset.tool === state.tool;
    btn.classList.remove(...ACTIVE.split(" "), ...IDLE.split(" "));
    btn.classList.add(...(active ? ACTIVE : IDLE).split(" "));
  });

  const undoBtn = document.querySelector('[data-action="undo"]');
  const redoBtn = document.querySelector('[data-action="redo"]');
  if (undoBtn) undoBtn.classList.toggle("opacity-50", !state.history.length);
  if (redoBtn) {
    redoBtn.classList.toggle("opacity-50", !state.future.length);
    redoBtn.disabled = !state.future.length;
  }

  if (els.mediaName) els.mediaName.textContent = state.media.name;
  if (els.mediaIcon) els.mediaIcon.textContent = state.media.type === "video" ? "movie" : "image";
  if (els.mediaRes) els.mediaRes.textContent = `${state.media.width}x${state.media.height}`;
  if (els.mediaFps) els.mediaFps.textContent = `${state.media.fps} FPS`;
  if (els.projectName) els.projectName.textContent = state.projectName;
  if (els.zoomLabel) els.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;

  if (els.stage) {
    els.stage.style.width = `${stageW}px`;
    els.stage.style.height = `${stageH}px`;
    els.stage.style.transform = `scale(${state.zoom})`;
    els.stage.style.transformOrigin = "center center";
  }

  const mask = state.masks.find((m) => m.id === state.activeMaskId) || state.masks[0];
  const isBrush = mask?.shape === "brush";

  if (els.shapeFields) els.shapeFields.classList.toggle("hidden", isBrush);
  if (els.brushFields) els.brushFields.classList.toggle("hidden", !isBrush);

  if (mask) {
    syncField("mask-x", Math.round(mask.x));
    syncField("mask-y", Math.round(mask.y));
    syncField("mask-w", Math.round(mask.w));
    syncField("mask-h", Math.round(mask.h));
    syncField("mask-rotation", Math.round(mask.rotation));
    syncField("mask-feather", Math.round(mask.feather));
    syncField("mask-opacity", Math.round(mask.opacity));
  }
  syncField("brush-size", Math.round(state.brushSize));

  const rotDisp = document.getElementById("mask-rotation-display");
  const feaDisp = document.getElementById("mask-feather-display");
  const opaDisp = document.getElementById("mask-opacity-display");
  const brushDisp = document.getElementById("brush-size-display");
  if (rotDisp && mask) rotDisp.textContent = `${Math.round(mask.rotation)}°`;
  if (feaDisp && mask) feaDisp.textContent = `${Math.round(mask.feather)}px`;
  if (opaDisp && mask) opaDisp.textContent = `${Math.round(mask.opacity)}%`;
  if (brushDisp) brushDisp.textContent = `${Math.round(state.brushSize)}px`;

  syncFilterDisplays(state);

  const aspectBtn = document.getElementById("aspect-lock-btn");
  if (aspectBtn && mask) {
    aspectBtn.classList.toggle("text-primary", mask.lockedAspect);
    aspectBtn.classList.toggle("bg-primary/10", mask.lockedAspect);
    const icon = aspectBtn.querySelector("span");
    if (icon) icon.textContent = mask.lockedAspect ? "link" : "link_off";
  }

  syncMaskLockUI(state, mask);
  syncOverlayUI(state);
  syncExportUI(state);

  syncMaskList(state);

  if (els.playIcon) els.playIcon.textContent = state.playing ? "pause" : "play_arrow";
  if (els.timecodeCurrent) {
    els.timecodeCurrent.textContent = formatTimecode(state.playhead, state.media.fps);
  }
  if (els.timecodeDuration) {
    els.timecodeDuration.textContent = `/ ${formatTimecode(state.media.duration, state.media.fps)}`;
  }

  const pct = state.media.duration ? (state.playhead / state.media.duration) * 100 : 0;
  if (els.timelineProgress) els.timelineProgress.style.width = `${pct}%`;
  if (els.playhead) els.playhead.style.left = `${pct}%`;

  if (els.timelineMarkers && els.timelineMarkers.dataset.ready !== "1") {
    const dur = state.media.duration || 90;
    const steps = 6;
    els.timelineMarkers.innerHTML = Array.from({ length: steps + 1 }, (_, i) => {
      return `<span>${formatDurationLabel((dur / steps) * i)}</span>`;
    }).join("");
    els.timelineMarkers.dataset.ready = "1";
  }

  if (els.eraseStatus) {
    const n = state.masks.filter((m) => m.visible !== false).length;
    els.eraseStatus.textContent = state.eraseApplied
      ? `Erase active · ${n} mask${n === 1 ? "" : "s"}`
      : "";
  }

  if (els.cursorCoords) {
    els.cursorCoords.classList.toggle("hidden", !state.cursor.visible);
    els.cursorCoords.style.left = `${state.cursor.x + 10}px`;
    els.cursorCoords.style.top = `${state.cursor.y + 10}px`;
  }
  if (els.cursorX) els.cursorX.textContent = state.cursor.x;
  if (els.cursorY) els.cursorY.textContent = state.cursor.y;

  Object.entries(state.panels).forEach(([id, open]) => {
    const block = document.querySelector(`[data-accordion="${id}"]`);
    if (!block) return;
    block.querySelector("[data-accordion-body]")?.classList.toggle("hidden", !open);
    block.querySelector("[data-accordion-icon]")?.classList.toggle("rotate-180", open);
  });

  lastOverlayKey = "";
  syncCompareDivider(state);
}

function syncExportUI(state) {
  const isVideo = state.media.type === "video";
  if (els.exportBtnLabel) {
    els.exportBtnLabel.textContent = isVideo ? "Export Video" : "Export";
  }
  if (els.exportHint) {
    els.exportHint.textContent = isVideo
      ? "Runs current masks & filters on every frame, then downloads a WebM."
      : "Exports the current frame with masks & filters applied.";
  }
  const formatEl = document.getElementById("export-format");
  if (formatEl && document.activeElement !== formatEl) {
    if (isVideo && state.exportFormat !== "webm") {
      formatEl.value = "webm";
    } else if (String(formatEl.value) !== String(state.exportFormat)) {
      formatEl.value = state.exportFormat;
    }
  }
  if (els.exportBtn) els.exportBtn.disabled = !!state.exporting;
  if (state.exporting) showExportOverlay(true);
}

function syncMaskLockUI(state, mask) {
  const locked = !!mask?.locked;
  const lockBtn = document.getElementById("mask-lock-btn");
  const lockIcon = document.getElementById("mask-lock-icon");
  const lockLabel = document.getElementById("mask-lock-label");
  if (lockBtn) {
    lockBtn.classList.toggle("text-primary", locked);
    lockBtn.classList.toggle("border-primary/40", locked);
    lockBtn.classList.toggle("bg-primary/10", locked);
  }
  if (lockIcon) lockIcon.textContent = locked ? "lock" : "lock_open";
  if (lockLabel) lockLabel.textContent = locked ? "Unlock transform" : "Lock transform";

  ["mask-x", "mask-y", "mask-w", "mask-h", "mask-rotation"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.disabled = locked;
  });
  const aspectBtn = document.getElementById("aspect-lock-btn");
  if (aspectBtn) aspectBtn.disabled = locked;
}

function syncOverlayUI(state) {
  const show = state.showMaskOverlay !== false;
  const outlineBtn = document.getElementById("mask-outline-btn");
  const outlineIcon = document.getElementById("mask-outline-icon");
  const outlineLabel = document.getElementById("mask-outline-label");
  const overlayBtn = document.getElementById("overlay-btn");
  const overlayIcon = document.getElementById("overlay-icon");

  if (outlineBtn) {
    outlineBtn.classList.toggle("text-primary", !show);
    outlineBtn.classList.toggle("border-primary/40", !show);
    outlineBtn.classList.toggle("bg-primary/10", !show);
  }
  if (outlineIcon) outlineIcon.textContent = show ? "visibility" : "visibility_off";
  if (outlineLabel) outlineLabel.textContent = show ? "Hide outline" : "Show outline";

  if (overlayBtn) {
    overlayBtn.classList.toggle("text-primary", show);
    overlayBtn.classList.toggle("bg-primary/10", show);
  }
  if (overlayIcon) overlayIcon.textContent = show ? "visibility" : "visibility_off";
}

function syncFilterDisplays(state) {
  const f = state.filters;
  const fields = [
    ["brightness", "%"],
    ["contrast", "%"],
    ["saturation", "%"],
    ["hue", "°"],
    ["temperature", ""],
    ["tint", ""],
    ["highlights", ""],
    ["shadows", ""],
    ["clarity", ""],
    ["sharpen", ""],
    ["vignette", "%"],
    ["grain", "%"],
    ["blur", "px"],
    ["grayscale", "%"],
    ["sepia", "%"],
    ["invert", "%"],
  ];

  for (const [key, unit] of fields) {
    const val = Math.round(f[key] ?? 0);
    syncField(`filter-${key}`, val);
    const disp = document.getElementById(`filter-${key}-display`);
    if (disp) {
      if (unit === "°") disp.textContent = `${val}°`;
      else if (unit === "px") disp.textContent = `${val}px`;
      else if (unit === "%") disp.textContent = `${val}%`;
      else disp.textContent = `${val > 0 ? "+" : ""}${val}`;
    }
  }

  const scope = state.filterScope === "mask" ? "mask" : "whole";
  document.querySelectorAll(".filter-scope-btn").forEach((btn) => {
    const active = btn.dataset.scope === scope;
    btn.classList.toggle("text-primary", active);
    btn.classList.toggle("bg-primary/15", active);
    btn.classList.toggle("text-on-surface-variant", !active);
    btn.classList.toggle("hover:text-on-surface", !active);
  });
  const hint = document.getElementById("filter-scope-hint");
  if (hint) {
    hint.textContent =
      scope === "mask"
        ? "Filters only affect visible mask regions (feathered edges)."
        : "Filters affect the entire frame.";
  }
}

function syncField(id, value) {
  const el = document.getElementById(id);
  if (!el || document.activeElement === el) return;
  if (String(el.value) !== String(value)) el.value = value;
}

async function exportResult() {
  if (getState().exporting) return;

  const state = getState();
  const isVideo = state.media.type === "video";

  // Videos always render frame-by-frame with current params
  if (isVideo) {
    if (state.exportFormat !== "webm") setState({ exportFormat: "webm" });
    await exportVideoWebM();
    return;
  }

  const needsProcess = state.eraseApplied || filtersAreActive(state.filters);
  if (!needsProcess) setState({ eraseApplied: true });
  await new Promise((r) => requestAnimationFrame(r));

  const source = getSourceElement();
  const latest = getState();
  if (!source || !els.ctx) return;

  const { w: outW, h: outH } = nativeOutputSize(latest.media, els.video, els.image);
  const sx = outW / stageW;
  const sy = outH / stageH;
  const paintBackup = snapshotPaints(latest.masks.map((m) => m.id));
  const exportMasks =
    Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001
      ? latest.masks
      : latest.masks.map((m) => scaleMaskCoords(m, sx, sy));

  let exportCanvas = els.canvas;
  let exportCtx = els.ctx;
  let usedOffscreen = false;

  try {
    if (outW !== stageW || outH !== stageH) {
      usedOffscreen = true;
      exportCanvas = document.createElement("canvas");
      exportCanvas.width = outW;
      exportCanvas.height = outH;
      exportCtx = exportCanvas.getContext("2d");
      scalePaintBuffersTo(latest.masks, outW, outH);
    }

    drawErasedFrame(exportCtx, source, exportMasks, outW, outH, {
      compareSplit: null,
      filters: latest.filters,
      filterScope: latest.filterScope,
      applyErase: latest.eraseApplied || filtersAreActive(latest.filters),
    });

    const mime = latest.exportFormat === "jpeg" ? "image/jpeg" : "image/png";
    const ext = latest.exportFormat === "jpeg" ? "jpg" : "png";
    exportCanvas.toBlob(
      (blob) => {
        if (blob) downloadBlob(blob, `${latest.projectName || "maskedit"}.${ext}`);
      },
      mime,
      0.92,
    );
  } finally {
    if (usedOffscreen) restorePaints(paintBackup);
  }
}

function waitVideoSeeked(video) {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Video seek failed"));
    };
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
  });
}

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function setExportProgress(pct, label) {
  const p = clamp(pct, 0, 100);
  setState({ exportProgress: p }, { silent: true });
  if (els.exportProgressBar) els.exportProgressBar.style.width = `${p}%`;
  if (els.exportProgressLabel) {
    els.exportProgressLabel.textContent = label || `${Math.round(p)}%`;
  }
}

function showExportOverlay(show, title = "Exporting video…") {
  if (els.exportProgress) els.exportProgress.classList.toggle("hidden", !show);
  if (els.exportProgressTitle && title) els.exportProgressTitle.textContent = title;
  if (els.exportBtn) els.exportBtn.disabled = !!show;
}

/**
 * Frame-by-frame video export at the source video's native resolution / aspect ratio.
 * Masks painted on the (possibly downscaled) preview stage are scaled to match.
 */
async function exportVideoWebM() {
  const snapshot = getState();
  const video = els.video;
  if (!video?.src || !snapshot.media.duration) {
    console.warn("[MaskEdit] No video to export");
    return;
  }

  const { w: outW, h: outH } = nativeOutputSize(snapshot.media, video, els.image);
  const sx = outW / stageW;
  const sy = outH / stageH;

  const filters = structuredClone(snapshot.filters);
  const filterScope = snapshot.filterScope;
  const applyErase = snapshot.eraseApplied || filtersAreActive(filters);
  const fps = Math.min(30, Math.max(12, snapshot.media.fps || 24));
  const duration = snapshot.media.duration;
  const totalFrames = Math.max(1, Math.ceil(duration * fps));
  const frameDurationMs = Math.max(34, Math.round(1000 / fps));

  const paintBackup = snapshotPaints(snapshot.masks.map((m) => m.id));
  const exportMasks =
    Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001
      ? structuredClone(snapshot.masks)
      : structuredClone(snapshot.masks).map((m) => scaleMaskCoords(m, sx, sy));

  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = outW;
  exportCanvas.height = outH;
  const exportCtx = exportCanvas.getContext("2d");

  if (outW !== stageW || outH !== stageH) {
    scalePaintBuffersTo(snapshot.masks, outW, outH);
  }

  const wasMuted = video.muted;
  const prevOverlay = snapshot.showMaskOverlay;
  const prevCompare = snapshot.compareMode;

  setState({
    exporting: true,
    exportProgress: 0,
    playing: false,
    compareMode: false,
    showMaskOverlay: false,
    eraseApplied: applyErase,
  });
  document.body.classList.add("exporting");
  document.body.classList.remove("props-open");
  showExportOverlay(true, `Exporting ${outW}×${outH}…`);
  setExportProgress(0, `0 / ${totalFrames} frames`);

  video.pause();
  video.muted = true;

  let mimeType = "video/webm;codecs=vp9";
  if (!MediaRecorder.isTypeSupported(mimeType)) mimeType = "video/webm;codecs=vp8";
  if (!MediaRecorder.isTypeSupported(mimeType)) mimeType = "video/webm";

  let stream;
  let track;
  try {
    stream = exportCanvas.captureStream(0);
    track = stream.getVideoTracks()[0];
    if (typeof track.requestFrame !== "function") {
      stream.getTracks().forEach((t) => t.stop());
      stream = exportCanvas.captureStream(fps);
      track = stream.getVideoTracks()[0];
    }
  } catch {
    stream = exportCanvas.captureStream(fps);
    track = stream.getVideoTracks()[0];
  }
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: Math.min(16_000_000, Math.max(4_000_000, outW * outH * fps * 0.12)),
  });
  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data?.size) chunks.push(e.data);
  };
  const stopped = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  try {
    recorder.start(100);

    for (let i = 0; i < totalFrames; i++) {
      if (!getState().exporting) break;

      const t = Math.min(duration - 0.001, i / fps);
      if (Math.abs(video.currentTime - t) > 0.001) {
        video.currentTime = t;
        await waitVideoSeeked(video);
      }

      if (typeof video.requestVideoFrameCallback === "function") {
        await new Promise((resolve) => {
          const id = video.requestVideoFrameCallback(() => resolve());
          setTimeout(() => {
            try {
              video.cancelVideoFrameCallback?.(id);
            } catch {
              /* ignore */
            }
            resolve();
          }, 120);
        });
      } else {
        await delay(16);
      }

      drawErasedFrame(exportCtx, video, exportMasks, outW, outH, {
        compareSplit: null,
        filters,
        filterScope,
        applyErase,
      });

      if (typeof track.requestFrame === "function") {
        track.requestFrame();
      }

      await delay(frameDurationMs);

      const pct = ((i + 1) / totalFrames) * 100;
      setExportProgress(pct, `${i + 1} / ${totalFrames} · ${outW}×${outH} · ${Math.round(pct)}%`);
    }

    recorder.stop();
    await stopped;

    const blob = new Blob(chunks, { type: mimeType.split(";")[0] });
    if (blob.size > 0) {
      downloadBlob(blob, `${snapshot.projectName || "maskedit"}.webm`);
    } else {
      console.error("[MaskEdit] Export produced empty file");
      alert("Video export failed (empty file). Try a shorter clip or another browser.");
    }
  } catch (err) {
    console.error("[MaskEdit] Video export error", err);
    try {
      if (recorder.state !== "inactive") recorder.stop();
    } catch {
      /* ignore */
    }
    alert("Video export failed. See console for details.");
  } finally {
    restorePaints(paintBackup);
    track?.stop?.();
    stream.getTracks().forEach((t) => t.stop());
    video.muted = wasMuted;
    setState({
      exporting: false,
      exportProgress: 100,
      playing: false,
      showMaskOverlay: prevOverlay,
      compareMode: prevCompare,
      playhead: video.currentTime || 0,
    });
    document.body.classList.remove("exporting");
    showExportOverlay(false);
    setExportProgress(100, "Done");
  }
}
