# 📑 Cadence — Complete Functional Specification & Architecture Blueprint

**Version**: v0.1.0 BETA  
**Status**: Architecture & Functional Review  
**Target Environment**: macOS (Host Engine) + iOS Safari PWA (Remote Control)

---

## 🏗️ Part 1: End-to-End System Architecture & Lifecycle

Cadence enables controlling macOS `Music.app` playback from an iPhone over local Wi-Fi without hijacking phone audio. Below are the sequential steps required for the app to function end-to-end.

```mermaid
flowchart TD
    subgraph Mac ["💻 Mac (Host Engine)"]
        MusicApp["macOS Music.app"]
        JXA["JXA Bridge Driver\n(osascript -l JavaScript)"]
        ArtCache["In-Memory Artwork Cache\n(Raw JFIF/JPEG Buffer)"]
        Daemon["Node.js Host Engine\n(Express + WS Server)"]
        Bonjour["mDNS / Bonjour Service\n(cadence.local:4000)"]
    end

    subgraph iPhone ["📱 iPhone (Safari PWA)"]
        UI["Cadence Client UI\n(Zero-latency Remote)"]
        StateStore["Client State Store\n(Optimistic UI + WS Sync)"]
    end

    MusicApp <-->|Native ScriptingBridge| JXA
    JXA -->|State Polling & Push (250ms)| Daemon
    JXA -->|Raw Hex Binary| ArtCache
    Daemon -->|REST /api/artwork| ArtCache
    Daemon <-->|Bi-directional WebSocket| StateStore
    StateStore <--> UI
    Bonjour -.->|Local Network Discovery| UI
```

### Step-by-Step Lifecycle

1. **One-Time Install & Zero-Scan Everyday Access**:
   - **First 10 seconds (One-Time Setup Only)**: You visit `http://cadence.local:4000` (or scan the launch QR code once), tap the iOS Share button, and select **"Add to Home Screen"**.
   - **Everyday Experience (Zero QR Codes, Zero Friction)**:
     - Cadence sits on your iPhone Home Screen with its own native app icon.
     - You just **tap the Cadence app icon** on your home screen.
     - It opens full-screen (standalone mode, no browser URL bars), automatically connects to the Mac over your local Wi-Fi in under 50ms, and drops you straight into the player.
     - **No scanning, no passwords every time, no typing URLs.**
2. **Mac Background Daemon (`launchd` / Menu Bar)**:
   - On your Mac, Cadence can run silently in the background as a lightweight macOS daemon (`launchd` agent).
   - Whenever your Mac is awake, Cadence is active, listening on `cadence.local:4000`. You never have to manually open a terminal.
3. **Persistent Host Discovery & PIN Pairing**:
   - The iPhone remembers the Mac's Bonjour address (`cadence.local:4000`) and a persistent pairing key in `localStorage`.
   - Even if your home Wi-Fi router changes your Mac's internal IP address, the Bonjour mDNS hostname `cadence.local` remains constant.
   - Optional Security: A 4-digit PIN layer on first connect ensures only your phone can control playback on your local network.
4. **Mac Music Bridge Initialization**:
   - The engine establishes a zero-dependency JXA bridge with macOS `Music.app`.
   - It verifies that `Music.app` is running (or prompts to launch it).
   - It performs an initial library index: scans user playlists, track persistent IDs, titles, and artists, storing a fast in-memory lookup map.
5. **Real-time State Sync Loop**:
   - The host maintains a high-efficiency 250ms ticker to detect track changes, state shifts (playing/paused), volume changes, and player position.
   - When any property changes, it broadcasts an atomic `STATE_UPDATE` payload to all connected clients over WebSockets.
6. **Artwork Streaming & Caching**:
   - When a track changes, the JXA driver extracts the raw JPEG data directly from the track’s artwork object in memory.
   - The buffer is cached in-memory with the track's persistent ID as the key.
   - The client fetches artwork via a fast stream endpoint (`GET /api/artwork?id=<persistentID>`), ensuring zero lag on the mobile UI.
7. **Command Dispatch & Optimistic Updates**:
   - When a user taps a button (e.g., Pause or Skip), the phone emits a WebSocket command (`ACTION: 'pause'`).
   - The phone UI **optimistically flips** the button state immediately (<5ms) for instant responsiveness.
   - The host executes the JXA command on `Music.app` and confirms the new state back down the WebSocket.
