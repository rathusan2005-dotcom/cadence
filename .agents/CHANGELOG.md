# 📜 Cadence Changelog

All notable changes to Cadence are documented here following the Macha 2-Zone Structure.

---

## 🏆 Official Stable Releases

### 📱 Cadence v1.2.0 — Obsidian Liquid Glass Visual Upgrade — *2026-12-14*

Cadence **v1.2.0** unifies the entire mobile remote around a crisp, dark obsidian (`#0b0c10`) Liquid Glass design language—eliminating visual clutter across Library, Playlist/Album Detail, Queue, and the interactive sheets while keeping Apple Red (`#fa2d48`) as the signature active accent and leaving Now Playing's full-bleed top-half artwork hero + adaptive accent fade completely intact.

Every workspace surface was tightened for iPhone ergonomics and scannability: Pinned Playlists now carry direct floating Play/Unpin controls, Recently Added switches to a clean single-row rounded-square album carousel, Playlist Detail showcases a floating `210px` rounded-square cover over an atmospheric top wash, and Queue gains a dedicated header with live Now Playing progress.

- ✨ **Library & Detail Refresh (`src/client/index.html`, `app.js`, `style.css`)**: Minimal SVG brand mark, emoji-free editorial shelf headings, Pinned bento cards with floating Play/Star buttons, horizontal square-tile Recently Added row, inline playlist track counts (`Name (count)`), and centered `210px` rounded-square Detail covers over an atmospheric radial glow.
- 🎨 **Now Playing, Queue & Sheet Polish (`queue.js`, `style.css`)**: Left-aligned Now Playing track metadata, Apple Red frosted active Shuffle/Repeat states, dark frosted output trigger pill, bold Queue header with frosted `Clear` pill and live mini progress bar, and artwork-headed Track Actions (`Play Next` / `Play Later`) + tight `(Active)` Audio Output rows.
- ⚙️ **Preserved Behavioral Invariants**: Retained full-bleed top-half Now Playing hero fade, auto-hiding `Connected` pill (reappearing on disconnect), and zero `<audio>` phone isolation.

### 📱 Cadence v1.1.0 — AirPlay & Mac Audio Output Switcher — *2026-12-14*

Controlling playback from the couch only solves half the friction if you still have to walk over to your Mac to switch between MacBook speakers, AirPods, a USB DAC, or your living room AirPlay TV. Cadence **v1.1.0** brings full output routing right into the mobile Now Playing sheet—requiring zero iOS permissions and zero extra macOS accessibility prompts.

By pairing `CoreAudio` device switching directly inside the persistent Swift helper with `Music.app`'s native AirPlay device controls, the iPhone remote acts as a unified hardware-feel audio router over your local Wi-Fi.

- ✨ **Unified Output Picker (`src/client/index.html`, `app.js`)**: Added an AirPlay/output pill directly beneath the Now Playing volume slider that opens a Liquid Glass picker listing both **Mac Outputs** (Built-in, Bluetooth, USB, HDMI, Virtual) and **AirPlay** targets (HomePods, TVs) with instant active checkmarks and toast feedback.
- 🎨 **Adaptive Liquid Glass Sheet (`src/client/style.css`)**: Styled the trigger pill to follow the artwork hero's WCAG foreground color, highlights red when routing via external AirPlay, and opens a 48pt touch-target frosted sheet above Now Playing with live refresh spin feedback.
- ⚙️ **Native CoreAudio + AirPlay Bridge (`music-bridge.swift`, `bridge.js`, `server.js`)**: Linked `CoreAudio` into `music-bridge.swift` (`getAudioOutputs` / `setAudioOutput`), added `Music.app` AirPlay enumeration & safe `computer`-target fallback in `bridge.js`, and exposed `GET`/`POST /api/outputs`.

### 📱 Cadence v1.0.1 — Artwork Fallbacks & Zero-Wait Cold Start — *2026-12-14*
- 🖼️ **Non-Library & Streaming Artwork Fix (`src/engine/bridge.js`, `server.js`)**: `getArtwork()` now checks `Music.app`'s active `current track` before scanning library tracks, fixing missing artwork on Apple Music Autoplay, Radio, and non-library songs.
- 🔎 **iTunes Search API Fallback (`600×600`)**: When `Music.app` has no locally cached artwork (`NO_ART`), Cadence resolves track/album metadata and fetches high-resolution `600×600` cover art from `itunes.apple.com` (never caching `null`), while `/api/artwork` drops `max-age=3600` on SVG fallbacks to `no-cache`.
- ⚡ **Zero-Wait Cold Start & Stale-While-Revalidate**: `getPlaylists()` now uses a 5-minute TTL with stale-while-revalidate + in-flight request deduplication, and `server.js` pre-warms `getState()` and `getPlaylists()` on boot.

