# Phone Deck

An installable, always-on, true-black remote for your Android phone. It controls the **media of whatever app is playing** (Spotify, YouTube, podcasts, anything with a media session), **every volume stream** plus ringer mode, and **phone calls** (answer, decline, hang up, mute, speaker). It isn't a music player.

```
┌──────────── Phone ─────────────────────────────────────────┐
│  Phone Deck PWA  ◀── ws://127.0.0.1:8765 ──▶  Bridge app     │
│  or any approved app  JSON, per-app token      (android-bridge)│
│                                                │             │
│                       MediaSession · AudioManager · Telecom  │
└────────────────────────────────────────────────────────────┘
```

## Why there is a bridge app

Browsers sandbox web pages. A PWA can't see other apps' media sessions, change system volume or touch calls, and no web API exists for that. **Phone Deck Bridge** is a tiny Android app (no third-party dependencies, ~900 KB) that does those things through Android's own APIs. It exposes them on the **loopback address only**, so nothing off the phone can reach it, and only to apps you approve.

**Other apps can integrate too.** Any web page, PWA or native app can ask for access. You approve each one on the phone, after checking that a 6-digit code matches, and choose its scopes (Media / Volume / Calls). See **[PROTOCOL.md](PROTOCOL.md)** for the integration guide, and copy `js/bridge.js` as a ready-made client.

iOS has no equivalent of the APIs the bridge uses, so iOS isn't supported. The UI still runs there in demo mode.

## Designed for driving

