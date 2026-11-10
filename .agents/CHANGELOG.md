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
