# Skyline Blitz — Cloud9 Esports Booth Arcade Mini-Game

> **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 — Category 3 (Event Mini Game) + Bonus Prize (Best AI-Powered Workflow Story)**

[![License: MIT](https://img.shields.io/badge/License-MIT-00AEEF.svg)](LICENSE)

**Live Playable Booth Demo:** https://jokerzeng.github.io/skyline-blitz-c9-arena/  
**Repository:** https://github.com/JokerZeng/skyline-blitz-c9-arena

---

## Why Skyline Blitz?

Live esports booths have a brutal UX constraint: fans walking past a convention floor will only wait **60 seconds** per turn, play on unfamiliar **touchscreens or kiosk mice**, and want something loud, legible, skill-expressive, and immediately shareable.

**Skyline Blitz** is a 100% original, zero-dependency, 60-second esports reflex & tactical shotcalling arcade cabinet designed specifically for Cloud9 fan booths:

- **Instant 3-Second Onboarding:** 4 escalating broadcast rounds (`Pistol Round` → `Eco Rush` → `Buy Round` → `Overtime Clutch`) across 3 original tactical lanes (`Sector Alpha`, `Mid Conduit`, `Sector Beta`).
- **5 Distinct Original Threat Archetypes (Zero Riot IP):**
  - **Breacher Drone** — Fast flank striker (1-tap precision snap kill)
  - **Smoke Jammer** — Deploys obscuring vision fog until cleared with `Q` Pulse Scan
  - **Spike Hacker** — Plants a timed breach ring on site unless eliminated in time
  - **Shield Juggernaut** — Armored boss with directional frontal energy barrier
  - **Gold Bounty Core** — High-speed bonus orb that shaves `-3.5s` off all utility cooldowns
- **3 Signature Tactical Abilities (`Q` / `W` / `E` or Large Kiosk Touch Buttons):**
  - `[Q] Pulse Scan` — Clears all active smoke clouds and stuns/slows incoming threats
  - `[W] Aegis Dome` — Restores `+1` Site Integrity and raises a 4.5s defensive barrier
  - `[E] Stratus Strike` — Fires an orbital cyan beam vaporizing every threat in the targeted lane
- **Split-Second "Pro Shotcall" Macro Decisions:** Twice per match (`0:18` and `0:40`), time slows to 22% as the coach desk presents live win-probability intel. Nail the optimal macro rotation to ignite **6.5s of 2× Overdrive Railgun**!
- **Built for Cloud9 Event Staff & Booth Crowds:**
  - **Live Attract Mode AI** automatically plays showcase flick shots between visitors
  - **Fullscreen Booth Kiosk Mode** + dual touch magnetism / mouse precision
  - **3-Letter Arcade Tag Leaderboard** with one-click **Staff CSV Export** for live giveaway raffles
  - **1200×630 Shareable Booth Scouting Card PNG** generated client-side (Rank Tier, Score, Snap Accuracy %, Avg Reaction ms, Peak Combo, Shotcall IQ %, APM)
  - **Procedural Web Audio SFX Engine** (zero external MP3 assets, zero load latency)

---

## Tech Stack & Architecture

- **Language & Build:** TypeScript 5 (strict mode), Vite 6, HTML5 Canvas (high-DPI 60 FPS), Procedural Web Audio API
- **Testing:** Vitest 2 (`tests/rules.test.ts` — 7 unit test suites covering phase timing, hitboxes, crit/overdrive scoring, shotcall probability invariants, tag sanitization, and booth CSV export)
- **JetBrains Tooling:** Designed for **JetBrains WebStorm / Rider** + **JetBrains Air / Junie** (see [`AI_SHOWCASE.md`](AI_SHOWCASE.md) for the AI-powered development workflow story and `.idea` project configuration)

```text
src/
├── audio/sfx.ts            # Procedural Web Audio arcade sound synthesizer
├── booth/cardGenerator.ts  # 1200x630 client-side Booth Scouting Card PNG renderer
├── engine/
│   ├── types.ts            # Strict domain types for threats, telemetry, shotcalls
│   ├── rules.ts            # Pure deterministic scoring, hitboxes, shotcalls & CSV export
│   └── game.ts             # 60 FPS Canvas engine, Attract Mode AI, VFX, hitstop & shake
├── main.ts                 # Cabinet HUD wiring, kiosk controls & leaderboard persistence
└── styles.css              # Cloud9 broadcast dark-obsidian + cyan (#00AEEF) UI
tests/
└── rules.test.ts           # Vitest suite verifying core arcade & telemetry invariants
```

---

## Quick Start (Local Development)

```bash
npm install
npm test        # Runs Vitest suite (7/7 passing)
npm run dev     # Starts local Vite dev server
npm run build   # Typechecks (tsc --noEmit) and builds static bundle into docs/
```

---

## Original IP & Compliance

All characters, enemy archetypes, sector names, visuals, audio waveforms, and tactical scenarios in **Skyline Blitz** are 100% original work created for this hackathon and contain zero third-party game trademarks or copyrighted assets.

## License

MIT License — see [`LICENSE`](LICENSE).
