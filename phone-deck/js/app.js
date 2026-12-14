import { settings, ACCENTS } from './settings.js';
import { Slider, throttle } from './slider.js';
import { PhoneDeckClient } from './bridge.js';
import { DemoBridge } from './demo.js';
import { ScreenManager } from './screen.js';

// Driving surface: every action needed on the road is one tap on the main screen. The screen
// changes its *mode* (media → ringing → call) instead of the user navigating anywhere.
// Anything that needs reading, choosing or fine adjustment lives in the parked-controls sheet.

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ───────── State ───────── */

const state = {
  media: { sessions: [], current: null },
  volume: { streams: {}, ringer: 'normal' },
  call: { state: 'idle' },
  caps: {},
};
const arts = new Map(); // artKey → data URL (small LRU)
let link = null;
let linkStatus = 'idle';
let mode = 'media'; // media | ringing | call
let optimisticPlaying = null; // { value, until } — instant feedback before the bridge confirms
let moving = false;

const STREAMS = [
  { key: 'music', label: 'Media' },
  { key: 'call', label: 'Call' },
  { key: 'ring', label: 'Ring' },
  { key: 'notification', label: 'Alerts' },
  { key: 'alarm', label: 'Alarm' },
];

/* ───────── Helpers ───────── */

function fmt(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function buzz(pattern = 12) {
  if (settings.get().haptics && navigator.vibrate) navigator.vibrate(pattern);
}

let toastTimer;
function toast(text, ms = 2600) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), ms);
}

/** Large centred glyph + word: confirms an action in peripheral vision, no reading needed. */
let flashTimer;
function flash(icon, word) {
  const el = $('#flash');
  $('use', el).setAttribute('href', `#${icon}`);
  $('span', el).textContent = word;
  el.classList.add('is-on');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.classList.remove('is-on'), 750);
}

function send(cmd) {
  if (!link || !link.send(cmd)) {
    toast(['unpaired', 'revoked', 'pair-failed', 'pairing'].includes(linkStatus) ? 'Pair with the bridge first' : 'Bridge not connected');
    buzz([30, 40, 30]);
    return false;
  }
  return true;
}

function svgUse(id) {
  return `<svg class="i"><use href="#${id}"/></svg>`;
}

function isOnline() {
  return linkStatus === 'online' || linkStatus === 'demo';
}

function granted(scope) {
  if (linkStatus === 'demo') return true;
  return (link?.scopes || []).includes(scope);
}

/* ───────── Link (bridge / demo) ───────── */

let pendingTicket = null; // one-time pairing link from the bridge app (#ticket=…)

function startLink() {
  link?.close();
  const s = settings.get();
  if (s.demo) {
    link = new DemoBridge();
  } else {
    link = new PhoneDeckClient({
      port: s.port,
      name: 'Phone Deck web app',
      scopes: ['media', 'volume', 'calls'],
      credentials: s.creds,
      ticket: pendingTicket,
    });
    pendingTicket = null;
    link.addEventListener('paired', (e) => {
      settings.set({ creds: { clientId: e.detail.clientId, token: e.detail.token } });
      toast('Access approved');
    });
    link.addEventListener('revoked', () => settings.set({ creds: null }));
    link.addEventListener('pairing', (e) => showPairingCode(e.detail.code, e.detail.expiresIn));
    link.addEventListener('pair-failed', (e) => pairFailed(e.detail.reason));
  }
  link.addEventListener('status', (e) => setLinkStatus(e.detail));
  link.addEventListener('message', (e) => onMessage(e.detail));
  link.connect();
  $('#demo-call-row').hidden = !s.demo;
}

const LINK_LABELS = {
  idle: 'Starting…',
  connecting: 'Connecting…',
  online: 'Connected',
  demo: 'Demo',
  offline: 'Bridge offline',
  unpaired: 'Not paired',
  pairing: 'Waiting for approval',
  'pair-failed': 'Not approved',
  revoked: 'Access revoked',
  paused: 'Paused on phone',
  'rate-limited': 'Too many attempts',
};

