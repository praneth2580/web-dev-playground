/**
 * PhoneDeckClient — a dependency-free client for the Phone Deck Bridge Android app (protocol v2).
 *
 * Drop this file into any web page (or bundle it) to control the phone's media, volume and calls
 * after the user approves your app on the phone. See PROTOCOL.md for the wire format.
 *
 *   import { PhoneDeckClient } from './bridge.js';
 *   const deck = new PhoneDeckClient({
 *     name: 'My Dashboard',
 *     scopes: ['media', 'volume'],
 *     credentials: JSON.parse(localStorage.getItem('deck-creds') || 'null'),
 *   });
 *   deck.addEventListener('paired', (e) => localStorage.setItem('deck-creds', JSON.stringify(e.detail)));
 *   deck.addEventListener('revoked', () => localStorage.removeItem('deck-creds'));
 *   deck.addEventListener('pairing', (e) => showCode(e.detail.code)); // user confirms it on the phone
 *   deck.addEventListener('message', (e) => render(e.detail));
 *   deck.connect();                       // with credentials → goes online
 *   button.onclick = () => deck.requestPairing(); // without → ask the user for access
 *
 * The bridge listens on ws://127.0.0.1 on the same phone. Browsers treat loopback as potentially
 * trustworthy, so an https:// page may connect to it.
 *
 * Events
 *   'status'  detail: idle | connecting | online | offline | unpaired | pairing | pair-failed |
 *                     revoked | paused | rate-limited
 *   'pairing' detail: { code, expiresIn }       show the code; the user checks it matches on the phone
 *   'paired'  detail: { clientId, token, scopes } persist this; it is only ever sent once
 *   'pair-failed' detail: { reason }             denied | expired | busy | cooldown | rate-limited |
 *                                                pairing-disabled | paused
 *   'revoked' credentials are no longer valid — forget them
 *   'message' detail: any other bridge message (state, art, error)
 */

const HEARTBEAT_MS = 15000;
const STALE_MS = 40000;
const RETRY_LATER_MS = 60000;
export const ALL_SCOPES = ['media', 'volume', 'calls'];

export class PhoneDeckClient extends EventTarget {
  constructor({ port = 8765, name = document.title || 'Web app', scopes = ALL_SCOPES, credentials = null, ticket = null } = {}) {
    super();
    this.port = Number(port) || 8765;
    this.name = String(name).slice(0, 40);
    this.requestedScopes = scopes;
    this.credentials = credentials?.clientId && credentials?.token ? credentials : null;
    this.ticket = ticket;
    this.scopes = [];
    this.status = 'idle';
    this.ws = null;
    this.retry = 0;
    this.timer = null;
    this.beat = null;
    this.lastSeen = 0;
    this.closed = false;
    this.mode = null; // 'auth' | 'pair'
    this.lastReason = null;
  }

  get url() {
    return `ws://127.0.0.1:${this.port}/deck`;
  }

  get paired() {
    return !!this.credentials;
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  #setStatus(status, reason = null) {
    this.status = status;
    this.lastReason = reason;
    this.#emit('status', status);
  }

  /** Connect with stored credentials (or a one-time ticket). Without either, reports 'unpaired'. */
  connect() {
    if (this.closed || this.ws) return;
    if (!this.credentials && !this.ticket) {
      this.#setStatus('unpaired');
      return;
    }
    this.#open('auth');
  }

  /** Ask the user to approve this app on the phone. Emits 'pairing' with the verification code. */
  requestPairing() {
    if (this.closed) return;
    clearTimeout(this.timer);
    if (this.ws) { this.ws.onclose = null; this.ws.close(); this.ws = null; }
    this.#open('pair');
  }

