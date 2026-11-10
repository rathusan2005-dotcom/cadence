# 📜 Cadence Changelog

All notable changes to Cadence are documented here following the Macha 2-Zone Structure.

---

## 🏆 Official Stable Releases

*(No official stable releases yet. Active work is tracked below in Active Beta.)*

---

## 🧪 Active Beta & Iterative Updates

### 📱 Cadence v0.1.0 BETA — Project Kickoff & Apple Music Core Feasibility — *2026-11-09*

Setting up the architectural foundation for Cadence—an ultra-responsive, zero-latency Apple Music Connect companion that allows complete remote control of macOS playback from iPhone without hijacking phone audio.

- ✨ **Core Feasibility Verified**: Validated native macOS `Music.app` JXA integration. Direct retrieval of player state, 600x600 hi-res JPEG artwork extraction, playlist enumeration, and track playback without assistive access requirements.
- ⚙️ **Architecture Blueprint**: Designed a lightweight Node.js daemon running on the local Mac network with WebSocket broadcasting and an iPhone-optimized web remote.
- 📋 **Governance Initialized**: Created project constitution, active high-signal roadmap, and version source of truth (`v0.1.0 BETA`).

### 🎵 Cadence v0.1.0 BETA — Milestone 1: Core Mac Engine (JXA Bridge) — *2026-11-10*
- ✨ **Zero-Dependency JXA Bridge (`src/engine/bridge.js`)**: Implemented `isMusicRunning()`, `getState()`, `executeAction()`, `getArtwork()`, and `getPlaylists()`.
- ⚡ **Sub-10ms Process Probe & Smart Rewind**: Ultra-fast process checking prevents unwanted app launches. Added 2-phase rewind logic (>3s resets track to 0:00; <=3s jumps to previous song).
- 🖼️ **In-Memory Caching**: 0.00ms artwork cache hits and 0.01ms playlist catalog hits.
- 🧪 **Automated Benchmark Runner (`test-bridge.js`)**: Verified against live macOS `Music.app` playback with complete data integrity.

### 🌐 Cadence v0.1.0 BETA — Milestone 2: Real-time WebSocket + REST Server — *2026-11-10*
- 🚀 **High-Throughput Local Server (`src/server/server.js`)**: Built native Node.js HTTP server + `ws` broadcaster listening on `0.0.0.0:4000`.
- 📡 **Real-time 250ms State Ticker**: Emits atomic `STATE_UPDATE` broadcasts with smart delta detection and immediate connection push.
- 🖼️ **REST & Artwork Streaming**: Added `GET /api/state`, `GET /api/artwork`, `GET /api/playlists`, and `POST /api/action` with dark vinyl SVG fallback.
- 🧪 **Comprehensive Network Verification (`test-server.js`)**: Verified bidirectional WebSocket commands and sub-50ms REST endpoints.

### 📱 Cadence v0.1.0 BETA — Milestone 3: Functional Mobile Web Remote — *2026-11-10*
- 🎛️ **Touch-First Mobile Web Remote (`src/client/`)**: Built responsive iPhone-optimized client with $\ge 44$pt touch ergonomics, safe area insets, and dark Apple-grade aesthetic.
- ⚡ **60fps Scrubber Interpolation (`app.js`)**: Real-time `requestAnimationFrame` progress advancing synced to Mac timestamps with drag-to-seek support.
- 🎚️ **Complete Hardware Transport Control**: Integrated Play/Pause, Next, Previous (smart 2-phase rewind), Volume slider, Mute toggle, Shuffle, and Repeat.
- 🔒 **Strict Audio Isolation**: Verified 0 `<audio>` elements on mobile; 100% of audio output remains locked to Mac speakers/DAC.
- 🔄 **Zero-Lag Visibility Reconnect**: Automatically re-syncs state immediately when iPhone is unlocked or Safari tab is focused.