const PAIR_FAILURES = {
  denied: 'Access was denied on the phone.',
  expired: 'The request timed out — nobody approved it on the phone.',
  busy: 'Another app is waiting for approval. Try again in a minute.',
  cooldown: 'Access was recently denied. Wait 10 minutes before asking again.',
  'rate-limited': 'Too many requests. Wait a few minutes and try again.',
  'pairing-disabled': 'New access requests are turned off in Phone Deck Bridge (Security).',
  paused: 'The bridge is paused. Resume it in Phone Deck Bridge.',
};

let pairCountdown = null;
function showPairingCode(code, expiresIn = 60) {
  $('#pair-code').textContent = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
  $('#pair-wait').hidden = false;
  $('#pair-start').hidden = true;
  const until = Date.now() + expiresIn * 1000;
  clearInterval(pairCountdown);
  const tick = () => {
    const left = Math.max(0, Math.round((until - Date.now()) / 1000));
    $('#pair-expiry').textContent = `Expires in ${left}s`;
    if (!left) clearInterval(pairCountdown);
  };
  tick();
  pairCountdown = setInterval(tick, 1000);
  buzz(20);
}

function hidePairingCode() {
  clearInterval(pairCountdown);
  $('#pair-wait').hidden = true;
  $('#pair-start').hidden = false;
}

function pairFailed(reason) {
  hidePairingCode();
  const st = $('#setup-status');
  st.textContent = PAIR_FAILURES[reason] || `Pairing failed (${reason}).`;
  st.classList.add('is-error');
}

function setLinkStatus(status) {
  const prev = linkStatus;
  linkStatus = status;
  $('#link-chip').dataset.state = status;
  $('#link-label').textContent = LINK_LABELS[status] || status;
  $('#app').classList.toggle('is-offline', !isOnline());

  const s = settings.get();
  const unpairedStates = ['unpaired', 'pairing', 'pair-failed', 'revoked'];
  $('#setup').hidden = s.demo || !unpairedStates.includes(status) && !(status === 'connecting' && link?.mode === 'pair');
  if (status !== 'pairing') hidePairingCode();

  const st = $('#setup-status');
  if (status === 'revoked') {
    st.textContent = 'This app’s access was revoked on the phone. Request access again to continue.';
    st.classList.add('is-error');
  } else if (status === 'connecting' && link?.mode === 'pair') {
    st.textContent = 'Contacting the bridge…';
    st.classList.remove('is-error');
  } else if (status !== 'pair-failed') {
    st.textContent = '';
    st.classList.remove('is-error');
  }
  if (status === 'offline' && link?.mode === 'pair') {
    st.textContent = 'Couldn’t reach Phone Deck Bridge on this phone. Is it installed and running?';
    st.classList.add('is-error');
  }

  if (!isOnline()) state.call = { state: 'idle' }; // never show a stale call from a dead connection
  if (status === 'online' && prev !== 'online') buzz(10);
  if (prev === 'online' && status !== 'online') buzz([30, 40, 30]); // felt, not read
  render();
  renderBridgeInfo();
}

function onMessage(m) {
  switch (m.type) {
    case 'state': {
      const prevTrack = state.media.current?.title;
      for (const k of ['media', 'volume', 'call', 'caps']) if (m[k]) state[k] = m[k];
      if (m.media) optimisticPlaying = null;
      if (m.media && state.media.current?.title !== prevTrack) screen.wake();
      render();
      break;
    }
    case 'art':
      arts.set(m.key, m.data);
      if (arts.size > 24) arts.delete(arts.keys().next().value);
      renderArt();
      break;
    case 'error':
      toast(m.message || (m.code === 'forbidden' ? 'Not permitted' : 'Bridge error'));
      break;
    case 'toast':
      toast(m.message || 'Bridge error');
      break;
  }
}

/* ───────── Rendering ───────── */

function render() {
  renderMode();
  renderGlance();
  renderPad();
  renderParked();
}

