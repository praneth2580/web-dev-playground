// Always-on display management, tuned for driving:
//  • Screen Wake Lock (Off / Always / Only while charging), re-acquired when the page returns.
//  • Idle dimming instead of a separate ambient screen: the layout never moves and stays
//    live, so the first tap after a quiet stretch still does what it hits (no wasted
//    "wake-up" tap while driving). Fewer lit OLED pixels when nobody is touching it.
//  • Burn-in protection: drift the whole surface by a few pixels every couple of minutes.

const pad = (n) => String(n).padStart(2, '0');

export class ScreenManager extends EventTarget {
  constructor({ appEl, clockEl }) {
    super();
    this.appEl = appEl;
    this.clockEl = clockEl;
    this.opts = { keepAwake: 'off', ambientAfter: 60, burnIn: true };
    this.lock = null;
    this.charging = null;
    this.dim = false;
    this.blocked = false; // e.g. an incoming call keeps full brightness
    this.idleTimer = null;
    this.supported = 'wakeLock' in navigator;

    const activity = () => this.wake();
    for (const ev of ['pointerdown', 'keydown', 'wheel']) {
      window.addEventListener(ev, activity, { capture: true, passive: true });
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.#sync();
    });

    if (navigator.getBattery) {
      navigator.getBattery().then((b) => {
        this.charging = b.charging;
        b.addEventListener('chargingchange', () => {
          this.charging = b.charging;
          this.#sync();
        });
        this.#sync();
      }).catch(() => {});
    }

    setInterval(() => this.#clock(), 1000);
    this.#clock();
    setInterval(() => this.#drift(), 120 * 1000);
  }

  configure(opts) {
    this.opts = { ...this.opts, ...opts };
    if (!this.opts.burnIn) {
      this.appEl.style.setProperty('--sx', '0px');
      this.appEl.style.setProperty('--sy', '0px');
    }
    this.#sync();
  }

  get wantsLock() {
    const k = this.opts.keepAwake;
    return k === 'on' || (k === 'charging' && this.charging === true);
  }

  get held() {
    return !!this.lock;
  }

  /** Human-readable status for the settings sheet. */
  describe() {
    if (!this.supported) return 'This browser cannot keep the screen on (Screen Wake Lock API unavailable).';
    if (this.opts.keepAwake === 'charging' && this.charging === null) return 'Charging state is unknown in this browser — the screen stays on only if the battery reports charging.';
    if (this.opts.keepAwake === 'off') return 'The phone sleeps normally. Dimming applies only while the screen is kept on.';
    return this.held
      ? 'Screen is being kept on.'
      : 'Waiting to keep the screen on (needs this tab to be visible' + (this.opts.keepAwake === 'charging' ? ' and the phone charging' : '') + ').';
  }

  setBlocked(flag) {
    this.blocked = flag;
    this.wake();
  }

  /** Restore full brightness and restart the idle timer (user input or something worth seeing). */
  wake() {
    if (this.dim) {
      this.dim = false;
      document.body.classList.remove('is-dim');
    }
    clearTimeout(this.idleTimer);
    const after = Number(this.opts.ambientAfter) || 0;
    if (!after || !this.lock || this.blocked) return;
    this.idleTimer = setTimeout(() => this.#enterDim(), after * 1000);
  }

  #enterDim() {
    if (this.dim || this.blocked || !this.lock) return;
    this.dim = true;
    document.body.classList.add('is-dim');
    this.#drift();
  }

  async #sync() {
    if (this.wantsLock && document.visibilityState === 'visible' && !this.lock && this.supported) {
      try {
        const lock = await navigator.wakeLock.request('screen');
        this.lock = lock;
        lock.addEventListener('release', () => {
          if (this.lock === lock) this.lock = null;
          this.wake();
          this.#changed();
        });
      } catch {
        this.lock = null;
      }
    } else if (!this.wantsLock && this.lock) {
      const l = this.lock;
      this.lock = null;
      try { await l.release(); } catch { /* already released */ }
    }
    this.#changed();
    this.wake();
  }

  #changed() {
    this.dispatchEvent(new CustomEvent('change'));
  }

  #drift() {
    if (!this.opts.burnIn || !this.lock) return;
    const r = (n) => `${Math.round((Math.random() * 2 - 1) * n)}px`;
    this.appEl.style.setProperty('--sx', r(4));
    this.appEl.style.setProperty('--sy', r(4));
  }

  #clock() {
    const d = new Date();
    const text = `${d.getHours()}:${pad(d.getMinutes())}`;
    if (this.clockEl.textContent !== text) this.clockEl.textContent = text;
  }
}
