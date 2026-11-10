# 📋 Cadence — Product Requirements Document (PRD)

---

## 🎯 1. The Core Problem & Friction
Apple Music lacks a native "Connect" feature comparable to Spotify Connect. When users play music from their Mac connected to external room/desk speakers, controlling playback from their iPhone currently requires:
1. **AirPlay**: Directly hijacks the iPhone's audio output. The moment the user watches an Instagram Reel, TikTok, Twitter video, or YouTube clip, playback on the speakers halts or mixes awkwardly.
2. **iTunes Remote**: Abandoned by Apple, relies on legacy DACP from 2008, suffers high latency, clunky navigation, and outdated UI.
3. **Basic Companion Apps**: Offer only crude play/pause/skip buttons without library access, queue control, or live album art scrubbing.

---

## 💡 2. Value Proposition & Vision
Cadence is a zero-latency, Apple-aesthetic remote control that runs as a lightweight daemon on macOS and pairs instantly with an iPhone via a standalone PWA. It enables full playback, library, and queue control without ever routing audio to the phone.

---

## 👥 3. User Personas & Use Case
- **The Desk/Room Listener**: Listens to Apple Music on Mac plugged into high-fidelity speakers or monitors. Moves around the room, sits on the couch, or scrolls phone feeds without worrying about speaker audio cutting out.
- **The Social Media Scroller**: Wants music on the room speakers while freely listening to phone videos, voice memos, and TikToks on their device.

---

## 🚀 4. Product Scope

### MVP (Release v0.1.0 – v0.3.0)
- **Zero-Latency Transport**: Play, pause, skip, previous, seek slider, and volume slider targeting Mac `Music.app`.
- **Live State Sync**: Bidirectional WebSocket syncing track title, artist, album, duration, player position, and state changes.
- **Hi-Res Artwork**: Raw 600x600 artwork extraction streamed directly from Mac memory.
- **Library & Playlist Browsing**: Enumerate all user playlists, view track listings, and trigger one-tap playback.
- **Cadence Priority Queue**: Insert "Play Next" and "Play Later" tracks without relying on brittle AppleScript UI scripting.
- **Zero-Scan Everyday Access**: Add-to-Home-Screen standalone PWA with persistent Bonjour (`cadence.local:4000`) auto-connect.

### Post-MVP (Release v0.4.0+)
- Lyrics integration (live synced lyrics).
- Multi-Mac speaker selector (if multiple Macs run Cadence).
- Native iOS widget / Live Activity support (via companion Swift app).
- Menu bar companion app with Quick Pairing toggle and stats.

---

## 🔒 5. Strict Non-Functional Guardrails
1. **Zero Phone Audio**: The client application must **never** create or instantiate an HTML5 `<audio>` element or Web Audio context that could steal iOS audio focus.
2. **Sub-20ms Command Latency**: Transport actions must be dispatched and acknowledged within 20 milliseconds over local Wi-Fi.
3. **Zero Assistive Access Privileges**: All macOS interaction must use native JXA/AppleScript without requiring macOS Accessibility permissions in System Settings.
4. **Low Power Daemon**: Mac background service must idle at $\le 0.1\%$ CPU.