function renderMode() {
  const c = state.call || { state: 'idle' };
  const next = c.state === 'ringing' ? 'ringing' : c.state === 'active' ? 'call' : 'media';
  if (next === mode) return;
  const prev = mode;
  mode = next;
  $('#app').dataset.mode = mode;
  screen.setBlocked(mode !== 'media');
  if (mode === 'ringing') {
    buzz([40, 60, 40]);
    // A call always wins: close anything that could cover the answer button.
    for (const d of $$('dialog[open]')) d.close();
  }
  if (prev === 'call' && mode === 'media') buzz(20);
  clearInterval(callClock);
  callClock = mode === 'call' ? setInterval(renderGlance, 1000) : null;
}
let callClock = null;

function currentPosition(cur) {
  if (!cur) return 0;
  let pos = cur.position || 0;
  if (playing(cur) && cur.positionAt) pos += (Date.now() - cur.positionAt) * (cur.speed || 1);
  return cur.duration ? Math.min(pos, cur.duration) : pos;
}

function playing(cur) {
  if (optimisticPlaying && optimisticPlaying.until > Date.now()) return optimisticPlaying.value;
  return !!cur?.playing;
}

function setText(sel, text) {
  const el = $(sel);
  if (el.textContent !== text) el.textContent = text;
}

function renderGlance() {
  const c = state.call || {};
  if (mode === 'ringing') {
    setText('#kicker', 'Incoming call');
    setText('#title', c.name || c.number || 'Unknown caller');
    setText('#subtitle', c.name && c.number ? c.number : '');
    return;
  }
  if (mode === 'call') {
    setText('#kicker', c.muted ? 'On call · muted' : 'On call');
    setText('#title', c.name || c.number || 'Unknown');
    setText('#subtitle', c.since ? fmt(Date.now() - c.since) : 'Connecting…');
    return;
  }

  const cur = state.media.current;
  const sessions = state.media.sessions || [];
  if (!isOnline()) {
    setText('#kicker', LINK_LABELS[linkStatus] || 'Offline');
    setText('#title', cur?.title || 'Not connected');
    setText('#subtitle', cur ? [cur.artist].filter(Boolean).join('') : 'Open Phone Deck Bridge on the phone');
  } else if (!granted('media')) {
    setText('#kicker', 'Media');
    setText('#title', 'Not allowed');
    setText('#subtitle', 'Grant “Media” in Phone Deck Bridge');
  } else if (state.caps.media === false && !cur) {
    setText('#kicker', 'Setup needed');
    setText('#title', 'Notification access');
    setText('#subtitle', 'Enable it in the bridge app');
  } else {
    setText('#kicker', cur?.app || (sessions.length ? 'Choose an app when parked' : 'No media app'));
    setText('#title', cur?.title || 'Nothing playing');
    setText('#subtitle', cur ? cur.artist || cur.album || '' : 'Start music in any app');
  }
  renderProgress();
  renderArt();
  updateMediaSession();
}

function renderProgress() {
  const cur = state.media.current;
  const dur = cur?.duration || 0;
  const pos = currentPosition(cur);
  $('#line-fill').style.width = dur ? `${Math.min(100, (pos / dur) * 100)}%` : '0%';
  if (seekSlider && $('#settings').open) {
    seekSlider.setRange(0, dur || 1);
    if (!seekSlider.dragging) seekSlider.set(pos);
    setText('#pos', fmt(seekSlider.dragging ? seekSlider.value : pos));
    setText('#dur', dur ? fmt(dur) : '--:--');
  }
}

function renderArt() {
  const cur = state.media.current;
  const img = $('#art-img');
  const src = cur?.artKey ? arts.get(cur.artKey) : null;
  if (src) {
    if (img.src !== src) img.src = src;
    img.hidden = false;
  } else {
    img.hidden = true;
    img.removeAttribute('src');
  }
}