Phone Deck isn't laid out like a normal mobile app. It follows the published in-car guidelines: [NHTSA's visual-manual distraction guidelines](https://www.nhtsa.gov/sites/nhtsa.gov/files/811820.pdf) (glances of 2 s or less, 12 s total per task), [Android for Cars](https://developers.google.com/cars/design/design-foundations/visual-principles) (76 dp minimum targets, 24 dp minimum text, 32 dp primary text, 4.5:1 contrast, dark at night) and [Apple CarPlay](https://developer.apple.com/design/human-interface-guidelines/carplay) (minimise touch interaction, glanceable tasks of a few seconds).

| Rule | How Phone Deck applies it |
|---|---|
| **One screen for everything you do while driving** | No tabs, menus, lists or text entry. The screen changes *mode* by itself: media → incoming call (Decline / Answer / Silence) → in call (Mute / End / Speaker) → back to media. |
| **One tap per action** | Play/pause, previous, next, volume ±, answer, decline, silence, mute, speaker, end call. Volume repeats while held, so a big change needs no repeated aiming. |
| **Huge targets** | The smallest driving target is about 160 × 97 px on a 360 × 640 phone (the guideline minimum is 76 dp). Primary buttons fill the screen width. The ringing screen is almost entirely Decline and Answer. |
| **No aiming needed** | Swipe anywhere across the song info for previous / next. Bluetooth steering-wheel and headset buttons work through the Media Session API. |
| **Glanceable** | Title at 32–56 px, everything else on the driving screen at 20 px or more. At most 2 lines of title, no auto-scrolling text, and a volume meter you can read peripherally. |
| **Feedback without reading** | Every action shows a large glyph and one word for ¾ s, plus a distinct vibration. Volume ends give a double tick, losing the bridge buzzes, and the screen never jumps. |
| **Parked-only controls** | Choosing the source app, the 5-channel mixer, ringer mode, seeking and all settings live in **Parked controls**: *press and hold* the gear (a tap only shows a hint). Turn on **Lock this panel while moving** and the panel is closed and refused while GPS speed is above ~10 km/h. Location is read on the device only. |
| **Night-safe** | AMOLED true black by default, a light theme for daytime, and dimming after idle that stays live: the first tap still does what it hits. |
| **Landscape mount** | In a car mount, info sits on the left and the controls are on the right, nearer the driver. |

## Setup

1. **Install the bridge** (Android 8.0+; hang-up needs Android 9+):
   - **Download:** [`downloads/phone-deck-bridge.apk`](downloads/phone-deck-bridge.apk) (v1.0.0, about 1 MB, SHA-256 `9b4d87a02476a75146f9634ee5ae637ef75537bbdda133a7c241101aae0e6a28`). Open it on the phone and allow *Install unknown apps* for your browser when Android asks. It's a debug-signed build, so Play Protect may warn about an unknown developer.
   - **Or build it yourself:**
   ```bash
   cd phone-deck/android-bridge
   ./gradlew assembleDebug          # needs the Android SDK (Android Studio installs it)
   adb install app/build/outputs/apk/debug/app-debug.apk
   ```
   You can also open `android-bridge/` in Android Studio and press Run.
2. **Open Phone Deck Bridge** and grant:
   - **Notification access** (required). On Android 13+ the switch may be greyed out for sideloaded apps. Go to *App info → ⋮ → Allow restricted settings*, then try again.
   - **Notifications** (Android 13+, used to ask you when an app requests access).
   - **Phone** (call state, answer, end).
   - **Do Not Disturb access** (optional, for Silent mode).
   - **Unrestricted battery** (recommended).
3. Tap **Open Phone Deck**. The web app opens with a single-use link (valid for 2 minutes) and pairs itself. You can also open the web app and tap **Request access**, then approve on the phone. Install it from the browser menu with **Add to Home screen**.
4. Set everything up **before you drive**: press and hold the gear for *Parked controls*. Under *Always on → Keep screen on*, choose *Always* or *Charging* for a dashboard-mounted phone.

If Chrome asks to allow access to "apps on this device", allow it. That's Chrome's Local Network Access prompt for reaching `127.0.0.1`.

**Try it without a phone:** open the page and choose *Try the demo instead*, or go to `…/phone-deck/#demo`.

## Security

| Protection | Details |
|---|---|
| Loopback only | Binds to `127.0.0.1`; other devices on the network can't connect |
| You approve every app | Approval screen shows the app's self-declared name, its **verified website origin** (or a warning for local apps and non-https sites), a **6-digit code the app must also show**, and per-scope checkboxes |
| Per-app secrets | 256-bit token per app, stored only as SHA-256 and compared in constant time; bound to the origin that paired |
| Least privilege | Scopes enforced on every command; state filtered per app (no caller names without `calls`) |
| Revoke any time | *Approved apps* list with live scope switches, Revoke and Revoke all; apps unused for 90 days are forgotten |
| Abuse limits | One pending request; 3 requests per origin per 10 min; 10-min cooldown after Deny; failed sign-in lockout; 30 msg/s per connection; 8 connections; 5 s to authenticate |
| Anti-tapjacking | Approval ignores touches while another window covers it, hides overlays (Android 12+), blocks screenshots; no one-tap "Allow" in the notification |
| Awareness | Ongoing "X is connected" notification with *Disconnect for 15 min*; activity log; master switch for new requests |
| No remote fetches | Artwork only from local `content://` / `file://` URIs |

Full details are in [PROTOCOL.md → Security model](PROTOCOL.md#security-model).

## Files

```
phone-deck/
├─ index.html · manifest.webmanifest · sw.js · favicon.svg · icons/
├─ css/styles.css          themes (AMOLED/Dim/Light), layouts, components
├─ js/app.js               UI + state rendering
├─ js/bridge.js            PhoneDeckClient — reusable client SDK: pairing, auth, heartbeat, reconnect
├─ js/demo.js              simulated bridge
├─ js/screen.js            wake lock, charging mode, ambient clock, burn-in drift
├─ js/slider.js            touch-first horizontal/vertical slider
├─ js/settings.js          persisted preferences
├─ PROTOCOL.md             integration guide for third-party apps
└─ android-bridge/         Kotlin app: WsServer, Deck (auth + scopes), ClientStore, SecurityGate,
                           ApprovalActivity, Notifier, MediaHub, VolumeHub, CallHub, MainActivity
```

## Limitations

- Mic mute and speakerphone go through `AudioManager`. On some phones a third-party app can't change these during a carrier call.
- VoIP call control depends on the app exposing Answer / Decline / Hang up in its call notification. Android 12+ CallStyle notifications are matched exactly; older ones are matched by button label.
- While the browser is in the background or the screen is off, the page is frozen. It reconnects as soon as it becomes visible again.
- Phone Deck follows in-car design guidelines, but it isn't a certified automotive system. Mount the phone, set everything up before you drive, and obey local laws on touching a phone while driving. Where they're stricter, use steering-wheel buttons or voice instead.
