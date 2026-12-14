// A simulated bridge so the UI can be explored on any device (or on desktop) without the
// Android helper. It speaks exactly the same protocol as the real bridge.

const TRACKS = {
  tunes: [
    { title: 'Night Drive', artist: 'Lumen Fields', album: 'Afterglow', duration: 214000, hue: 265 },
    { title: 'Paper Planes at Dawn', artist: 'The Quiet Hours', album: 'Low Tide', duration: 187000, hue: 20 },
    { title: 'Concrete Garden', artist: 'Mira Okafor', album: 'Sidewalk Bloom', duration: 241000, hue: 140 },
    { title: 'Static Hearts', artist: 'Neon Harbor', album: 'Signal Lost', duration: 199000, hue: 200 },
  ],
  pods: [
    { title: 'Ep. 42 — Why sleep matters', artist: 'Curious Minds', album: 'Curious Minds', duration: 2735000, hue: 45 },
  ],
};

function artFor(t) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${t.hue} 70% 55%)"/><stop offset="1" stop-color="hsl(${(t.hue + 60) % 360} 70% 18%)"/>
    </linearGradient></defs>
    <rect width="400" height="400" fill="url(#g)"/>
    <circle cx="300" cy="110" r="70" fill="hsl(${(t.hue + 30) % 360} 90% 75% / .35)"/>
    <text x="28" y="360" font-family="system-ui,sans-serif" font-size="34" font-weight="800" fill="rgba(255,255,255,.85)">${t.album}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function iconFor(letter, hue) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="hsl(${hue} 70% 45%)"/>
    <text x="24" y="32" text-anchor="middle" font-family="system-ui,sans-serif" font-size="24" font-weight="800" fill="#fff">${letter}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export class DemoBridge extends EventTarget {
  constructor() {
    super();
    this.status = 'idle';
    this.sessions = [
      { id: 'demo:tunes', pkg: 'demo.tunes', app: 'Tunes', icon: iconFor('T', 150), list: TRACKS.tunes, idx: 0, position: 42000, playing: true },
      { id: 'demo:pods', pkg: 'demo.pods', app: 'Pods', icon: iconFor('P', 30), list: TRACKS.pods, idx: 0, position: 812000, playing: false },
    ];
    this.currentId = 'demo:tunes';
    this.stamp = Date.now();
    this.volume = {
      streams: {
        music: { level: 9, max: 15, min: 0, muted: false },
        call: { level: 4, max: 7, min: 1, muted: false },
        ring: { level: 5, max: 7, min: 0, muted: false },
        notification: { level: 5, max: 7, min: 0, muted: false },
        alarm: { level: 6, max: 7, min: 1, muted: false },
      },
      ringer: 'normal',
    };
    this.call = { state: 'idle' };
    this.sentArt = new Set();
  }

  connect() {
    this.#emit('connecting');
    setTimeout(() => {
      this.#emit('demo');
      this.#push(true);
      this.tick = setInterval(() => this.#advance(), 1000);
    }, 350);
  }

  close() {
    clearInterval(this.tick);
    clearTimeout(this.ringTimer);
  }

  nudge() { this.#push(); }

  #emit(status) {
    this.status = status;
    this.dispatchEvent(new CustomEvent('status', { detail: status }));
  }

  #msg(m) {
    this.dispatchEvent(new CustomEvent('message', { detail: m }));
  }

  #session(id = this.currentId) {
    return this.sessions.find((s) => s.id === id);
  }

  #settle() {
    // Fold elapsed wall-clock time into each session's position.
    const now = Date.now();
    for (const s of this.sessions) {
      if (!s.playing) continue;
      s.position += now - this.stamp;
      const t = s.list[s.idx];
      if (s.position >= t.duration) {
        s.idx = (s.idx + 1) % s.list.length;
        s.position = 0;
      }
    }
    this.stamp = now;
  }

  #advance() {
    const s = this.#session();
    const before = s && `${s.id}:${s.idx}`;
    this.#settle();
    if (s && `${s.id}:${s.idx}` !== before) this.#push();
  }

  #mediaState() {
    const s = this.#session();
    const cur = s && (() => {
      const t = s.list[s.idx];
      const artKey = `${s.id}:${s.idx}`;
      return {
        id: s.id, pkg: s.pkg, app: s.app, icon: s.icon,
        title: t.title, artist: t.artist, album: t.album,
        duration: t.duration, position: s.position, positionAt: Date.now(), speed: 1,
        playing: s.playing, artKey,
        actions: { play: true, pause: true, next: s.list.length > 1, prev: true, seek: true, rewind: true, forward: true },
      };
    })();
    return {
      sessions: this.sessions.map((x) => ({
        id: x.id, pkg: x.pkg, app: x.app, icon: x.icon, playing: x.playing, title: x.list[x.idx].title,
      })),
      current: cur,
    };
  }

  #push(all = false) {
    const media = this.#mediaState();
    const key = media.current?.artKey;
    if (key && !this.sentArt.has(key)) {
      const s = this.#session();
      this.sentArt.add(key);
      this.#msg({ type: 'art', key, data: artFor(s.list[s.idx]) });
    }
    this.#msg({
      type: 'state',
      media,
      volume: structuredClone(this.volume),
      call: { ...this.call },
      ...(all ? { caps: { media: true, answer: true, end: true, phoneState: true, dnd: true, demo: true } } : {}),
    });
  }

  send(cmd) {
    this.#settle();
    const s = this.#session(cmd.id) || this.#session();
    switch (cmd.type) {
      case 'media': {
        if (!s) break;
        const t = s.list[s.idx];
        const a = cmd.action;
        if (a === 'toggle') s.playing = !s.playing;
        else if (a === 'play') s.playing = true;
        else if (a === 'pause') s.playing = false;
        else if (a === 'next') { s.idx = (s.idx + 1) % s.list.length; s.position = 0; }
        else if (a === 'prev') {
          if (s.position > 3000) s.position = 0;
          else { s.idx = (s.idx - 1 + s.list.length) % s.list.length; s.position = 0; }
        } else if (a === 'seek') s.position = Math.max(0, Math.min(t.duration, cmd.position | 0));
        else if (a === 'rewind') s.position = Math.max(0, s.position - 10000);
        else if (a === 'forward') s.position = Math.min(t.duration - 500, s.position + 10000);
        if (s.playing && (a === 'play' || a === 'toggle')) {
          // Like Android audio focus: starting one app pauses the others.
          for (const o of this.sessions) if (o !== s) o.playing = false;
        }
        break;
      }
      case 'session':
        if (this.#session(cmd.id)) this.currentId = cmd.id;
        break;
      case 'volume': {
        const st = this.volume.streams[cmd.stream];
        if (!st) break;
        if (typeof cmd.level === 'number') st.level = Math.max(st.min, Math.min(st.max, Math.round(cmd.level)));
        if (typeof cmd.step === 'number') st.level = Math.max(st.min, Math.min(st.max, st.level + Math.sign(cmd.step)));
        if (typeof cmd.mute === 'boolean') st.muted = cmd.mute;
        else if (st.level > 0) st.muted = false;
        if (cmd.stream === 'ring') {
          if (st.level === 0 && this.volume.ringer === 'normal') this.volume.ringer = 'vibrate';
          else if (st.level > 0 && this.volume.ringer !== 'normal') this.volume.ringer = 'normal';
        }
        break;
      }
      case 'ringer':
        this.volume.ringer = cmd.mode;
        break;
      case 'call':
        this.#callCmd(cmd);
        break;
      case 'sync':
        break;
      case 'ping':
        return true;
      default:
        return true;
    }
    setTimeout(() => this.#push(), 60); // emulate a round-trip
    return true;
  }

  #callCmd(cmd) {
    const c = this.call;
    switch (cmd.action) {
      case 'answer':
        if (c.state === 'ringing') {
          this.call = { ...c, state: 'active', since: Date.now(), muted: false, speaker: false };
          for (const s of this.sessions) s.playing = false;
        }
        break;
      case 'decline':
      case 'end':
        this.call = { state: 'idle' };
        break;
      case 'silence':
        this.call = { ...c, silenced: true };
        break;
      case 'mute':
        this.call = { ...c, muted: !!cmd.on };
        break;
      case 'speaker':
        this.call = { ...c, speaker: !!cmd.on };
        break;
    }
  }

  /** Demo helper: fake an incoming call. */
  simulateCall() {
    this.call = { state: 'ringing', name: 'Alex Rivera', number: '+1 555 0134' };
    this.#push();
    clearTimeout(this.ringTimer);
    this.ringTimer = setTimeout(() => {
      if (this.call.state === 'ringing') {
        this.call = { state: 'idle' };
        this.#push();
      }
    }, 25000);
  }
}