function renderPad() {
  const online = isOnline();
  const cur = state.media.current;
  const a = cur?.actions || {};
  const mediaOk = online && granted('media');

  // Media
  const isPlaying = playing(cur);
  const play = $('#play-btn');
  play.innerHTML = svgUse(isPlaying ? 'i-pause' : 'i-play') + `<span>${isPlaying ? 'Pause' : 'Play'}</span>`;
  play.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
  play.disabled = !mediaOk; // with no session the bridge sends a media key that resumes the last player
  $('[data-act="prev"]').disabled = !mediaOk || !cur || a.prev === false;
  $('[data-act="next"]').disabled = !mediaOk || !cur || a.next === false;

  // Calls
  const c = state.call || {};
  const mute = $('#call-mute');
  mute.setAttribute('aria-pressed', String(!!c.muted));
  mute.innerHTML = svgUse(c.muted ? 'i-mic-off' : 'i-mic') + `<span>${c.muted ? 'Muted' : 'Mute'}</span>`;
  $('#call-speaker').setAttribute('aria-pressed', String(!!c.speaker));
  $('#ring-silence').disabled = !!c.silenced;
  $('#ring-answer').disabled = state.caps.answer === false;

  // Volume: media volume normally, call volume during a call.
  const stream = mode === 'call' ? 'call' : 'music';
  const v = state.volume.streams?.[stream];
  const volOk = online && granted('volume') && !!v;
  for (const t of $$('.t-vdown, .t-vup')) {
    t.disabled = !volOk;
    $('.vol-name', t).textContent = stream === 'call' ? 'Call vol' : 'Volume';
    $('.vol-num', t).textContent = v ? (v.muted ? '0' : String(v.level)) : '–';
    const segs = $('.segs', t);
    segs.style.setProperty('--n', String(v?.max || 15));
    segs.style.setProperty('--v', v ? String((v.muted ? 0 : v.level) / (v.max || 15)) : '0');
  }
  $('.t-vdown').setAttribute('aria-label', `${stream === 'call' ? 'Call volume' : 'Volume'} down`);
  $('.t-vup').setAttribute('aria-label', `${stream === 'call' ? 'Call volume' : 'Volume'} up`);
}

function renderParked() {
  if (!$('#settings').open) return;
  renderSessions();
  renderMixer();
  renderProgress();
  for (const g of $$('#settings [data-scope]')) g.hidden = isOnline() && !granted(g.dataset.scope);
}

function renderMixer() {
  const { streams = {}, ringer } = state.volume;
  for (const s of STREAMS) {
    const ch = mixer.get(s.key);
    const v = streams[s.key];
    ch.el.hidden = !v;
    if (!v) continue;
    ch.slider.setRange(v.min || 0, v.max);
    if (!ch.slider.dragging) {
      ch.slider.set(v.muted ? 0 : v.level);
      ch.value.textContent = v.muted ? 'off' : String(v.level);
    }
    ch.mute.setAttribute('aria-pressed', String(!!v.muted || v.level === 0));
    ch.mute.innerHTML = svgUse(v.muted || v.level === 0 ? 'i-vol-mute' : 'i-vol');
  }
  for (const b of $$('[data-ringer]')) {
    b.setAttribute('aria-checked', String(b.dataset.ringer === ringer));
    b.disabled = !isOnline() || (b.dataset.ringer === 'silent' && state.caps.dnd === false && ringer !== 'silent');
  }
}

function renderSessions() {
  const list = $('#session-list');
  const sessions = state.media.sessions || [];
  const curId = state.media.current?.id;
  if (!sessions.length) {
    list.innerHTML = '<li class="session-empty">No apps are playing media right now.</li>';
    return;
  }
  list.innerHTML = '';
  for (const s of sessions) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-current', String(s.id === curId));
    b.innerHTML = `<span class="ph"></span><span class="s-text"><span class="s-app"></span><span class="s-title"></span></span>${s.playing ? '<span class="s-state">Playing</span>' : ''}`;
    if (s.icon) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = s.icon;
      b.querySelector('.ph').replaceWith(img);
    }
    b.querySelector('.s-app').textContent = s.app || s.pkg;
    b.querySelector('.s-title').textContent = s.title || '';
    b.addEventListener('click', () => { send({ type: 'session', id: s.id }); buzz(); });
    li.append(b);
    list.append(li);
  }
}

/** Mirror the remote track into this page's Media Session, so OS controls (lock screen,
 * steering-wheel / headset buttons via Bluetooth) also drive the remote app. */