8. **Instant Reconnect on Unlock / App Switch**:
   - When the user locks their iPhone or switches apps, the WebSocket goes dormant.
   - The moment the user wakes their phone or opens Cadence, the client auto-reconnects, immediately issues a `GET_STATE` sync request, and brings the UI to the exact millisecond of current playback.

---

## 📱 Part 2: Screen-by-Screen & Button-by-Button Documentation

Cadence consists of **3 Core Functional Views** and **1 Utility View**, accessible via a bottom navigation dock:

```
┌──────────────────────────────────────────────┐
│  [1. Now Playing]   [2. Up Next]   [3. Lib]  │
└──────────────────────────────────────────────┘
```

---

### Screen 1: Now Playing (The Primary Remote)

This is the main dashboard when you open the app. Every control corresponds directly to a native macOS Music action.

| Element / Button | UI Description | Exact Functional Behavior |
| :--- | :--- | :--- |
| **Album Artwork** | Centered high-res square image | Displays currently playing album artwork (600x600). Double-tapping toggles "Love / Favorite" on the song in Apple Music. Fallbacks to a sleek vinyl record placeholder if track has no artwork. |
| **Track Title** | Large text below artwork | Displays `currentTrack.name`. If title exceeds screen width, smoothly marquee-scrolls. |
| **Artist & Album** | Subtitle text | Displays `currentTrack.artist` & `currentTrack.album`. Tapping artist navigates directly to that artist's tracks in the Library tab. |
| **Progress Scrubber** | Horizontal scrub bar with thumb | Shows exact position in track. The thumb advances smoothly via a local requestAnimationFrame timer synced with Mac timestamps. |
| **Elapsed Time** | Left text under scrubber | Shows `mm:ss` (e.g. `02:14`). Updates continuously. |
| **Remaining Time** | Right text under scrubber | Shows `-mm:ss` (e.g. `-01:22`). Updates continuously. |
| **Scrubber Drag/Seek** | Touch & slide on scrubber | While dragging, updates the local timestamp preview. Upon release (`onTouchEnd`), sends `SEEK` command with targeted seconds to Mac (`Music.playerPosition = targetSeconds`). |
| **Shuffle Button** | Icon on far-left of transport | Toggles shuffle mode in Apple Music (`shuffleEnabled = true/false`). Icon highlights when active. |
| **Previous Button** | `⏮` Step-backward icon | **Two-phase logic**: If song playback is $>3$ seconds in, pressing this restarts the current song from 0:00. If playback is $\le 3$ seconds in, it commands `Music.previousTrack()` to jump to the preceding song. |
| **Play / Pause Button** | Large centered toggle button | If `playerState === 'playing'`, shows Pause icon. Tapping pauses Mac playback immediately. If `playerState === 'paused'`, shows Play icon. Tapping resumes Mac playback. |
| **Next Button** | `⏭` Step-forward icon | Skips immediately to the next track via `Music.nextTrack()`. |
| **Repeat Button** | Icon on far-right of transport | Cycles through repeat states in Apple Music: `Off` $\rightarrow$ `All` $\rightarrow$ `One` $\rightarrow$ `Off`. Displays indicator badge for "repeat one". |
| **Speaker Indicator** | Pill/Badge under transport | Displays `"Playing on Mac"`. Lets user know that audio is safely routed through the Mac and will not switch to the phone. |
| **Volume Slider** | Full-width slider (0–100%) | Controls Mac `Music.soundVolume`. Dragging smoothly adjusts volume on the Mac speaker in real time. |
| **Mute / Unmute Icon** | Speaker icon left of volume | Tapping toggles volume between 0% and the previous volume level. |

---

### Screen 2: Queue & Up Next

Manages what's playing now and what's coming next.

| Element / Button | UI Description | Exact Functional Behavior |
| :--- | :--- | :--- |
| **Now Playing Card** | Highlighted card at top | Displays mini-artwork, title, artist, and a mini animated audio-wave indicator of the active song. |
| **Clear Queue Button** | Text button top right | Clears all user-queued tracks from the Cadence custom queue. |
| **Cadence Smart Queue** | Top list section | Lists songs specifically queued by the user via "Play Next" or "Play Later". |
| **Queue Reorder Handles** | Drag handles on right of row | Allows dragging songs to reorder playback priority. |
| **Swipe-to-Delete** | Left swipe on queue item | Removes that specific song from the upcoming queue. |
| **Upcoming from Playlist** | Bottom list section | Displays the upcoming songs from the currently active playlist/album in sequential order. |
| **Tap Any Upcoming Song** | Single tap on any row | Immediately jumps playback to that track on the Mac. |

---

