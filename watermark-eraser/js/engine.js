import {
  getState,
  setState,
  updateMask,
  pushHistory,
  undo,
  redo,
  resetMask,
  subscribe,
} from "./state.js";
import { clamp, formatTimecode, formatDurationLabel, downloadBlob, degToRad } from "./utils.js";
import { drawErasedFrame, hitTestMask, hitTestHandle } from "./erase.js";
import { ACTIVE, IDLE } from "./components/tools-panel.js";

const STAGE_W = 800;
const STAGE_H = 450;
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];

let els = {};
let drag = null;
let creating = null;
let brushDrawing = false;
let lastFrameTime = 0;
let lastMaskKey = "";
let cursorDirty = false;

export function initEngine(root = document) {
  cacheElements(root);
  bindGlobalActions(root);
  bindTools();
  bindProperties();
  bindPreviewInteraction();
  bindTransport();
  bindFileInput();
  bindPresets(root);
  subscribe(syncUI);
  loadDemoMedia();
  syncUI(getState());
  startRenderLoop();
}

function cacheElements(root) {
  els = {
    stage: root.querySelector("#preview-stage"),
    canvas: root.querySelector("#preview-canvas"),
    video: root.querySelector("#media-video"),
    image: root.querySelector("#media-image"),
    maskOverlay: root.querySelector("#mask-overlay"),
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
  };
  els.canvas.width = STAGE_W;
  els.canvas.height = STAGE_H;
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
        exportResult();
        break;
      case "zoom-cycle":
        cycleZoom();
        break;
      case "toggle-aspect":
        updateMask({ lockedAspect: !getState().mask.lockedAspect });
        break;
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
    }
  });
}

function bindTools() {
  els.toolsPanel?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tool]");
    if (!btn) return;
    const tool = btn.dataset.tool;
    if (tool === "rect" || tool === "ellipse") {
      updateMask({ shape: tool }, { recordHistory: true });
    }
    setState({ tool });
  });
}