function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const cur = state.media.current;
  if (!cur) {
    navigator.mediaSession.metadata = null;
    return;
  }
  const art = cur.artKey && arts.get(cur.artKey);
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: cur.title || '',
      artist: cur.artist || '',
      album: cur.album || '',
      artwork: art ? [{ src: art, sizes: '512x512' }] : [],
    });
  } catch { /* unsupported */ }
}

/* ───────── Actions (the only things reachable while driving) ───────── */

function doAction(act) {
  const cur = state.media.current;
  const c = state.call || {};
  switch (act) {
    case 'toggle': {
      const next = !playing(cur);
      if (!send({ type: 'media', action: 'toggle', id: cur?.id })) return;
      optimisticPlaying = { value: next, until: Date.now() + 1500 };
      renderPad();
      flash(next ? 'i-play' : 'i-pause', next ? 'Play' : 'Paused');
      buzz(18);
      break;
    }
    case 'next':
    case 'prev':
      if (!send({ type: 'media', action: act, id: cur?.id })) return;
      flash(act === 'next' ? 'i-next' : 'i-prev', act === 'next' ? 'Next' : 'Previous');
      buzz(12);
      break;
    case 'vol-up':
    case 'vol-down': {
      const stream = mode === 'call' ? 'call' : 'music';
      const dir = act === 'vol-up' ? 1 : -1;
      if (!send({ type: 'volume', stream, step: dir })) return;
      // Optimistic local update so the number/meter respond instantly.
      const v = state.volume.streams?.[stream];
      if (v) {
        const base = v.muted ? 0 : v.level;
        v.level = Math.max(v.min || 0, Math.min(v.max, base + dir));
        v.muted = false;
        renderPad();
        flash(v.level === 0 ? 'i-vol-mute' : dir > 0 ? 'i-plus' : 'i-minus', `${stream === 'call' ? 'Call ' : ''}${v.level} / ${v.max}`);
        buzz(v.level === v.max || v.level === (v.min || 0) ? [10, 40, 10] : 6); // double tick at the ends
      }
      break;
    }
    case 'answer':
      if (send({ type: 'call', action: 'answer' })) { flash('i-phone-fill', 'Answering'); buzz(25); }
      break;
    case 'decline':
      if (send({ type: 'call', action: 'decline' })) { flash('i-hangup', 'Declined'); buzz(25); }
      break;
    case 'silence':
      if (send({ type: 'call', action: 'silence' })) { flash('i-bell-off', 'Silenced'); buzz(10); }
      break;
    case 'end':
      if (send({ type: 'call', action: 'end' })) { flash('i-hangup', 'Call ended'); buzz(25); }
      break;
    case 'mute':
      if (send({ type: 'call', action: 'mute', on: !c.muted })) { flash(c.muted ? 'i-mic' : 'i-mic-off', c.muted ? 'Mic on' : 'Muted'); buzz(10); }
      break;
    case 'speaker':
      if (send({ type: 'call', action: 'speaker', on: !c.speaker })) { flash('i-speaker', c.speaker ? 'Speaker off' : 'Speaker on'); buzz(10); }
      break;
  }
}

