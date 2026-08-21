import { clearPaint, deletePaint, restorePaints, snapshotPaints } from "./brush-buffers.js";
import { cloneFilters, DEFAULT_FILTERS, FILTER_PRESETS } from "./filters.js";

let nextMaskId = 1;

export function createMaskId() {
  return `mask-${nextMaskId++}`;
}

const DEFAULT_MASK = Object.freeze({
  id: "mask-1",
  name: "Gemini sparkle",
  shape: "gemini",
  x: 772,
  y: 422,
  w: 56,
  h: 56,
  rotation: 0,
  feather: 10,
  opacity: 100,
  lockedAspect: true,
  locked: false,
  visible: true,
});

const DEFAULT_MEDIA = Object.freeze({
  name: "demo_city.png",
  type: "image",
  url: "",
  width: 800,
  height: 450,
  fps: 24,
  duration: 90,
});

function clone(value) {
  return structuredClone(value);
}

function makeDefaultMask() {
  return {
    ...clone(DEFAULT_MASK),
    id: createMaskId(),
    name: "Mask 1",
  };
}

function snapshot() {
  const paints = snapshotPaints(state.masks.map((m) => m.id));
  return {
    masks: clone(state.masks),
    activeMaskId: state.activeMaskId,
    eraseApplied: state.eraseApplied,
    filters: cloneFilters(state.filters),
    filterScope: state.filterScope,
    showMaskOverlay: state.showMaskOverlay,
    paints,
  };
}

function applySnapshot(snap) {
  state.masks = clone(snap.masks);
  state.activeMaskId = snap.activeMaskId;
  state.eraseApplied = snap.eraseApplied;
  state.filters = cloneFilters(snap.filters || DEFAULT_FILTERS);
  state.filterScope = snap.filterScope === "mask" ? "mask" : "whole";
  if (typeof snap.showMaskOverlay === "boolean") {
    state.showMaskOverlay = snap.showMaskOverlay;
  }
  restorePaints(snap.paints || {});
}

const initialMask = (() => {
  nextMaskId = 1;
  const mask = makeDefaultMask();
  return mask;
})();

const state = {
  tool: "gemini",
  zoom: 1,
  playing: false,
  playhead: 4.5,
  cursor: { x: 772, y: 422, visible: true },
  eraseApplied: false,
  projectName: "Untitled_Sequence_01",
  media: clone(DEFAULT_MEDIA),
  masks: [initialMask],
  activeMaskId: initialMask.id,
  brushSize: 28,
  compareMode: false,
  compareSplit: 0.5,
  filters: cloneFilters(),
  filterScope: "whole",
  showMaskOverlay: true,
  exporting: false,
  exportProgress: 0,
  history: [],
  future: [],
  panels: {
    maskList: true,
    maskTransform: true,
    colorCorrection: true,
    maskPresets: true,
  },
  exportFormat: "png",
  exportRes: "source",
};

const listeners = new Set();

export function getState() {
  return state;
}

export function getActiveMask() {
  return state.masks.find((m) => m.id === state.activeMaskId) || state.masks[0] || null;
}

export function getMask() {
  return getActiveMask();
}

export function getDefaultMask() {
  return {
    id: createMaskId(),
    name: `Mask ${state.masks.length + 1}`,
    shape: "ellipse",
    x: 420,
    y: 180,
    w: 300,
    h: 200,
    rotation: 15,
    feather: 25,
    opacity: 100,
    lockedAspect: true,
    locked: false,
    visible: true,
  };
}

export function getDefaultMedia() {
  return clone(DEFAULT_MEDIA);
}

export function getDefaultFilters() {
  return cloneFilters();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  for (const fn of listeners) fn(state);
}

export function setState(patch, { silent = false } = {}) {
  const next = typeof patch === "function" ? patch(state) : patch;
  Object.assign(state, next);
  if (!silent) notify();
}

export function updateMask(partial, { recordHistory = false, silent = false, id = null } = {}) {
  if (recordHistory) pushHistory();
  const targetId = id || state.activeMaskId;
  const idx = state.masks.findIndex((m) => m.id === targetId);
  if (idx < 0) return;
  state.masks[idx] = { ...state.masks[idx], ...partial };
  if (!silent) notify();
}

export function setFilterScope(scope, { recordHistory = true, silent = false } = {}) {
  const next = scope === "mask" ? "mask" : "whole";
  if (state.filterScope === next) return;
  if (recordHistory) pushHistory();
  state.filterScope = next;
  if (!silent) notify();
}

export function updateFilters(partial, { recordHistory = false, silent = false } = {}) {
  if (recordHistory) pushHistory();
  state.filters = { ...state.filters, ...partial };
  if (!silent) notify();
}

export function resetFilters({ recordHistory = true, silent = false } = {}) {
  if (recordHistory) pushHistory();
  state.filters = cloneFilters();
  if (!silent) notify();
}

export function applyFilterPreset(name, { recordHistory = true, silent = false } = {}) {
  const preset = FILTER_PRESETS[name];
  if (!preset) return;
  if (recordHistory) pushHistory();
  state.filters = cloneFilters(preset);
  if (!silent) notify();
}

export function setActiveMask(id, { silent = false } = {}) {
  if (!state.masks.some((m) => m.id === id)) return;
  state.activeMaskId = id;
  if (!silent) notify();
}

export function addMask(partial = {}, { recordHistory = true, silent = false } = {}) {
  if (recordHistory) pushHistory();
  const mask = {
    ...getDefaultMask(),
    ...partial,
  };
  if (!partial.name) mask.name = `Mask ${state.masks.length + 1}`;
  state.masks.push(mask);
  state.activeMaskId = mask.id;
  if (!silent) notify();
  return mask;
}

export function removeMask(id, { recordHistory = true, silent = false } = {}) {
  if (state.masks.length <= 1) return;
  if (recordHistory) pushHistory();
  state.masks = state.masks.filter((m) => m.id !== id);
  deletePaint(id);
  if (state.activeMaskId === id) {
    state.activeMaskId = state.masks[state.masks.length - 1].id;
  }
  if (!silent) notify();
}

export function pushHistory() {
  state.history.push(snapshot());
  if (state.history.length > 40) state.history.shift();
  state.future = [];
}

export function undo() {
  if (!state.history.length) return;
  state.future.push(snapshot());
  applySnapshot(state.history.pop());
  notify();
}

export function redo() {
  if (!state.future.length) return;
  state.history.push(snapshot());
  applySnapshot(state.future.pop());
  notify();
}

export function resetMask() {
  pushHistory();
  for (const m of state.masks) deletePaint(m.id);
  const mask = makeDefaultMask();
  state.masks = [mask];
  state.activeMaskId = mask.id;
  state.eraseApplied = false;
  state.compareMode = false;
  state.filters = cloneFilters();
  state.filterScope = "whole";
  notify();
}

export function clearActiveBrush() {
  const mask = getActiveMask();
  if (!mask || mask.shape !== "brush") return;
  pushHistory();
  clearPaint(mask.id);
  notify();
}
