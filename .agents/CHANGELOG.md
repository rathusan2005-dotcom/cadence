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

### 📚 Cadence v0.1.0 BETA — Milestone 4: Apple Liquid Glass UI & Library Navigation — *2026-11-10*
- 🎨 **Modern Apple Liquid Glass UI**: Implemented dual-tab navigation (`Now Playing` vs `Library`) with frosted glass depth, floating bottom tab bar, and ambient radial glow.
- 📌 **Pinned Playlists Shelf**: Added one-tap pin toggle (`localStorage`) keeping favorite playlists pinned at the top of the Library tab.
- 🚗 **3-Row CarPlay / Apple TV Recent Albums Grid**: Replaced stretching track cards with a compact, 3-row horizontal grid grouping tracks by distinct Album/Single with 1-tap `playAlbum` dispatch.
- 📁 **Folder Hierarchy Grouping**: Added collapsible frosted glass folders for categorized playlists (`random playlist`, `4ALEENA`, `apple playlists`) eliminating clutter.
- ⏯️ **Unified Transport Dispatch**: Patched action casing and sandboxed artwork permission errors for instant Play/Pause toggle and zero-lag JPEG streaming.
- 🌊 **Bleeding Editorial Playlist View**: Recreated the iOS 18+ playlist screen with oversized editorial typography, dynamic atmospheric gradient hero, circular shuffle, white Play pill, and tracklist with animated equalizer bars on active tracks.
- 💊 **Floating Mini-Player Pill**: Docked frosted glass capsule floating above the bottom tab bar showing current track, thumbnail, play/pause, and next track with tap-to-expand.

- Add Cadence Smart Priority Queue, auto-advance, and Queue tab UI — v0.1.0 BETA [feat/queue]
- Add iOS PWA manifest, high-res Apple Touch icons, bounce locks, and sub-30ms phone unlock reconnection — v0.1.0 BETA [feat/pwa]

### 💎 Cadence v0.1.0 BETA — Milestone 7: Apple Liquid Glass UI, Spring Physics & Final Polish — *2026-11-10*
- 🖼️ **Full-Bleed Artwork Hero (`src/client/hero.js`, `style.css`)**: Replaced artificial ambient aura with Apple's edge-to-edge top ~41% hero header that melts directly into the sampled artwork canvas across Now Playing, Playlist, and Album detail views.
- ⚖️ **Dynamic Contrast Engine**: Real-time canvas sampler extracts bottom-edge RGB values and calculates WCAG relative luminance to deterministically pick pure `#ffffff` or `#000000` text without tinting or darkening.
- 🎨 **Music.app Cover + 2×2 Mosaic Fallback**: Dedicated endpoint `/api/playlist-artwork` extracts custom playlist covers via JXA; automatically stitches a 2×2 mosaic from the first 4 track artworks when no dedicated cover exists.
- 📌 **Pinned Hero with Parallax Sheet**: Pinned hero header behind scrolling tracklist sheet with real-time opacity fade, scale factor, and frosted glass navigation bar revealing title on scroll.
- 🌀 **Linear Spring Physics & Haptics**: Implemented native CSS `linear()` spring easings with overshoot bezier fallbacks (`--spring`, `--spring-soft`), tactile micro-scaling (`scale: 0.88`), and title marquee animation for overflowing text.
- 🚀 **Batched JXA Track Fetching**: Optimized playlist track property extraction to single Apple Events per property, dropping 780-song fetch latency from 52s down to ~200ms.
- 📲 **Swipeable Now Playing Sheet & 2-Tab Navigation**: Promoted Now Playing to an always-accessible modal sheet (expanded on launch) with 1:1 swipe-down dismissal revealing a streamlined 2-tab workspace (`Library` | `Queue`) and persistent Mini-Player; removed Mac Speakers badge and volume container background for cleaner spacing.
- 🎚️ **Calmer Sheet Motion**: Now Playing open/dismiss now uses a 0.7s zero-overshoot UIKit-style curve (`--sheet-ease`) instead of the bouncy spring.
- 👆 **Track Swipe Gesture**: Swipe left/right below the artwork to skip next/previous; sliders get an invisible touch buffer so scrubbing never skips.
- 💿 **Album Track Order**: Album track lists now sort by disc and track number. (A host-side album/playlist playback session was tried and rolled back: advancing via `track.play()` wiped the native Music.app queue.)