function bindProperties() {
  const panel = document.querySelector("#properties-panel");
  if (!panel) return;

  panel.addEventListener("input", onMaskField);
  panel.addEventListener("change", onMaskField);

  function onMaskField(e) {
    if (e.target.id === "export-format") {
      setState({ exportFormat: e.target.value });
      return;
    }
    if (e.target.id === "export-res") {
      setState({ exportRes: e.target.value });
      return;
    }
    const field = e.target.dataset.maskField;
    if (!field) return;
    let value = Number(e.target.value);
    if (Number.isNaN(value)) return;
    if (field === "w" || field === "h") value = Math.max(10, value);

    const mask = getState().mask;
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
    pushHistory();
    if (type === "ellipse") updateMask({ shape: "ellipse", w: 300, h: 200 });
    if (type === "rect") updateMask({ shape: "rect", w: 280, h: 160, rotation: 0 });
    if (type === "center") updateMask({ x: STAGE_W / 2, y: STAGE_H / 2 });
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

function scrubTimeline(e) {
  const rect = els.timelineScrub.getBoundingClientRect();
  const t = clamp((e.clientX - rect.left) / rect.width, 0, 1);
  seekTo(t * getState().media.duration);
}

function bindPreviewInteraction() {
  const stage = els.stage;
  if (!stage) return;
  stage.addEventListener("pointerdown", onPointerDown);
  stage.addEventListener("pointermove", onPointerMove);
  stage.addEventListener("pointerup", onPointerUp);
  stage.addEventListener("pointerleave", () => {
    setState({ cursor: { ...getState().cursor, visible: false } });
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
  const zoom = getState().zoom;
  return {
    x: (e.clientX - rect.left) / zoom,
    y: (e.clientY - rect.top) / zoom,
  };
}

function onPointerDown(e) {
  const { tool, mask } = getState();
  const pt = stagePoint(e);
  setState({ cursor: { x: Math.round(pt.x), y: Math.round(pt.y), visible: true } });

  if (tool === "zoom") {
    nudgeZoom(e.shiftKey ? -1 : 1);
    return;
  }

  if (tool === "brush" || tool === "eraser") {
    brushDrawing = true;
    paintBrush(pt, tool === "eraser");
    els.stage.setPointerCapture(e.pointerId);
    return;
  }

  if (tool === "rect" || tool === "ellipse") {
    pushHistory();
    creating = { startX: pt.x, startY: pt.y };
    updateMask({ shape: tool, x: pt.x, y: pt.y, w: 10, h: 10, rotation: 0 });
    els.stage.setPointerCapture(e.pointerId);
    return;
  }

  const handle = hitTestHandle(pt.x, pt.y, mask);
  if (handle) {
    pushHistory();
    drag = { mode: handle, startX: pt.x, startY: pt.y, origin: { ...mask } };
    els.stage.setPointerCapture(e.pointerId);
    return;
  }

  if (hitTestMask(pt.x, pt.y, mask) || tool === "select" || tool === "lasso" || tool === "polyline" || tool === "pan") {
    if (hitTestMask(pt.x, pt.y, mask)) {
      pushHistory();
      drag = { mode: "move", startX: pt.x, startY: pt.y, origin: { ...mask } };
      els.stage.setPointerCapture(e.pointerId);
    }
  }
}

function onPointerMove(e) {
  const pt = stagePoint(e);
  setState({ cursor: { x: Math.round(pt.x), y: Math.round(pt.y), visible: true } }, { silent: true });
  cursorDirty = true;

  if (brushDrawing) {
    paintBrush(pt, getState().tool === "eraser");
    return;
  }

  if (creating) {
    const w = Math.max(10, Math.abs(pt.x - creating.startX) * 2);
    const h = Math.max(10, Math.abs(pt.y - creating.startY) * 2);
    const cx = (pt.x + creating.startX) / 2;
    const cy = (pt.y + creating.startY) / 2;
    if (getState().mask.lockedAspect) {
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

  if (drag.mode === "move") {
    updateMask(
      {
        x: clamp(o.x + dx, 0, STAGE_W),
        y: clamp(o.y + dy, 0, STAGE_H),
      },
      { silent: true },
    );
    syncMaskFields(getState());
    return;
  }

  if (drag.mode === "rotate") {
    const angle = (Math.atan2(pt.y - o.y, pt.x - o.x) * 180) / Math.PI + 90;
    updateMask({ rotation: Math.round(angle) }, { silent: true });
    syncMaskFields(getState());
    return;
  }

  const rad = degToRad(-o.rotation);
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  let w = o.w;
  let h = o.h;
  if (drag.mode === "e") w = Math.max(10, o.w + lx * 2);
  if (drag.mode === "w") w = Math.max(10, o.w - lx * 2);
  if (drag.mode === "s") h = Math.max(10, o.h + ly * 2);
  if (drag.mode === "n") h = Math.max(10, o.h - ly * 2);
  if (o.lockedAspect) {
    const aspect = o.w / o.h;
    if (drag.mode === "e" || drag.mode === "w") h = Math.max(10, w / aspect);
    else w = Math.max(10, h * aspect);
  }
  updateMask({ w, h }, { silent: true });
  syncMaskFields(getState());
}

function onPointerUp() {
  if (drag || creating || brushDrawing) notifyAfterInteraction();
  drag = null;
  creating = null;
  brushDrawing = false;
}

function notifyAfterInteraction() {
  // Force a full UI sync after a gesture ends
  setState({ ...getState() });
}

function syncMaskFields(state) {
  syncField("mask-x", Math.round(state.mask.x));
  syncField("mask-y", Math.round(state.mask.y));
  syncField("mask-w", Math.round(state.mask.w));
  syncField("mask-h", Math.round(state.mask.h));
  syncField("mask-rotation", Math.round(state.mask.rotation));
  const rotDisp = document.getElementById("mask-rotation-display");
  if (rotDisp) rotDisp.textContent = `${Math.round(state.mask.rotation)}°`;
}

function paintBrush(pt, erase) {
  const mask = getState().mask;
  const inside = hitTestMask(pt.x, pt.y, mask);
  if (erase && inside) {
    updateMask({ w: Math.max(20, mask.w - 4), h: Math.max(20, mask.h - 4) });
  } else if (!erase) {
    const dx = pt.x - mask.x;
    const dy = pt.y - mask.y;
    updateMask({
      w: Math.max(mask.w, Math.abs(dx) * 2 + 40),
      h: Math.max(mask.h, Math.abs(dy) * 2 + 40),
    });
  }
  setState({ eraseApplied: true });
}

function cycleZoom() {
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
  const demo = createDemoBitmap(STAGE_W, STAGE_H);
  els.image.src = demo;
  els.image.classList.remove("hidden");
  els.video.classList.add("hidden");
  await els.image.decode().catch(() => {});
  setState({
    media: {
      name: "demo_city.png",
      type: "image",
      url: demo,
      width: STAGE_W,
      height: STAGE_H,
      fps: 24,
      duration: 90,
    },
  });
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
    setState({
      playing: false,
      playhead: 0,
      eraseApplied: false,
      media: {
        name: file.name,
        type: "video",
        url,
        width: els.video.videoWidth,
        height: els.video.videoHeight,
        fps: 24,
        duration: els.video.duration || 1,
      },
      projectName: file.name.replace(/\.[^.]+$/, ""),
    });
  } else {
    els.video.pause();
    els.video.classList.add("hidden");
    els.image.classList.remove("hidden");
    els.image.src = url;
    await els.image.decode().catch(() => {});
    setState({
      playing: false,
      playhead: 0,
      eraseApplied: false,
      media: {
        name: file.name,
        type: "image",
        url,
        width: els.image.naturalWidth,
        height: els.image.naturalHeight,
        fps: 24,
        duration: 90,
      },
      projectName: file.name.replace(/\.[^.]+$/, ""),
    });
  }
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
  const state = getState();
  const source = getSourceElement();

  if (source && els.ctx) {
    if (state.eraseApplied) {
      drawErasedFrame(els.ctx, source, state.mask, STAGE_W, STAGE_H);
      els.image.style.opacity = "0";
      els.video.style.opacity = "0";
    } else {
      els.ctx.clearRect(0, 0, STAGE_W, STAGE_H);
      els.image.style.opacity = "1";
      els.video.style.opacity = "1";
    }
  }

  renderMaskOverlay(state.mask);
}

function renderMaskOverlay(mask) {
  if (!els.maskOverlay || !mask) return;
  const key = `${mask.x}|${mask.y}|${mask.w}|${mask.h}|${mask.rotation}|${mask.shape}|${mask.opacity}`;
  if (key === lastMaskKey && els.maskOverlay.children.length) return;
  lastMaskKey = key;
  const borderRadius = mask.shape === "ellipse" ? "50%" : "4px";
  els.maskOverlay.innerHTML = `
    <div
      data-mask-shape
      class="absolute border-2 border-primary border-dashed pointer-events-none"
      style="
        left: ${mask.x}px;
        top: ${mask.y}px;
        width: ${mask.w}px;
        height: ${mask.h}px;
        border-radius: ${borderRadius};
        transform: translate(-50%, -50%) rotate(${mask.rotation}deg);
        box-shadow: 0 0 40px 10px rgba(167, 139, 250, 0.15);
        opacity: ${clamp(mask.opacity / 100, 0.2, 1)};
      ">
      <div class="absolute inset-0 pointer-events-auto" style="border-radius: ${borderRadius};"></div>
      <div class="absolute w-2.5 h-2.5 bg-surface border border-primary rounded-sm top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize"></div>
      <div class="absolute w-2.5 h-2.5 bg-surface border border-primary rounded-sm bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 cursor-ns-resize"></div>
      <div class="absolute w-2.5 h-2.5 bg-surface border border-primary rounded-sm left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize"></div>
      <div class="absolute w-2.5 h-2.5 bg-surface border border-primary rounded-sm right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize"></div>
      <div class="absolute w-px h-6 bg-primary left-1/2 -top-6 -translate-x-1/2"></div>
      <div class="absolute w-3 h-3 bg-surface border-2 border-primary rounded-full left-1/2 -top-6 -translate-x-1/2 -translate-y-1/2 cursor-grab"></div>
    </div>
  `;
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
    els.stage.style.width = `${STAGE_W}px`;
    els.stage.style.height = `${STAGE_H}px`;
    els.stage.style.transform = `scale(${state.zoom})`;
    els.stage.style.transformOrigin = "center center";
  }

  syncField("mask-x", Math.round(state.mask.x));
  syncField("mask-y", Math.round(state.mask.y));
  syncField("mask-w", Math.round(state.mask.w));
  syncField("mask-h", Math.round(state.mask.h));
  syncField("mask-rotation", Math.round(state.mask.rotation));
  syncField("mask-feather", Math.round(state.mask.feather));
  syncField("mask-opacity", Math.round(state.mask.opacity));

  const rotDisp = document.getElementById("mask-rotation-display");
  const feaDisp = document.getElementById("mask-feather-display");
  const opaDisp = document.getElementById("mask-opacity-display");
  if (rotDisp) rotDisp.textContent = `${Math.round(state.mask.rotation)}°`;
  if (feaDisp) feaDisp.textContent = `${Math.round(state.mask.feather)}px`;
  if (opaDisp) opaDisp.textContent = `${Math.round(state.mask.opacity)}%`;

  const aspectBtn = document.getElementById("aspect-lock-btn");
  if (aspectBtn) {
    aspectBtn.classList.toggle("text-primary", state.mask.lockedAspect);
    aspectBtn.classList.toggle("bg-primary/10", state.mask.lockedAspect);
    const icon = aspectBtn.querySelector("span");
    if (icon) icon.textContent = state.mask.lockedAspect ? "link" : "link_off";
  }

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

  if (els.eraseStatus) els.eraseStatus.textContent = state.eraseApplied ? "Erase active" : "";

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
}

function syncField(id, value) {
  const el = document.getElementById(id);
  if (!el || document.activeElement === el) return;
  if (String(el.value) !== String(value)) el.value = value;
}

async function exportResult() {
  const state = getState();
  if (!state.eraseApplied) setState({ eraseApplied: true });
  await new Promise((r) => requestAnimationFrame(r));
  renderFrame();

  if (state.exportFormat === "webm" && state.media.type === "video") {
    await exportVideoWebM();
    return;
  }

  const mime = state.exportFormat === "jpeg" ? "image/jpeg" : "image/png";
  const ext = state.exportFormat === "jpeg" ? "jpg" : "png";
  els.canvas.toBlob(
    (blob) => {
      if (blob) downloadBlob(blob, `${state.projectName || "maskedit"}.${ext}`);
    },
    mime,
    0.92,
  );
}

async function exportVideoWebM() {
  const state = getState();
  const video = els.video;
  video.pause();
  const end = Math.min(video.duration || 5, 15);
  video.currentTime = 0;
  await new Promise((r) => {
    video.onseeked = r;
  });

  let mimeType = "video/webm;codecs=vp9";
  if (!MediaRecorder.isTypeSupported(mimeType)) mimeType = "video/webm";

  const stream = els.canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const done = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  recorder.start();
  setState({ playing: true, eraseApplied: true });
  video.play();

  await new Promise((resolve) => {
    const check = () => {
      renderFrame();
      if (video.currentTime >= end || video.ended) {
        video.pause();
        resolve();
      } else requestAnimationFrame(check);
    };
    check();
  });

  recorder.stop();
  await done;
  downloadBlob(new Blob(chunks, { type: "video/webm" }), `${state.projectName || "maskedit"}.webm`);
  setState({ playing: false });
}