/** Volume tiles repeat while held, so a big change never needs repeated aiming. */
function bindRepeat(btn, act) {
  let delay, repeat;
  const stop = () => { clearTimeout(delay); clearInterval(repeat); btn.classList.remove('is-pressed'); };
  btn.addEventListener('pointerdown', (e) => {
    if (btn.disabled || e.button !== 0) return;
    btn.setPointerCapture?.(e.pointerId);
    btn.classList.add('is-pressed');
    doAction(act);
    delay = setTimeout(() => { repeat = setInterval(() => doAction(act), 220); }, 450);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, stop);
  btn.addEventListener('click', (e) => { if (e.detail === 0) doAction(act); }); // keyboard / switch access
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** Horizontal swipe across the now-playing area: previous / next without aiming at a button. */
function bindSwipe(el) {
  let start = null;
  const text = $('.glance-text', el);
  el.addEventListener('pointerdown', (e) => {
    if (mode !== 'media' || !settings.get().swipe || e.pointerType === 'mouse' && e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    el.classList.add('is-swiping');
  });
  el.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > Math.abs(e.clientY - start.y)) text.style.transform = `translateX(${Math.max(-60, Math.min(60, dx * 0.4))}px)`;
  });
  const end = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    el.classList.remove('is-swiping');
    text.style.transform = '';
    const threshold = Math.min(90, innerWidth * 0.18);
    if (e.type === 'pointerup' && Math.abs(dx) > threshold && Math.abs(dx) > Math.abs(dy) * 1.5) {
      doAction(dx < 0 ? 'next' : 'prev');
      if (!settings.get().swipeLearned) settings.set({ swipeLearned: true });
    }
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

/* ───────── Parked controls: press-and-hold to open, optionally locked while moving ───────── */

function openParked() {
  if (moving && settings.get().motionLock) {
    toast('Parked controls are locked while driving');
    buzz([30, 40, 30]);
    return;
  }
  renderAwake();
  renderBridgeInfo();
  $('#settings').showModal();
  renderParked();
}

function bindHold(btn, ms, fn) {
  let timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; btn.classList.remove('is-holding'); };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    btn.classList.add('is-holding');
    timer = setTimeout(() => { cancel(); buzz(15); fn(); }, ms);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, () => {
    if (timer && ev === 'pointerup') toast('Press and hold for settings', 1600);
    cancel();
  });
  btn.addEventListener('click', (e) => { if (e.detail === 0) fn(); }); // keyboard activation
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** Motion detection from GPS speed (only when the user turns "lock while moving" on). */
let geoWatch = null;
let stillSince = 0;
function syncMotionWatch() {
  const want = settings.get().motionLock && 'geolocation' in navigator && document.visibilityState === 'visible';
  if (want && geoWatch === null) {
    geoWatch = navigator.geolocation.watchPosition(onPosition, () => setMoving(false), {
      enableHighAccuracy: true, maximumAge: 2000, timeout: 20000,
    });
  } else if (!want && geoWatch !== null) {
    navigator.geolocation.clearWatch(geoWatch);
    geoWatch = null;
    setMoving(false);
  }
}
function onPosition(pos) {
  const speed = pos.coords.speed; // m/s, null when unknown
  if (speed == null) return;
  if (speed > 2.8) { stillSince = 0; setMoving(true); }          // > ~10 km/h
  else if (speed < 1.2) {                                       // < ~4 km/h for 8 s → stopped
    stillSince ||= Date.now();
    if (Date.now() - stillSince > 8000) setMoving(false);
  }
}
function setMoving(flag) {
  if (moving === flag) return;
  moving = flag;
  $('#moving-pill').hidden = !moving;
  $('#park-btn').classList.toggle('is-locked', moving && settings.get().motionLock);
  if (moving && settings.get().motionLock && $('#settings').open) {
    $('#settings').close();
    toast('Parked controls closed — you’re moving');
  }
}

/* ───────── Settings ───────── */

function applySettings(s) {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = s.theme === 'system' ? (dark ? 'amoled' : 'light') : s.theme;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.setProperty('--accent', s.accent);
  const meta = { amoled: '#000000', dim: '#111215', light: '#f2f2f4' }[theme];
  $('meta[name="theme-color"]').setAttribute('content', meta);
  document.body.classList.toggle('swipe-on', !!s.swipe);
  document.body.classList.toggle('swipe-learned', !!s.swipeLearned);
  document.body.classList.toggle('no-art', !s.showArt);

  for (const group of $$('.seg-set[data-setting]')) {
    const key = group.dataset.setting;
    for (const b of $$('button', group)) b.setAttribute('aria-pressed', String(String(s[key]) === b.dataset.value));
  }
  for (const input of $$('input[type="checkbox"][data-setting]')) input.checked = !!s[input.dataset.setting];
  for (const b of $$('#accents button')) b.setAttribute('aria-pressed', String(b.dataset.color === s.accent));

  screen.configure({ keepAwake: s.keepAwake, ambientAfter: Number(s.ambientAfter), burnIn: s.burnIn });
  syncMotionWatch();
}

