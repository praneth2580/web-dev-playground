const DEFAULT_MASK = Object.freeze({
  x: 420,
  y: 180,
  w: 300,
  h: 200,
  rotation: 15,
  feather: 25,
  opacity: 100,
  shape: "ellipse",
  lockedAspect: true,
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

const state = {
  tool: "select",
  zoom: 1,
  playing: false,
  playhead: 4.5,
  cursor: { x: 420, y: 180, visible: true },
  eraseApplied: false,
  projectName: "Untitled_Sequence_01",
  media: clone(DEFAULT_MEDIA),
  mask: clone(DEFAULT_MASK),
  history: [],
  future: [],
  panels: {
    maskTransform: true,
    colorCorrection: false,
    maskPresets: false,
  },
  exportFormat: "png",
  exportRes: "source",
};

const listeners = new Set();

export function getState() {
  return state;
}

export function getDefaultMask() {
  return clone(DEFAULT_MASK);
}

export function getDefaultMedia() {
  return clone(DEFAULT_MEDIA);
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

export function updateMask(partial, { recordHistory = false, silent = false } = {}) {
  if (recordHistory) pushHistory();
  state.mask = { ...state.mask, ...partial };
  if (!silent) notify();
}

export function pushHistory() {
  state.history.push(clone(state.mask));
  if (state.history.length > 50) state.history.shift();
  state.future = [];
}

export function undo() {
  if (!state.history.length) return;
  state.future.push(clone(state.mask));
  state.mask = state.history.pop();
  notify();
}

export function redo() {
  if (!state.future.length) return;
  state.history.push(clone(state.mask));
  state.mask = state.future.pop();
  notify();
}

export function resetMask() {
  pushHistory();
  state.mask = clone(DEFAULT_MASK);
  state.eraseApplied = false;
  notify();
}