### 📱 Cadence v1.0.0 — Stable V1 Launch: Native Swift Bridge, Liquid Glass Remote & Smart Queue — *2026-12-14*

Cadence officially graduates from its seven-milestone beta cycle to **v1.0.0**—a complete, zero-latency Apple Music Connect companion for macOS and iOS. Built from the ground up to give iPhone users effortless couch-side control over Mac-bound Hi-Fi audio without ever hijacking phone speakers or requiring fragile assistive-access permissions, Cadence bridges `Music.app` directly to Safari and iOS Home Screen PWAs over your local network.

What began as a fast JXA feasibility experiment rapidly evolved into a rock-solid native macOS engine paired with an Apple-grade mobile interface. Over the beta cycle, Cadence conquered every major friction point of remote `Music.app` automation: eliminating 52-second playlist loads with batched Apple Events (~200ms), preserving native Up Next queues through the hidden `Cadence Up Next` rotation session, and ultimately replacing repeated `osascript` spawning with a single persistent Swift helper to keep long-uptime Macs completely free of `launchservicesd` ASN exhaustion.

On the iPhone side, Cadence pairs 60fps scrubber interpolation and instant WebSocket state sync with an edge-to-edge Liquid Glass aesthetic. Full-bleed album artwork melts seamlessly into a WCAG-aware contrast header, while a swipeable Now Playing sheet, pinned playlists, folder hierarchy, smart priority queue, and swipe-to-skip gestures turn your phone into a dedicated hardware-feel remote.

- 🛡️ **Persistent Native Swift Bridge (`src/engine/music-bridge.swift`, `bridge.js`)**: Single long-lived Swift helper using in-process `OSAKit`, Darwin `libproc` process probing, and `DistributedNotificationCenter` (`com.apple.Music.playerInfo`), eliminating `osascript` polling and preventing macOS `launchservicesd` 32-bit `LSASN` overflow.
- ⚡ **Idle-Gated Real-Time Server (`src/server/server.js`)**: Native HTTP + `ws` server on port `4000` with atomic `STATE_UPDATE` broadcasts, event-driven `playerInfo` pushes, zero idle polling when no clients are connected, and instant JPEG/2×2 mosaic artwork streaming.
- 🎨 **Apple Liquid Glass Mobile Remote (`src/client/`)**: Top ~41% full-bleed hero with live bottom-edge RGB sampling and deterministic WCAG `#ffffff`/`#000000` contrast, linear spring physics, swipeable Now Playing sheet, 60fps scrubber, and swipe-to-skip gestures.
- 📚 **Native Library, Album & Playlist Playback**: Folder-grouped playlists, pinned favorites, 3-row recent albums grid, and `Cadence Up Next` bulk-slice rotation inside `"random playlist"` for sub-second tap-to-play while keeping native Shuffle, Repeat, and Next/Prev intact.
- 🧾 **Smart Priority Queue & iOS PWA Packaging**: Priority Up Next queue with auto-advance, strict zero-`<audio>` phone audio isolation, Home Screen manifest/icons, bounce locks, and instant unlock reconnection.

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
- 📂 **Native Album Playback (`Cadence Up Next` in `"random playlist"`)**: Album Play, Shuffle, and track taps populate a single hidden playlist (`Cadence Up Next`) inside the `"random playlist"` folder rotated from the tapped track (`[k..N, 1..k-1]`), letting `Music.app` run shuffle, repeat, Next/Prev, and Up Next natively without touching Mac-side playback.
- ⚡ **Bulk-Slice Playlist Track Taps (`playPlaylistTrackInSessionPlaylist`)**: Tapping any song `#k` inside a standard or smart playlist bulk-duplicates two contiguous slices (`[k..N]` + `[1..k-1]`) into `Cadence Up Next` in ~1.1s end-to-end even on 368-song playlists, preserving full playlist queue order & shuffle.

### 🛡️ Cadence v0.1.0 BETA — Persistent Native Swift Bridge & LaunchServices ASN Fix — *2026-12-06*
- 🔧 **Eliminated `osascript` Polling (`src/engine/music-bridge.swift`, `bridge.js`)**: Replaced per-poll `osascript` and `pgrep` spawning with a single persistent Swift helper using in-process `OSAKit`, Darwin `libproc` process probing, and `DistributedNotificationCenter` (`com.apple.Music.playerInfo`), preventing macOS `launchservicesd` 32-bit `LSASN` overflow on long uptimes.
- 💤 **Idle-Gated Event-Driven Ticker (`src/server/server.js`)**: Background state ticker now runs only while WebSocket clients are connected or the priority queue is non-empty, with instant push updates on `playerInfo` notifications and zero polling while idle.