function renderAwake() {
  $('#wake-note').textContent = screen.describe();
}

function renderBridgeInfo() {
  const s = settings.get();
  const el = $('#bridge-info');
  if (s.demo) el.textContent = 'Demo mode — nothing on your phone is being controlled.';
  else if (!s.creds) el.textContent = 'Not paired yet.';
  else {
    const scopes = (link?.scopes || []).map((x) => x[0].toUpperCase() + x.slice(1)).join(', ') || 'none';
    el.textContent = `ws://127.0.0.1:${s.port} · ${LINK_LABELS[linkStatus] || linkStatus} · Access: ${scopes}. Change it in Phone Deck Bridge → Approved apps.`;
  }
}

/* ───────── Wiring ───────── */

const screen = new ScreenManager({ appEl: $('#app'), clockEl: $('#clock') });
screen.addEventListener('change', renderAwake);

let seekSlider;
const mixer = new Map();

function initControls() {
  // Driving surface
  for (const b of $$('.pad [data-act]')) {
    const act = b.dataset.act;
    if (act === 'vol-up' || act === 'vol-down') bindRepeat(b, act);
    else b.addEventListener('click', () => doAction(act));
  }
  bindSwipe($('#glance'));
  bindHold($('#park-btn'), 700, openParked);
  $('#link-chip').addEventListener('click', () => {
    if (!isOnline()) { link?.nudge(); toast('Retrying…'); }
  });

  // Parked: seek
  seekSlider = new Slider($('#seek'), {
    min: 0, max: 1, step: 1000,
    format: fmt,
    onInput: (v) => { $('#pos').textContent = fmt(v); },
    onChange: (v) => {
      const cur = state.media.current;
      if (!cur) return;
      send({ type: 'media', action: 'seek', position: Math.round(v), id: cur.id });
      cur.position = v;
      cur.positionAt = Date.now();
      buzz(8);
    },
  });

  // Parked: mixer
  const volSender = throttle((stream, level) => send({ type: 'volume', stream, level }), 90);
  const mixEl = $('#mixer');
  for (const s of STREAMS) {
    const el = document.createElement('div');
    el.className = 'channel';
    el.innerHTML = `
      <span class="channel-label">${s.label}</span>
      <div class="slider slider-h" role="slider" tabindex="0" aria-label="${s.label} volume">
        <div class="track"><div class="fill"></div></div><div class="thumb"></div>
      </div>
      <span class="channel-value">–</span>
      <button class="icon-btn" type="button" aria-label="Mute ${s.label}">${svgUse('i-vol')}</button>`;
    mixEl.append(el);
    const value = $('.channel-value', el);
    const slider = new Slider($('.slider', el), {
      max: 15,
      onInput: (v) => { value.textContent = String(v); volSender(s.key, v); },
      onChange: (v) => { send({ type: 'volume', stream: s.key, level: v }); buzz(6); },
    });
    const mute = $('button', el);
    mute.addEventListener('click', () => {
      const st = state.volume.streams?.[s.key];
      if (!st) return;
      send({ type: 'volume', stream: s.key, mute: !(st.muted || st.level === 0) });
      buzz(10);
    });
    mixer.set(s.key, { el, slider, value, mute });
  }
  for (const b of $$('[data-ringer]')) {
    b.addEventListener('click', () => { send({ type: 'ringer', mode: b.dataset.ringer }); buzz(10); });
  }

  for (const d of $$('dialog')) {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // tap backdrop to close
    for (const c of $$('[data-close]', d)) c.addEventListener('click', () => d.close());
  }

  // Settings controls
  for (const group of $$('.seg-set[data-setting]')) {
    const key = group.dataset.setting;
    for (const b of $$('button', group)) {
      b.addEventListener('click', () => {
        const raw = b.dataset.value;
        settings.set({ [key]: /^\d+$/.test(raw) ? Number(raw) : raw });
        buzz(6);
      });
    }
  }
  for (const input of $$('input[type="checkbox"][data-setting]')) {
    input.addEventListener('change', () => settings.set({ [input.dataset.setting]: input.checked }));
  }
  const acc = $('#accents');
  for (const c of ACCENTS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.color = c;
    b.style.setProperty('--c', c);
    b.setAttribute('aria-label', `Accent ${c}`);
    b.addEventListener('click', () => settings.set({ accent: c }));
    acc.append(b);
  }

  $('#fullscreen-btn').addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch { toast('Full screen is not available here'); }
  });

  $('#demo-call-btn').addEventListener('click', () => {
    $('#settings').close();
    link?.simulateCall?.();
  });

  $('#unpair-btn').addEventListener('click', () => {
    link?.forget?.(); // asks the bridge to delete this app's access
    settings.set({ creds: null, demo: false });
    startLink();
    $('#settings').close();
  });

  // Pairing
  $('#pair-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const port = parseInt($('#pair-port').value, 10) || 8765;
    if (port !== settings.get().port || settings.get().demo) settings.set({ port, demo: false });
    link?.requestPairing?.();
  });
  $('#pair-cancel').addEventListener('click', () => {
    hidePairingCode();
    startLink(); // drops the pending request
  });
  $('#demo-btn').addEventListener('click', () => settings.set({ demo: true }));

  // Keyboard / Bluetooth remotes
  window.addEventListener('keydown', (e) => {
    if (e.target.closest('input, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === ' ' || k === 'k') { e.preventDefault(); doAction(mode === 'ringing' ? 'answer' : mode === 'call' ? 'end' : 'toggle'); }
    else if (k === 'n' || k === 'MediaTrackNext') doAction('next');
    else if (k === 'p' || k === 'MediaTrackPrevious') doAction('prev');
    else if (k === 'ArrowUp') { e.preventDefault(); doAction('vol-up'); }
    else if (k === 'ArrowDown') { e.preventDefault(); doAction('vol-down'); }
  });

  // Media Session: steering-wheel / headset / lock-screen buttons forward to the remote app.
  if ('mediaSession' in navigator) {
    const map = { play: 'play', pause: 'pause', previoustrack: 'prev', nexttrack: 'next', seekbackward: 'rewind', seekforward: 'forward' };
    for (const [action, cmd] of Object.entries(map)) {
      try { navigator.mediaSession.setActionHandler(action, () => send({ type: 'media', action: cmd })); } catch { /* unsupported */ }
    }
  }

  $('#settings').addEventListener('close', () => screen.wake());

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') link?.nudge();
    syncMotionWatch();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applySettings(settings.get()));
}

