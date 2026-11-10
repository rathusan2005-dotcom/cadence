# 🏆 Cadence — Milestones & Execution Roadmap

This document outlines the **7 core milestones** required to build Cadence from zero to a production-grade, Apple-aesthetic remote controller. Each milestone is self-contained with explicit deliverables, acceptance criteria, and model recommendations.

---

## 🗺️ Milestone Summary Matrix

| Milestone | Focus Area | Primary Deliverables | Target Model & Effort |
| :--- | :--- | :--- | :--- |
| **M1** | Core Mac Engine | Native JXA driver, artwork extractor, CLI test runner | **Gemini Flash 3.8** (Medium) |
| **M2** | Host Server & Sync | Node.js daemon, WebSocket hub, mDNS, REST endpoints | **Gemini Flash 3.8** (Medium) |
| **M3** | Functional Remote UI | Live transport controls, scrubber, volume, real-time sync | **Gemini Flash 3.8** (Medium) |
| **M4** | Library & Playlists | 112+ playlist browser, search filter, one-tap playback | **Gemini Flash 3.8** (Medium) |
| **M5** | Smart Queue System | "Play Next", "Play Later", queue reorder & auto-advance | **Claude 3.5 Sonnet** (Medium) |
| **M6** | iOS PWA & Ergonomics | Standalone Home Screen app, zero-bounce, auto-reconnect | **Claude 3.5 Sonnet** (Medium) |
| **M7** | Liquid Glass Polish | Frosted glassmorphism, dynamic aura, spring physics | **Claude 3.5 Sonnet / Opus** (High) |

---

## 📦 Detailed Milestone Breakdown

### 🎯 Milestone 1: Core Mac Engine & JXA Bridge Driver
- **Goal**: Build and verify the native, zero-dependency communication layer between Node.js and macOS `Music.app`.
- **What We Are Achieving**:
  - `src/engine/bridge.js`: JXA script runner interfacing directly with macOS `Music.app` via `osascript -l JavaScript`.
  - `getState()`: Instantly fetches currently playing track name, artist, album, duration, player position, volume, shuffle, repeat, and play/pause state in a single JSON payload.
  - `executeAction(action, payload)`: Executes transport commands (`play`, `pause`, `playpause`, `nextTrack`, `previousTrack`, `seek`, `setVolume`, `toggleShuffle`, `cycleRepeat`).
  - `getArtwork(trackId)`: Extracts raw JFIF/JPEG binary image buffers directly from `Music.app` memory with an in-memory cache.
  - `getPlaylists()`: Enumerates all user playlists with titles and track counts.
  - `test-bridge.js`: Automated CLI verification script to stress-test every command against running `Music.app` without human intervention.
- **Acceptance Criteria**:
  - Command response latency $<20$ms.
  - Clean extraction of 600x600 album artwork buffer.
  - Zero assistive access / accessibility permission prompts.

---

### 📡 Milestone 2: Real-time Host Server (WebSocket + REST Engine)
- **Goal**: Expose the Mac engine over the local Wi-Fi network with bidirectional real-time state synchronization.
- **What We Are Achieving**:
  - `src/server.js`: Lightweight HTTP and WebSocket daemon running on port `4000`.
  - **REST Endpoints**:
    - `GET /api/state`: Current playback snapshot.
    - `GET /api/artwork`: High-speed binary image stream with HTTP caching headers (`Cache-Control`).
    - `GET /api/playlists`: Array of playlists.
    - `GET /api/playlists/:id/tracks`: Tracks inside a specific playlist.
    - `POST /api/action`: Fallback REST command dispatcher.
  - **WebSocket Hub (`ws`)**:
    - 250ms state polling ticker that broadcasts atomic `STATE_UPDATE` messages whenever track, position, or volume shifts.
    - Instant command ingestion (`ACTION: 'playpause'`, `SEEK: 45.2`, `VOLUME: 80`).
  - **Zero-Config Local Discovery**:
    - Registers Bonjour / mDNS service for `http://cadence.local:4000`.
    - Generates a terminal QR code on launch for 1-second iPhone pairing.
- **Acceptance Criteria**:
  - Phone browser can connect to `http://cadence.local:4000/api/state` and receive live data.
  - State broadcast latency $<10$ms over local Wi-Fi.

---

