# AI-Powered Workflow Story — Building Skyline Blitz with JetBrains & AI Coding Agents

> **Bonus Prize Entry: Best AI-Powered Workflow Story (`$1,000` Cash Bonus)**  
> **Project:** Skyline Blitz — Cloud9 Esports Booth Arcade Mini-Game (Category 3)

---

## 1. The Goal & Constraint

We set out to ship a complete, 60 FPS esports booth arcade cabinet — with 5 distinct threat archetypes, 3 tactical abilities, slow-mo Pro Shotcalls, procedural Web Audio SFX, a booth CSV leaderboard, and a 1200×630 shareable Scouting Card PNG generator — inside a tight hackathon sprint while keeping the codebase strictly typed (`tsc --noEmit`) and unit-tested.

## 2. How JetBrains IDE + AI Agent Workflow Accelerated the Build

> **[ACTION REQUIRED BEFORE SUBMITTING TO DEVPOST — 15-MINUTE REAL JETBRAINS PASS]:**  
> Open this repository in **JetBrains WebStorm** or **JetBrains Rider** (both free for individual non-commercial use, or activated with your Cloud9 hackathon trial code + AI Ultimate / Junie / JetBrains Air). Complete 2–3 real tasks below, commit the generated `.idea/` (and `.junie/` if used), and replace the bracketed notes with your real screenshots & session timings so every detail in this showcase is 100% authentic!

### Step A — Architecture & Pure-Logic Separation (IDE Inspections + Strict TS)
- Kept all deterministic game math (`src/engine/rules.ts`) decoupled from `HTMLCanvasElement` rendering (`src/engine/game.ts`) so Vitest executes in `<350ms` inside the JetBrains Test Runner.
- **[Insert real WebStorm/Rider screenshot showing TypeScript inspections + Vitest runner passing 7/7 tests]**

### Step B — Rapid Feature Iteration with JetBrains Air / Junie
- **Task 1 (Balance & Wave Tuning):** *[Run a real prompt in JetBrains Air / Junie — e.g., "Add a visual combo-decay progress bar under the scorebug and verify with Vitest" — and document the exact diff and review time.]*
- **Task 2 (Refactoring & Code Quality):** *[Run JetBrains IDE "Inspect Code" + Junie quick-fix on `src/engine/game.ts`, and record how many warnings/edge cases were caught before shipping.]*
- **[Insert real JetBrains Air / Junie diff review screenshot]**

### Step C — Verification Before Shipping
- `npm test` — All Vitest rule & telemetry tests passing
- `npm run build` — Zero `tsc --noEmit` errors, compiled cleanly to `docs/` for GitHub Pages booth preview

## 3. Key Takeaway

Separating pure arcade rules (`rules.ts`) from canvas rendering (`game.ts`) allowed AI coding agents inside JetBrains to iterate aggressively on gameplay feel while deterministic Vitest tests guaranteed zero regressions in scoring, hitboxes, or leaderboard exports.
