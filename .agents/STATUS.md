# 🚦 Cadence Project Status (Single-Source-of-Truth Handshake)

> **Agent Instruction**: Read ONLY this file on chat start to instantly know the project state in <30 tokens. Do NOT bulk-read all docs.

---

## 📍 Current Position
- **Current Version**: `v0.1.0 BETA`
- **Active Stage**: Phase 2 — Mobile Client UI & Library Navigation
- **Active Milestone**: **Milestone 4: Library & Playlist Browser**
- **Recommended Model**: **Gemini Flash 3.8** (or **Claude 3.5 Sonnet** for UI)
- **Status**: Milestones 1–3 complete. Remote running live on port 4000.

---

## 🎯 Immediate Next Task for Incoming Agent
1. Implement Library & Playlist browser tab in `src/client/`.
2. Connect live search filter across 80+ Mac playlists.
3. Add playlist track drill-down with one-tap playback dispatch.

---

## 🔑 Key Architectural Invariants
- **Port**: `4000` (`http://cadence.local:4000`)
- **Bridge Technology**: JXA (`osascript -l JavaScript`) — zero assistive access permissions needed.
- **Phone Audio Isolation**: STRICTLY ZERO `<audio>` tags on phone; all audio locked to Mac hardware.
- **Model Plan**: Gemini Flash for Milestones 1–4 (backend & logic); Claude Sonnet/Opus for Milestones 5–7 (Apple Liquid Glass UI & spring physics).

---

## 📚 Central Governance References
- Detailed Milestones Spec: [`MILESTONES.md`](file:///Users/rath/Documents/GitHub/cadence/MILESTONES.md)
- Constitution & Guardrails: [`.agents/AGENTS.md`](file:///Users/rath/Documents/GitHub/cadence/.agents/AGENTS.md)
- Active Milestone Checklist: [`.agents/ROADMAP.md`](file:///Users/rath/Documents/GitHub/cadence/.agents/ROADMAP.md)
- Product Requirements (PRD): [`PRODUCT.md`](file:///Users/rath/Documents/GitHub/cadence/PRODUCT.md)
- Design Tokens & Liquid Glass Spec: [`DESIGN.md`](file:///Users/rath/Documents/GitHub/cadence/DESIGN.md)
- Full Functional Blueprint: [`SPECIFICATION.md`](file:///Users/rath/Documents/GitHub/cadence/SPECIFICATION.md)
- Release Log: [`.agents/CHANGELOG.md`](file:///Users/rath/Documents/GitHub/cadence/.agents/CHANGELOG.md)