/** One-time pairing link from the bridge app: …/phone-deck/#ticket=…&port=8765 */
function consumePairingHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.has('demo')) {
    history.replaceState(null, '', location.pathname + location.search);
    settings.set({ demo: true });
    return true;
  }
  const ticket = h.get('ticket');
  if (!ticket) return false;
  const port = parseInt(h.get('port'), 10) || 8765;
  history.replaceState(null, '', location.pathname + location.search); // never leave it in history
  settings.set({ creds: null, port, demo: false });
  pendingTicket = ticket; // set after settings.set so a settings-triggered restart can't consume it
  return true;
}

function init() {
  initControls();
  $('#pair-port').value = settings.get().port || 8765;
  consumePairingHash();
  applySettings(settings.get());
  settings.subscribe((next, prev) => {
    applySettings(next);
    // Credentials are saved by the link itself on 'paired', so only demo/port changes restart it.
    if (next.demo !== prev.demo || next.port !== prev.port) startLink();
    if (next.motionLock !== prev.motionLock) $('#park-btn').classList.toggle('is-locked', moving && next.motionLock);
    renderAwake();
    renderBridgeInfo();
  });
  window.addEventListener('hashchange', () => { if (consumePairingHash()) startLink(); });
  startLink();
  render();

  // Advance the progress line between bridge updates (cheap; no layout thrash).
  setInterval(() => {
    if (document.visibilityState === 'visible' && mode === 'media') renderProgress();
  }, 1000);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
