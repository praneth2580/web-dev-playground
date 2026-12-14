// Touch-first slider: the whole element is the hit area, drag anywhere along it.
// Works horizontally or vertically, exposes ARIA slider semantics and arrow keys.

export class Slider {
  constructor(el, { vertical = false, min = 0, max = 100, step = 1, format, onInput, onChange } = {}) {
    this.el = el;
    this.vertical = vertical;
    this.min = min;
    this.max = max;
    this.step = step;
    this.value = min;
    this.format = format || ((v) => String(Math.round(v)));
    this.onInput = onInput;
    this.onChange = onChange;
    this.dragging = false;
    this.disabled = false;

    el.addEventListener('pointerdown', (e) => this.#down(e));
    el.addEventListener('pointermove', (e) => this.#move(e));
    el.addEventListener('pointerup', (e) => this.#up(e));
    el.addEventListener('pointercancel', (e) => this.#up(e));
    el.addEventListener('keydown', (e) => this.#key(e));
    this.#paint();
  }

  setRange(min, max) {
    if (min === this.min && max === this.max) return;
    this.min = min;
    this.max = Math.max(max, min + 1e-9);
    this.#paint();
  }

  /** External update — ignored while the user is dragging so the thumb doesn't jump. */
  set(value) {
    if (this.dragging) return;
    this.value = this.#clamp(value);
    this.#paint();
  }

  setDisabled(flag) {
    this.disabled = !!flag;
    this.el.classList.toggle('is-disabled', this.disabled);
    this.el.setAttribute('aria-disabled', String(this.disabled));
  }

  #clamp(v) {
    return Math.min(this.max, Math.max(this.min, v));
  }

  #fromPointer(e) {
    const r = this.el.getBoundingClientRect();
    const t = this.vertical ? 1 - (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
    const raw = this.min + Math.min(1, Math.max(0, t)) * (this.max - this.min);
    return this.#clamp(Math.round(raw / this.step) * this.step);
  }

  #down(e) {
    if (this.disabled || e.button > 0) return;
    this.el.setPointerCapture(e.pointerId);
    this.dragging = true;
    this.el.classList.add('is-dragging');
    this.#update(this.#fromPointer(e));
  }

  #move(e) {
    if (!this.dragging) return;
    this.#update(this.#fromPointer(e));
  }

  #up() {
    if (!this.dragging) return;
    this.dragging = false;
    this.el.classList.remove('is-dragging');
    this.onChange?.(this.value);
  }

  #key(e) {
    if (this.disabled) return;
    const big = (this.max - this.min) / 10;
    const delta = {
      ArrowRight: this.step, ArrowUp: this.step,
      ArrowLeft: -this.step, ArrowDown: -this.step,
      PageUp: big, PageDown: -big,
    }[e.key];
    let next;
    if (delta !== undefined) next = this.value + delta;
    else if (e.key === 'Home') next = this.min;
    else if (e.key === 'End') next = this.max;
    else return;
    e.preventDefault();
    this.#update(this.#clamp(next));
    this.onChange?.(this.value);
  }

  #update(v) {
    if (v === this.value) return;
    this.value = v;
    this.#paint();
    this.onInput?.(v);
  }

  #paint() {
    const span = this.max - this.min;
    const p = span > 0 ? (this.value - this.min) / span : 0;
    this.el.style.setProperty('--p', p.toFixed(4));
    this.el.setAttribute('aria-valuemin', String(this.min));
    this.el.setAttribute('aria-valuemax', String(Math.round(this.max)));
    this.el.setAttribute('aria-valuenow', String(Math.round(this.value)));
    this.el.setAttribute('aria-valuetext', this.format(this.value));
    if (this.vertical) this.el.setAttribute('aria-orientation', 'vertical');
  }
}

/** Leading + trailing throttle, so slider drags stream updates without flooding the bridge. */
export function throttle(fn, ms) {
  let last = 0;
  let timer = null;
  let pending = null;
  return (...args) => {
    const now = Date.now();
    pending = args;
    if (now - last >= ms) {
      last = now;
      fn(...pending);
      pending = null;
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        last = Date.now();
        if (pending) fn(...pending);
        pending = null;
      }, ms - (now - last));
    }
  };
}