  #open(mode) {
    this.mode = mode;
    this.#setStatus('connecting');
    let ws;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.#offline();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (mode === 'pair') {
        ws.send(JSON.stringify({ type: 'pair', v: 2, name: this.name, scopes: this.requestedScopes }));
      } else if (this.ticket) {
        ws.send(JSON.stringify({ type: 'hello', v: 2, ticket: this.ticket }));
        this.ticket = null; // single use
      } else {
        ws.send(JSON.stringify({ type: 'hello', v: 2, clientId: this.credentials.clientId, token: this.credentials.token }));
      }
    };

    ws.onmessage = (e) => {
      this.lastSeen = Date.now();
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      switch (msg.type) {
        case 'pair-pending':
          this.#setStatus('pairing');
          this.#emit('pairing', { code: msg.code, expiresIn: msg.expiresIn });
          return;
        case 'pair-failed':
          this.mode = null;
          this.#setStatus('pair-failed', msg.reason);
          this.#emit('pair-failed', { reason: msg.reason });
          return;
        case 'paired':
          this.credentials = { clientId: msg.clientId, token: msg.token };
          this.mode = 'auth';
          this.#emit('paired', { ...this.credentials, scopes: msg.scopes });
          return;
        case 'auth':
          if (msg.ok) {
            this.retry = 0;
            this.scopes = msg.scopes || [];
            this.info = msg;
            this.#startHeartbeat();
            this.#setStatus('online');
          } else {
            this.#authFailed(msg.reason);
          }
          return;
        case 'pong':
          return;
      }
      this.#emit('message', msg);
    };

    ws.onclose = (e) => {
      if (this.ws === ws) this.ws = null;
      this.#stopHeartbeat();
      if (this.closed) return;
      if (e.code === 4004) return this.#revoke();
      if (e.code === 4005) { this.#setStatus('paused'); return this.#later(RETRY_LATER_MS); }
      if (['revoked', 'unpaired', 'pair-failed', 'paused', 'rate-limited'].includes(this.status)) return;
      if (this.mode === 'pair' || !this.credentials) { this.#setStatus('unpaired'); return; }
      this.#offline();
    };

    ws.onerror = () => { /* onclose follows */ };
  }

  #authFailed(reason) {
    if (reason === 'pairing-required') { this.#setStatus('unpaired'); return; }
    if (reason === 'unknown-client' || reason === 'bad-ticket') { this.#revoke(); return; }
    if (reason === 'paused') { this.#setStatus('paused'); this.#later(RETRY_LATER_MS); return; }
    if (reason === 'rate-limited') { this.#setStatus('rate-limited'); this.#later(RETRY_LATER_MS); return; }
    this.#offline();
  }

  #revoke() {
    this.credentials = null;
    this.scopes = [];
    this.#setStatus('revoked');
    this.#emit('revoked');
  }

  #offline() {
    this.#setStatus('offline');
    this.#later(Math.min(8000, 400 * 2 ** this.retry++));
  }

  #later(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (!this.ws) this.connect(); }, ms);
  }

  #startHeartbeat() {
    this.#stopHeartbeat();
    this.lastSeen = Date.now();
    this.beat = setInterval(() => {
      if (Date.now() - this.lastSeen > STALE_MS) {
        this.ws?.close(); // silently dead after the phone slept — reconnect
        return;
      }
      this.send({ type: 'ping' });
    }, HEARTBEAT_MS);
  }

  #stopHeartbeat() {
    clearInterval(this.beat);
    this.beat = null;
  }

  /** Reconnect immediately (e.g. when the page becomes visible again). */
  nudge() {
    if (this.closed || this.status === 'pairing') return;
    if (this.ws) {
      if (this.ws.readyState === WebSocket.OPEN && this.status === 'online') this.send({ type: 'sync' });
      return;
    }
    if (!this.credentials) return;
    clearTimeout(this.timer);
    this.retry = 0;
    this.connect();
  }

  send(obj) {
    if (this.status === 'online' && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  /** Ask the bridge to delete this app's access, then drop the credentials locally. */
  forget() {
    this.send({ type: 'forget' });
    this.credentials = null;
    setTimeout(() => this.close(), 150);
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    this.#stopHeartbeat();
    this.ws?.close();
    this.ws = null;
  }
}
