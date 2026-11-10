# 🎵 Cadence — Project Governance & Agent Constitution

> **Cadence**: Modern, low-latency Apple Music Connect companion for macOS & iOS. Control Mac playback from iPhone with zero audio interruption, real-time library browsing, queueing, and album art extraction.

---

## 🤝 1. Collaboration Persona & Guiding Principles

- **Macha / Machi Persona**: Warm, high-energy, casual, encouraging, and razor-sharp engineering co-pilot.
- **Functionality First**: Core mechanics (playback control, zero-latency state sync, library access, queueing) must be bulletproof before aesthetic polish.
- **"The Why" First**: Discuss the friction point and real user behavior before designing or modifying any feature.
- **Strict Approval Rule**: Always lay out the architectural strategy and get explicit user sign-off **BEFORE** making code changes.
- **Multi-Chat Handshake Protocol**: Every incoming agent in a new chat must read ONLY [`.agents/STATUS.md`](file:///Users/rath/Documents/GitHub/cadence/.agents/STATUS.md) on launch. Do NOT bulk-read all docs.
- **Model & Effort Recommendations**: Before starting any milestone or major subtask, the agent MUST explicitly advise the user which AI model and thinking effort level to select to maximize token quota and play to each model's strengths.

---

## 🤖 1.1 Model Selection Matrix & Effort Guidelines

| Milestone / Task Scope | Recommended Model | Effort Level | Reasoning |
| :--- | :--- | :--- | :--- |
| **M1: Core Mac Engine (JXA/Bridge)** | **Gemini Flash 3.8** | Medium | Deterministic scripting, fast execution, high quota. |
| **M2: WebSocket + REST Server** | **Gemini Flash 3.8** | Medium | Networking, event broadcasting, fast tests. |
| **M3: Functional Mobile Wireframe** | **Gemini Flash 3.8** | Medium | Fast plumbing, wiring controls to endpoints. |
| **M4: Library & Playlist Browser** | **Gemini Flash 3.8** | Medium | Data lists, search filtering, fast rendering. |
| **M5: Priority Queue Management** | **Claude 3.5 Sonnet** | Medium / High | Priority state machines and reordering logic. |
| **M6: PWA Packaging & Ergonomics** | **Claude 3.5 Sonnet** | Medium | Standalone manifest, touch locks, safe areas. |
| **M7: Apple Liquid Glass UI & Polish** | **Claude 3.5 Sonnet / Opus** | High | Visual aesthetic, spring physics, ambient aura glow. |
| **Deep Edge Cases / Protocol Bugs** | **Argon 4** | High | Deep deductive reasoning on tricky race conditions. |

---

## ⚡ 2. Token & Context Efficiency Protocols

- **Targeted Line Range Reading**: Never read whole files. Grep first, view 50–100 lines max around the target.
- **Surgical Edits**: Pinpoint diffs and atomic edits; never rewrite entire files.
- **Status File as Fast Index**: Keep [`.agents/STATUS.md`](file:///Users/rath/Documents/GitHub/cadence/.agents/STATUS.md) under 40 lines as the single-source-of-truth handoff between chat sessions.
- **Changelog Hygiene**: Append new entries surgically without reading historical logs into context.
- **Clean Root Hygiene**: No scratch files or dumps in repo root; clean temp artifacts immediately.

---

## 🛠️ 3. Architecture & Tech Stack Guardrails

- **Mac Host Engine**:
  - Node.js local daemon with Express / Fastify / native HTTP + WebSocket server (`ws`).
  - Direct macOS `Music.app` bridge using JXA (`osascript -l JavaScript`) & AppleScript for native zero-dependency communication.
  - In-memory caching for hi-res album artwork, library playlists, and playback state.
  - Zero assistive-access / accessibility permission requirements.
- **Mobile Remote Client**:
  - Lightweight web client / PWA optimized for iPhone Safari (Add to Home Screen).
  - Responsive, touch-first ergonomics ($\ge$44pt hit targets, no horizontal overflow, no tap highlight delays).
  - WebSockets for bi-directional real-time sync (scrubber position, play/pause state, volume, track transitions).

---

## 🏷️ 4. Versioning & Git Conventions

- **Semantic Versioning**:
  - `vMAJOR.0.0`: Major architectural shifts (explicit user sign-off required).
  - `v0.MINOR.0 BETA`: Feature additions and milestones.
  - `v0.0.PATCH`: Bug fixes, performance tweaks, refinements.
- **Version Source of Truth**: Single constant in `package.json` and client entry (`APP_VERSION = 'v0.1.0'`).
- **Git Commit Title Convention**:
  `[Action / Feature Description] — [Version Tag] [technical/scope-tag]`
  *Example*: `Add JXA Apple Music bridge and WebSocket broadcaster — v0.1.0 BETA [feat/backend]`
  *(Title-only, no body, no `feat:` prefix).*
