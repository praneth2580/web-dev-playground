# Phone Deck

**[Live demo](https://praneth2580.github.io/web-dev-playground/phone-deck/#demo) · [Download the bridge APK](https://github.com/praneth2580/web-dev-playground/releases/tag/phone-deck-bridge-v1.1.0) · [Tasker & MacroDroid](#tasker--macrodroid) · [Integration guide](PROTOCOL.md)**

A driving-first, single-screen, true-black remote for your Android phone. It controls the **media of whatever app is playing** (Spotify, YouTube, podcasts, anything with a media session), **volume** plus ringer mode, and **phone calls** (answer, decline, hang up, mute, speaker). It isn't a music player. Everything you need while driving is one tap on one screen, and everything else waits until you're parked.

```
┌──────────── Phone ─────────────────────────────────────────┐
│  Phone Deck PWA  ◀── ws://127.0.0.1:8765 ──▶  Bridge app     │
│  or any approved app  JSON, per-app token      (android-bridge)│
│                                                │             │
│                       MediaSession · AudioManager · Telecom  │
└────────────────────────────────────────────────────────────┘
```

## Why there is a bridge app

Browsers sandbox web pages. A PWA can't see other apps' media sessions, change system volume or touch calls, and no web API exists for that. **Phone Deck Bridge** is a tiny Android app (no third-party dependencies, about 1 MB) that does those things through Android's own APIs. It exposes them on the **loopback address only**, so nothing off the phone can reach it, and only to apps you approve.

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

## Controls

| While driving (main screen) | How |
|---|---|
| Play / pause, previous, next | Tap the big buttons, or swipe left / right across the song info |
| Volume (media; call volume during a call) | Tap − / +, or hold to keep changing |
| Incoming call | The screen switches by itself to **Decline** (left), **Answer** (right) and **Silence** |
| During a call | **Mute**, **End call**, **Speaker**, call volume |
| Reconnect | Tap the status label (e.g. *Bridge offline*) |

| When parked (press and hold the gear) | |
|---|---|
| Media source | Pick which playing app to control |
| Sound | Sound / Vibrate / Silent, plus a 5-channel mixer (media, call, ring, alerts, alarm) |
| Seek | Scrub within the current track |
| Driving | Lock this panel while moving, swipe gestures, haptics, album art |
| Display, Always on | Theme, accent, full screen, keep screen on (always / while charging), dim when idle, burn-in protection |
| Bridge | Demo mode, simulate a call (demo), forget and re-pair |

**Keyboards and Bluetooth remotes:**
- **Space** plays or pauses. During a ringing call it answers, and during a call it hangs up.
- **N** / **P** skip to the next / previous track.
- **↑** / **↓** change the volume.
- Media keys and steering-wheel buttons go through the Media Session API.

## Tasker & MacroDroid

The bridge is also a **Tasker / MacroDroid / Automate plugin**, so you can trigger Phone Deck actions from automations without writing code or typing intents.

**Add an action:**
- **Tasker:** Task → **+** → **Plugin** → **Phone Deck Bridge** → tap the pencil.
- **MacroDroid:** Actions → **+** → *Third-party plugins* → **Phone Deck Bridge**.
- **Automate:** add a **Plug-in action** block → **Phone Deck Bridge**.

Pick an action, choose the stream and level if it has them, and tap **Save**. **Try it** runs the action straight away so you can check it first. The first time an automation app opens the plugin, the bridge asks you to approve it and choose what it may control (Media / Volume / Calls), just like a web app.

| Group | Actions |
|---|---|
| Media | Play / pause, play, pause, next, previous, skip ±10 s, stop |
| Volume | Volume up / down, set volume to a %, mute, unmute (media, call, ring, notifications or alarm), ringer sound / vibrate / silent |
| Calls | Answer, decline, end call, silence ringing, toggle mic mute, toggle speakerphone |

**Examples:**
- Car Bluetooth connects → *Set Media volume to 60%* and *Play*.
- Car Bluetooth disconnects → *Pause*.
- A home-screen shortcut or a hardware-button trigger → *Answer call*.
- 23:00 → *Ringer: vibrate*.

**Security:**
- Each automation app shows up under *Approved apps* as "Automation · package name". You can change its access or revoke it there.
- Every saved action is **signed** with a key only the bridge knows. Another app can't forge or alter one: changing "50%" to "100%" inside Tasker's data breaks the signature.
- Revoking an automation app deletes its key, so every action saved in it stops working at once.
- Blocked attempts are written to the activity log.
- Pausing the bridge ("Disconnect for 15 min") also pauses automations.

## Setup

1. **Install the bridge** (Android 8.0+; hang-up needs Android 9+):
   - **Download:** the APK from the [GitHub release](https://github.com/praneth2580/web-dev-playground/releases/tag/phone-deck-bridge-v1.1.0), or [`downloads/phone-deck-bridge.apk`](downloads/phone-deck-bridge.apk) in this repo (v1.1.0, about 920 KB, SHA-256 `6f9443a63d58c4561e8657bdba9bae22c9dc1621da34f5de9e1b947cbbaa461e`). Open it on the phone and allow *Install unknown apps* for your browser when Android asks. It's a debug-signed build, so Play Protect may warn about an unknown developer.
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
| Automation apps | Tasker / MacroDroid actions are signed per app (HMAC-SHA256), checked on every run, scope-limited and revocable |
| Awareness | Ongoing "X is connected" notification with *Disconnect for 15 min*; activity log; master switch for new requests |
| No remote fetches | Artwork only from local `content://` / `file://` URIs |

Full details are in [PROTOCOL.md → Security model](PROTOCOL.md#security-model).

## Files

```
phone-deck/
├─ index.html · manifest.webmanifest · sw.js · favicon.svg · icons/
├─ css/styles.css          driving layouts per mode (portrait + landscape), themes, parked sheet
├─ js/app.js               driving surface: modes, one-tap actions, swipe, flash/haptics,
│                          parked controls, motion lock, pairing UI
├─ js/bridge.js            PhoneDeckClient — reusable client SDK: pairing, auth, heartbeat, reconnect
├─ js/demo.js              simulated bridge (two players, volumes, simulated call)
├─ js/screen.js            wake lock, charging mode, live idle dimming, burn-in drift, clock
├─ js/slider.js            touch slider (parked controls only)
├─ js/settings.js          persisted preferences
├─ downloads/              prebuilt Phone Deck Bridge APK
├─ PROTOCOL.md             integration guide for third-party apps
└─ android-bridge/         Kotlin app: WsServer, Deck (auth + scopes), ClientStore, SecurityGate,
                           ApprovalActivity, Notifier, MediaHub, VolumeHub, CallHub, MainActivity,
                           Automation + AutomationActivity + AutomationReceiver (Tasker/MacroDroid plugin)
```

## Publishing a new bridge build

1. Bump `versionCode` and `versionName` in `android-bridge/app/build.gradle.kts`.
2. Build and copy the APK:
   ```bash
   cd phone-deck/android-bridge && ./gradlew assembleDebug
   cp app/build/outputs/apk/debug/app-debug.apk ../downloads/phone-deck-bridge.apk
   sha256sum ../downloads/phone-deck-bridge.apk
   ```
3. Update the version, SHA-256 and release link in **Setup** above, then commit and push.
4. Tag the commit to publish a GitHub Release. The [release workflow](../.github/workflows/phone-deck-bridge-release.yml) attaches the APK and writes the release notes. The tag must match `versionName`:
   ```bash
   git tag phone-deck-bridge-v1.1.1 && git push origin phone-deck-bridge-v1.1.1
   ```
   Push the tag on its own, not in the same push as new commits, so GitHub reliably starts the workflow.

Android only installs an update over an existing copy if it's signed with the **same key**. The published APK is signed with the default debug key of the machine that built it. To publish from somewhere else, or through an app store, switch to a release keystore. Users will then have to uninstall the debug build once.

If you change files under `phone-deck/` other than the APK, bump `VERSION` in `sw.js` so installed copies update.

## Limitations

- Mic mute and speakerphone go through `AudioManager`. On some phones a third-party app can't change these during a carrier call.
- VoIP call control depends on the app exposing Answer / Decline / Hang up in its call notification. Android 12+ CallStyle notifications are matched exactly; older ones are matched by button label.
- While the browser is in the background or the screen is off, the page is frozen. It reconnects as soon as it becomes visible again.
- Phone Deck follows in-car design guidelines, but it isn't a certified automotive system. Mount the phone, set everything up before you drive, and obey local laws on touching a phone while driving. Where they're stricter, use steering-wheel buttons or voice instead.