### 📱 Milestone 3: Functional Mobile Web Remote (Transport & Scrubbing)
- **Goal**: Build the first interactive mobile web interface where every button actually controls the Mac.
- **What We Are Achieving**:
  - Mobile web client served directly by the Mac host.
  - **Now Playing Screen**:
    - Live album artwork with fallback vinyl placeholder.
    - Real-time track title, artist, and album.
    - **Interactive Progress Scrubber**: Smooth local timer interpolation with touch-and-drag seek.
    - **Primary Transport**: Play/Pause toggle with optimistic UI updates, Next track, Previous track (with 3-second restart logic).
    - **Volume & Mute Controls**: Full-width slider controlling Mac hardware volume, speaker indicator ("Playing on Mac").
    - **Shuffle & Repeat**: Mode toggles reflecting actual `Music.app` settings.
- **Acceptance Criteria**:
  - Tapping Play/Pause on iPhone flips playback on Mac speaker within 15ms.
  - Dragging the seek slider immediately jumps Mac playback position.
  - Absolutely zero `<audio>` elements on the phone—Mac remains the sole audio emitter.

---

### 📚 Milestone 4: Library & Playlist Browser
- **Goal**: Allow users to dig through their entire Apple Music library from their phone.
- **What We Are Achieving**:
  - **Library Navigation View**:
    - Instant search bar with sub-50ms debounce (searches playlists, songs, artists).
    - Grid and list view of all 112+ user playlists.
    - Playlist card with cover art preview, track count, and quick "Play" / "Shuffle" buttons.
  - **Playlist Detail Screen**:
    - Full song listing with track numbers, titles, artists, and durations.
    - Tapping any track immediately starts playback from that track in `Music.app`.
- **Acceptance Criteria**:
  - Can search and locate any playlist on the Mac in $<100$ms.
  - Tapping a song switches playback on the Mac seamlessly.

---

### ⏳ Milestone 5: Queue Management & Cadence Smart Queue
- **Goal**: Build a dependable "Play Next" and "Play Later" queue system that bypasses Apple Music's locked cloud queue.
- **What We Are Achieving**:
  - **Queue / Up Next View**:
    - "Now Playing" hero card.
    - "Upcoming from Playlist": Preview of next sequential songs in the active playlist/album.
    - **Cadence Smart Priority Queue**: User-queued tracks stored in host memory.
  - **Track Action Context Menu (`...`)**:
    - "Play Next": Inserts song directly after the current playing track.
    - "Play Later": Appends song to the end of the priority queue.
  - **Queue Interaction**:
    - Drag-and-drop handles to reorder upcoming tracks.
    - Swipe-to-delete to remove songs from queue.
    - Host auto-advance listener: When a song finishes, the host automatically plays the next item from the Cadence Smart Queue.
- **Acceptance Criteria**:
  - Queued songs execute reliably without skipping or double-triggering.
  - User can reorder queue on iPhone and watch sequence update in real time.

---

### 📲 Milestone 6: iOS PWA Packaging & Mobile Ergonomics
- **Goal**: Transform the web remote into a standalone, fullscreen iPhone app that auto-connects upon opening.
- **What We Are Achieving**:
  - `manifest.json` and Apple PWA headers (`apple-mobile-web-app-capable: yes`, `black-translucent` status bar).
  - High-res Cadence app icon for iOS Home Screen.
  - **Safe Area Adaptation**: Adapts cleanly to iPhone Dynamic Island, notch, and home swipe bar (`env(safe-area-inset-top)`).
  - **Touch Ergonomics**: Minimum 44pt touch hitboxes, horizontal bounce lock (`overflow-x: hidden`), tap highlight removal.
  - **Zero-Friction Everyday Auto-Connect**:
    - Saves Mac Bonjour URL (`cadence.local:4000`) and pairing token in `localStorage`.
    - Detects iOS app wake (`visibilitychange`) and immediately resumes WebSocket state without page reloading.
- **Acceptance Criteria**:
  - Tap icon on iPhone Home Screen $\rightarrow$ opens full screen with zero Safari browser chrome.
  - Reconnects to Mac in $<50$ms after phone unlock.

---

### ✨ Milestone 7: Apple Liquid Glass UI, Spring Physics & Final Polish
- **Goal**: Elevate the functional remote into an authentic, luxury Apple-designed interface.
- **What We Are Achieving**:
  - **Liquid Glass Aesthetic**: Translucent frosted panels (`backdrop-filter: blur(28px)`), subtle inset hairline borders, soft layered drop shadows.
  - **Dynamic Ambient Aura**: Dynamic background that extracts dominant colors from current album art and renders a soft, flowing radial glow.
  - **Tactile Spring Physics**: 450ms–520ms spring curves on button taps, smooth marquee scrolling for long titles, and fluid drawer sheet transitions.
  - **Haptic Visual Cues**: Subtle micro-scaling (`scale: 0.94`) on touch down for tactile feedback.
- **Acceptance Criteria**:
  - Fluid 60fps animations on iPhone Safari.
  - Visual hierarchy and aesthetic indistinguishable from native Apple software.
