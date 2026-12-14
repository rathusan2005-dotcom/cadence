# 🚦 Cadence Project Status (Single-Source-of-Truth Handshake)

> **Agent Instruction**: Read ONLY this file on chat start to instantly know the project state in <30 tokens. Do NOT bulk-read all docs.

---

## 📍 Current Position
- **Current Version**: `v1.0.0`
- **Active Stage**: Stable v1.0.0 Released — Next: v1.1.0
- **Active Milestone**: **v1.0.0 Graduated** (All 7 V1 Milestones Completed; next up: Milestone 8 — AirPlay / Output Device Switcher)
- **Recommended Model**: **Gemini 3.8 Flash** (for routine maintenance & verification)
- **Status**: Stable v1.0.0 live on port `4000` with persistent Swift `OSAKit` bridge, idle-gated WebSocket ticker, swipeable Liquid Glass Now Playing sheet, and native `Cadence Up Next` album/playlist playback.

---

## 🎯 Immediate Next Task for Incoming Agent
1. End-to-end iPhone smoke test via `http://192.168.1.111:4000` (or `http://cadence.local:4000`).
2. Kick off **Milestone 8 (v1.1.0)**: AirPlay / Output Device Switcher right in the mobile remote.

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
