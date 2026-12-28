# Methodology Write-Up — Skyline Blitz (Category 3: Event Mini Game)

## 1. Problem: Why Most Hackathon Mini-Games Fail at a Live Esports Booth

A real Cloud9 event booth (LCS, VCT, GDC, or fan expo) is noisy, crowded, and fast-moving. Standard browser games break down on an event floor for four predictable reasons:

1. **Long onboarding kills queue throughput:** If a visitor needs 45 seconds to read controls, the booth line stalls.
2. **Mouse-only precision alienates casual fans on touchscreens:** Booth kiosks frequently run on large touch displays or shared mice.
3. **No event-staff workflow:** Booth managers need a fast way to capture top scores for hourly merch giveaways without manually typing scores into a spreadsheet.
4. **No takeaway artifact:** Once the match ends, fans walk away without a shareable proof of their performance.

## 2. Design & Engineering Solution

**Skyline Blitz** solves every booth constraint directly in the game loop and architecture:

- **Strict 60-Second 4-Round Arc (`src/engine/rules.ts`):** Every match lasts at most 60 seconds, moving through *Pistol Round (0–15s)*, *Eco Rush (15–30s)*, *Buy Round (30–45s)*, and *Overtime Clutch (45–60s)*. Spawn interval curves smoothly from `1180ms` down to `560ms` in Fan Booth mode (`920ms` → `410ms` in Pro Scrim mode).
- **Reflex + Esports IQ Fusion:** Pure aim trainers feel repetitive, while deep strategy games are too slow for booths. Skyline Blitz combines high-tempo flick aiming (`1.5×` precision bullseye crits + 3 tactical abilities) with two **Pro Shotcall** slow-motion macro calls (`0:18` and `0:40`) grounded in real win-probability trade-offs (e.g., rotating against spent utility vs. dry re-peeking a crossfire). Calling the optimal play rewards **2× Overdrive** for 6.5 seconds.
- **Dual Input Calibration:** Pointer events distinguish touch (`pointerType === 'touch'`) from desktop mouse input, applying subtle touch magnetism (`+10px` forgiveness) so tablet/kiosk players feel crisp while Pro Scrim desktop players get tight precision.
- **Zero-Asset Reliability:** Convention Wi-Fi is notoriously flaky. Both rendering (vector Canvas silhouettes + particle engine) and sound (`src/audio/sfx.ts` Web Audio synthesizer) are 100% procedural, shipping in a **~51 KB total uncompressed bundle** that runs offline at 60 FPS.
- **Event Ops Built In:** Live **Attract Mode AI** draws foot traffic when idle; a 3-letter arcade tag leaderboard exports clean CSV (`exportLeaderboardCsv`) for event staff; and `src/booth/cardGenerator.ts` renders a downloadable **1200×630 Scouting Card PNG** on the spot.

## 3. Verification & Quality

All deterministic game rules (phase progression, spawn acceleration, hitbox precision, overdrive multipliers, shotcall invariants, tag sanitization, and CSV formatting) are decoupled from Canvas rendering into `src/engine/rules.ts` and verified via Vitest (`npm test`) plus strict TypeScript compilation (`tsc --noEmit`).
