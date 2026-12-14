# Integrating with Phone Deck Bridge (protocol v2)

The bridge app is in this repo: download the [prebuilt APK](downloads/phone-deck-bridge.apk) or build it from [`android-bridge/`](android-bridge/).

Any app can control the phone's **media, volume and calls** through Phone Deck Bridge, as long as the phone's owner approves it. That includes a web page, a PWA, or a native app on the same phone. This guide covers everything you need.

- [Quick start (web)](#quick-start-web)
- [How pairing works](#how-pairing-works)
- [Scopes](#scopes)
- [Messages](#messages)
- [Errors, close codes and limits](#errors-close-codes-and-limits)
- [Security model](#security-model)
- [Native apps](#native-apps)
- [No code: Tasker & MacroDroid](#no-code-tasker--macrodroid)

## Quick start (web)

Copy [`js/bridge.js`](js/bridge.js) into your project. It's a single ES module with no dependencies.

```js
import { PhoneDeckClient } from './bridge.js';

const KEY = 'my-app:phone-deck';
const deck = new PhoneDeckClient({
  name: 'Kitchen Dashboard',                 // shown to the user on the approval screen
  scopes: ['media', 'volume'],               // ask only for what you need
  credentials: JSON.parse(localStorage.getItem(KEY) || 'null'),
});

deck.addEventListener('paired',  (e) => localStorage.setItem(KEY, JSON.stringify(e.detail)));
deck.addEventListener('revoked', ()  => localStorage.removeItem(KEY));
deck.addEventListener('pairing', (e) => showCode(e.detail.code));      // e.g. "493962"
deck.addEventListener('status',  (e) => console.log('status', e.detail));
deck.addEventListener('message', (e) => {
  const m = e.detail;
  if (m.type === 'state' && m.media) renderNowPlaying(m.media.current);
});

deck.connect();                                       // already paired → goes online
connectButton.onclick = () => deck.requestPairing();  // not paired → ask the user
playButton.onclick = () => deck.send({ type: 'media', action: 'toggle' });
```

Your page can be served over `https://`. Browsers treat `ws://127.0.0.1` as potentially trustworthy, so there's no mixed-content error. Chrome may ask the user once to allow access to "apps on this device" (Local Network Access); the user must accept that prompt.

## How pairing works

```
 Your app                                Bridge (on the phone)                    User
    │  ws://127.0.0.1:8765/deck              │                                     │
    │── {"type":"pair","name":…,"scopes":…} ─▶│ rate-limit / cooldown checks        │
    │◀─ {"type":"pair-pending","code":"493962"}│── notification: "… wants access" ─▶│
    │   show 493 962 in your UI               │                                     │ opens it, checks the
    │                                         │◀────────── Allow (chosen scopes) ───│ code matches, picks scopes
    │◀─ {"type":"paired","clientId","token"}──│  token stored only as SHA-256       │
    │◀─ {"type":"auth","ok":true,"scopes":[…]}│                                     │
    │◀─ {"type":"state", …}                   │                                     │
```

1. Open a WebSocket to `ws://127.0.0.1:<port>/deck` (default port **8765**).
2. Send `{"type":"pair","v":2,"name":"Your App","scopes":["media","volume","calls"]}`.
3. You get `pair-pending` with a 6-digit `code`. **Display it**: the user only approves if your code matches the one on the phone. The request expires after 60 s.
4. If the user allows it, you receive `paired` with `clientId` and `token`. **Store them securely.** The token is sent once and never again. You're then signed in (`auth` with `ok: true`) and receive state.
5. On later visits, send `{"type":"hello","v":2,"clientId":…,"token":…}` as the first message.

If the user denies the request, lets it time out, or a limit applies, you receive `pair-failed` with a `reason` and the socket closes.

## Scopes

| Scope | Lets you read | Lets you send |
|---|---|---|
| `media` | `state.media`: active media sessions, now playing, artwork (`art`) | `media`, `session` |
| `volume` | `state.volume`: stream levels, mute, ringer mode | `volume`, `ringer` |
| `calls` | `state.call`: call state, **caller name** | `call` |

The user can untick any requested scope before approving, and change or revoke access later. Always read `auth.scopes` (and `state.caps.scopes`) to see what you actually have. When access changes while you're connected, you receive a fresh `auth` and `state`. Data outside your scopes is never sent to you.

## Messages

All messages are JSON text frames.

### You → bridge

```jsonc
{"type":"pair","v":2,"name":"…","scopes":["media","volume","calls"]}
{"type":"hello","v":2,"clientId":"…","token":"…"}
{"type":"media","action":"toggle|play|pause|next|prev|rewind|forward|stop|seek","position":ms,"id":"session-id?"}
{"type":"session","id":"pkg#token"}                       // choose which app to control
{"type":"volume","stream":"music|call|ring|notification|alarm","level":7}  // or "step":±1, or "mute":true|false
{"type":"ringer","mode":"normal|vibrate|silent"}          // silent needs DND access on the phone
{"type":"call","action":"answer|decline|end|silence|mute|speaker","on":true}
{"type":"sync"}                                           // resend full state
{"type":"ping"}                                           // → {"type":"pong"}; send every ~15 s
{"type":"forget"}                                         // delete your own access
```

### Bridge → you

```jsonc
{"type":"pair-pending","code":"493962","expiresIn":60}
{"type":"paired","clientId":"…","token":"…","scopes":["media","volume"]}
{"type":"pair-failed","reason":"denied|expired|busy|cooldown|rate-limited|pairing-disabled|paused"}
{"type":"auth","ok":true,"v":2,"clientId":"…","name":"…","scopes":["media","volume"]}
{"type":"auth","ok":false,"reason":"pairing-required|unknown-client|bad-ticket|rate-limited|paused"}
{"type":"state","media":{…},"volume":{…},"call":{…},"caps":{…}}   // sections appear only when changed and allowed
{"type":"art","key":"3f2a…","data":"data:image/jpeg;base64,…"}      // sent once per artwork; match media.current.artKey
{"type":"error","code":"forbidden|failed|unknown-type","message":"…","scope":"calls"}
```

<details>
<summary>State shapes</summary>

```jsonc
"media": {
  "sessions": [{"id":"com.spotify.music#1a2b","pkg":"…","app":"Spotify","icon":"data:image/png…","playing":true,"title":"…"}],
  "current": {"id":"…","app":"…","title":"…","artist":"…","album":"…","duration":214000,
              "position":42000,"positionAt":1765700000000,"speed":1,"playing":true,"artKey":"3f2a…",
              "actions":{"play":true,"pause":true,"next":true,"prev":true,"seek":true,"rewind":true,"forward":true}}
}
"volume": {"streams":{"music":{"level":9,"max":15,"min":0,"muted":false}, "call":{…}, "ring":{…}, "notification":{…}, "alarm":{…}},
           "ringer":"normal"}
"call":   {"state":"idle|ringing|active","name":"Alex","since":1765700000000,"muted":false,"speaker":false,"silenced":false,"voip":false}
"caps":   {"scopes":["media","volume"],"media":true,"dnd":true,"phoneState":true,"answer":true,"end":true}
```

Estimate the current playback position as `position + (Date.now() - positionAt) * speed` while `playing`.
</details>

## Errors, close codes and limits

| Close code | Meaning | What to do |
|---|---|---|
| `4001` | Didn't authenticate or start pairing within 5 s | Send `hello`/`pair` right after `open` |
| `4003` | Rejected (bad credentials, denied, expired, rate-limited) | If `unknown-client`, delete your stored credentials |
| `4004` | **Access revoked** by the user | Delete credentials; ask again only when the user wants |
| `4005` | User paused the bridge (15 min) | Retry later; don't hammer |
| `1008` | Message rate limit exceeded | Keep below 30 messages/s |
| `1009` | Message too large (> 64 KB) | — |

Other limits:
- At most 8 simultaneous connections.
- One pending pairing request at a time.
- 3 pairing requests per origin per 10 minutes.
- An origin the user denies can't ask again for 10 minutes.
- 5 failed sign-ins from one origin, or 20 failed sign-ins overall, within 5 minutes block sign-ins for 5 minutes.
- Apps unused for 90 days are forgotten.

## Security model

- **Loopback only.** The bridge binds to `127.0.0.1`. Other devices on the network can't reach it.
- **The user approves every app.** There's no shared password. Each app has its own 256-bit token, which the bridge stores only as a SHA-256 hash and compares in constant time.
- **Verification code.** The approval screen shows a 6-digit code that the requesting app also shows. This defeats a malicious app racing to get approved at the same moment as a legitimate one. Only one request can be pending at a time.
- **Origin binding.** A web app's credentials are bound to the exact origin that paired (`scheme://host:port`). Browsers set the `Origin` header and pages can't forge it, so stolen credentials don't work from another website. Pages with an opaque (`null`) origin are refused.
- **Least privilege.** Per-app scopes are enforced on every command, and state is filtered per app. An app without `calls` never sees who is calling.
- **Anti-tapjacking.** The approval screen ignores touches while another app's window covers it, hides overlay windows on Android 12+, and uses `FLAG_SECURE` so the code can't be screen-captured. Notifications have no one-tap "Allow"; approving requires opening the screen.
- **Visibility and control.** An ongoing notification names every connected app and has a "Disconnect for 15 min" action. The bridge app shows approved apps, their scopes, when each was last used, and an activity log. The user can revoke one app, revoke all, or switch off new requests entirely.
- **One-time links.** The bridge's *Open Phone Deck* button issues a single-use ticket. It's valid for 2 minutes, only from the configured web-app origin, and is removed from the URL as soon as it's read.

## Native apps

Native Android apps on the same phone can use the same protocol with any WebSocket library (for example OkHttp). Send no `Origin` header. The approval screen will warn the user that local apps **can't be identified reliably**, because Android doesn't let the bridge verify which app opened a loopback socket. Make your app's `name` clear, and show the verification code so the user can match it.

## No code: Tasker & MacroDroid

To trigger actions from automations rather than build an app, use the bridge's **Tasker / MacroDroid / Automate plugin**: *Plugin → Phone Deck Bridge*. The host app is approved and scoped like any other client. Each saved action is HMAC-signed, so it can't be forged by other apps. See [README → Tasker & MacroDroid](README.md#tasker--macrodroid).
