# 🚦 Cadence Project Status (Single-Source-of-Truth Handshake)

> **Agent Instruction**: Read ONLY this file on chat start to instantly know the project state in <30 tokens. Do NOT bulk-read all docs.

---

## 📍 Current Position
- **Current Version**: `v0.1.0 BETA`
- **Active Stage**: Phase 3 — iOS Ergonomics & Polish (All 7 Milestones Completed!)
- **Active Milestone**: **Milestone 7: Apple Liquid Glass UI, Spring Physics & Final Polish** (Completed)
- **Recommended Model**: **Gemini 3.8 Flash** (for routine maintenance & verification)
- **Status**: Swipeable Now Playing sheet (slow no-bounce transitions), track swipe-to-skip live on port `4000`.

---

## 🎯 Immediate Next Task for Incoming Agent
1. User testing & feedback on iPhone via `http://<mac-ip>:4000`.
2. Ready for v1.0 Release candidate packaging.

---

## 🔑 Key Architectural Invariants
- **Port**: `4000` (`http://cadence.local:4000` or local LAN IP)
- **Bridge Technology**: JXA (`osascript -l JavaScript`) — zero assistive access permissions needed.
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
