# 🚦 Cadence Project Status (Single-Source-of-Truth Handshake)

> **Agent Instruction**: Read ONLY this file on chat start to instantly know the project state in <30 tokens. Do NOT bulk-read all docs.

---

## 📍 Current Position
- **Current Version**: `v1.1.0`
- **Active Stage**: Stable v1.1.0 Released — Feature Complete
- **Active Milestone**: **Milestone 8: AirPlay & CoreAudio Output Device Switcher** (Completed)
- **Recommended Model**: **Gemini 3.8 Flash** (for routine maintenance & verification)
- **Status**: Stable v1.1.0 live on port `4000` with AirPlay & CoreAudio output device switching from Now Playing, iTunes/current-track artwork fallbacks, stale-while-revalidate playlists, and persistent Swift `OSAKit` + `CoreAudio` bridge.

---

## 🎯 Immediate Next Task for Incoming Agent
1. User testing on iPhone via `http://192.168.1.111:4000` (test the new output picker pill below volume!).
2. Monitor stability and address any user-requested polish.

---

## 🔑 Key Architectural Invariants
- **Port**: `4000` (`http://cadence.local:4000` or local LAN IP)
- **Bridge Technology**: Persistent native Swift `OSAKit` + `libproc` + `DistributedNotificationCenter` helper (`src/engine/music-bridge.swift`, zero `osascript` polling, zero assistive access permissions).
- **Phone Audio Isolation**: STRICTLY ZERO `<audio>` tags on phone; all audio locked to Mac hardware.
- **Hero Engine**: Top ~41% full-bleed hero, raw bottom-edge RGB sampling, adaptive WCAG B/W text contrast.

---

## 📚 Central Governance References
- Detailed Milestones Spec: [`MILESTONES.md`](file:///Users/rath/Documents/GitHub/cadence/MILESTONES.md)
- Constitution & Guardrails: [`.agents/AGENTS.md`](file:///Users/rath/Documents/GitHub/cadence/.agents/AGENTS.md)
- Active Milestone Checklist: [`.agents/ROADMAP.md`](file:///Users/rath/Documents/GitHub/cadence/.agents/ROADMAP.md)
- Product Requirements (PRD): [`PRODUCT.md`](file:///Users/rath/Documents/GitHub/cadence/PRODUCT.md)
- Design Tokens & Liquid Glass Spec: [`DESIGN.md`](file:///Users/rath/Documents/GitHub/cadence/DESIGN.md)
- Full Functional Blueprint: [`SPECIFICATION.md`](file:///Users/rath/Documents/GitHub/cadence/SPECIFICATION.md)
- Release Log: [`.agents/CHANGELOG.md`](file:///Users/rath/Documents/GitHub/cadence/.agents/CHANGELOG.md)