### Screen 3: Library & Playlist Browser

Allows digging through your entire Apple Music library without touching your Mac.

| Element / Button | UI Description | Exact Functional Behavior |
| :--- | :--- | :--- |
| **Library Search Input** | Sticky search bar at top | Instant live search (sub-50ms debounce) filtering across playlist names, song titles, and artists. |
| **Playlists Tab / View** | Grid / list of user playlists | Displays all 112+ user playlists with title, track count, and cover icon. |
| **Playlist Card Tap** | Tap on a playlist card | Opens the **Playlist Detail View** showing all tracks inside that playlist. |
| **Quick Play Button** | Play button on playlist card | Immediately commands Mac to switch playback to this playlist starting from track 1 (`playlist.play()`). |
| **Quick Shuffle Button** | Shuffle button on playlist card | Sets shuffle to `true` and begins randomized playback of this playlist. |
| **Playlist Detail: Track Row** | Song row (Title, Artist, Time) | Tapping the track row immediately plays this track within the context of the playlist. |
| **Track Context Menu (`...`)** | 3-dots icon on right of row | Opens action sheet with two crucial actions: |
| ↳ **"Play Next"** | Menu item | Inserts this track into the priority queue directly after the currently playing song. |
| ↳ **"Play Later"** | Menu item | Appends this track to the end of the upcoming queue. |

---

### Screen 4: Connection & Utility Drawer

| Element / Button | UI Description | Exact Functional Behavior |
| :--- | :--- | :--- |
| **Connection Status Badge** | Green/Red indicator pill | Shows `"Connected"` or `"Connecting to Mac..."`. |
| **Host IP & Port** | Informational text | Shows active address (e.g. `http://192.168.1.45:4000` or `http://cadence.local:4000`). |
| **Refresh Library Button** | Button with reload icon | Re-scans `Music.app` to pick up any new songs, albums, or playlists recently added on the Mac. |
| **Launch Music.app Button** | Conditional button | Visible only if `Music.app` is currently closed on the Mac. Tapping sends an AppleScript command to open the application in the background. |

---

## ⚡ Part 3: WebSocket Protocol & Data Models

### 1. State Payload (`STATE_UPDATE`)
Sent automatically by Mac host upon connection and whenever state changes:
```json
{
  "type": "STATE_UPDATE",
  "data": {
    "playerState": "playing",
    "track": {
      "id": "93303066FAD75A9C",
      "name": "Theera Swasame",
      "artist": "Kapil Kapilan",
      "album": "Chithha (Original Motion Picture Soundtrack) - EP",
      "duration": 226.5,
      "artworkAvailable": true
    },
    "position": 176.9,
    "volume": 100,
    "shuffle": false,
    "repeat": "off",
    "currentPlaylist": "🚶🏽‍➡️tamil r&b",
    "timestamp": 1731196340000
  }
}
```

### 2. Client Command Payloads
Sent from phone to Mac over the WebSocket:
- **Transport**: `{ "action": "playpause" }`, `{ "action": "next" }`, `{ "action": "previous" }`
- **Seek**: `{ "action": "seek", "position": 45.2 }`
- **Volume**: `{ "action": "setVolume", "volume": 85 }`
- **Play Playlist**: `{ "action": "playPlaylist", "playlistId": "...", "startIndex": 0 }`
- **Play Track**: `{ "action": "playTrack", "trackId": "93303066FAD75A9C" }`
- **Queue Track**: `{ "action": "queueTrack", "trackId": "...", "mode": "next" | "later" }`

---

## 🛡️ Part 4: Edge Cases & Fault Tolerance

1. **Mac `Music.app` Not Open**:
   - The server detects if process `"Music"` is inactive.
   - The phone UI shows a clean `"Music.app is sleeping on your Mac"` state with a single `"Wake & Launch Music"` button.
2. **Phone Locks / Reconnects**:
   - When Safari suspends the connection in the background, the UI immediately queues an instant reconnect handshake upon waking (`window.addEventListener('visibilitychange')`), reconciling the scrubber without page refresh.
3. **No Artwork / Local File**:
   - If a track has no embedded artwork or is an uploaded cloud track without local cache, the endpoint returns a generated SVG with the song's initials and album palette.
4. **Phone Audio Isolation (The Core Goal)**:
   - The web app does **not** create any HTML5 `<audio>` elements on the phone. All audio processing remains 100% on the Mac. The phone strictly acts as a pure remote control, ensuring your phone's speaker is totally free for Instagram, TikTok, phone calls, and games.
