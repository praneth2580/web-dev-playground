// Persistent user preferences (localStorage) with change subscriptions.

const KEY = 'phone-deck:settings:v1';

export const ACCENTS = ['#bef264', '#5eead4', '#7dd3fc', '#c4b5fd', '#fb7185', '#fbbf24'];

const DEFAULTS = {
  theme: 'amoled',        // amoled | dim | light | system
  accent: ACCENTS[0],
  keepAwake: 'off',       // off | on | charging
  ambientAfter: 60,       // seconds without input before the screen dims (0 = never)
  burnIn: true,           // drift UI a few pixels over time
  haptics: true,
  swipe: true,            // swipe across the now-playing info for previous / next
  swipeLearned: false,    // hide the swipe hint once the user has used it
  showArt: true,
  motionLock: false,      // lock the parked-controls panel while GPS says the car is moving
  demo: false,
  port: 8765,
  creds: null,            // { clientId, token } issued by the bridge after the user approved this app
};

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

const listeners = new Set();
let current = load();

export const settings = {
  get: () => current,
  set(patch) {
    const prev = current;
    current = { ...current, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
    for (const fn of listeners) fn(current, prev);
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
