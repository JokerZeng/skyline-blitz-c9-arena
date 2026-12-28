import { describe, expect, it } from 'vitest';
import {
  buildMatchSummary,
  computeComboMultiplier,
  computeHitScore,
  computeRankTier,
  DEFAULT_BOOTH_LEADERBOARD,
  evaluateShotHit,
  exportLeaderboardCsv,
  getMatchPhase,
  getSpawnIntervalMs,
  mergeLeaderboard,
  sanitizeArcadeTag,
  SHOTCALL_SCENARIOS,
} from '../src/engine/rules.ts';

describe('Skyline Blitz core rules & esports telemetry', () => {
  it('transitions smoothly through all 4 broadcast match phases', () => {
    expect(getMatchPhase(0)).toBe('PISTOL ROUND');
    expect(getMatchPhase(15_000)).toBe('ECO RUSH');
    expect(getMatchPhase(30_000)).toBe('BUY ROUND');
    expect(getMatchPhase(45_000)).toBe('OVERTIME CLUTCH');
  });

  it('accelerates spawn pacing over the 60-second clock and scales by mode', () => {
    const startBooth = getSpawnIntervalMs(0, 'booth');
    const endBooth = getSpawnIntervalMs(60_000, 'booth');
    const startPro = getSpawnIntervalMs(0, 'pro');
    expect(endBooth).toBeLessThan(startBooth);
    expect(startPro).toBeLessThan(startBooth);
  });

  it('evaluates precision core crits vs body hits and touch magnetism', () => {
    const target = { x: 200, y: 200, radius: 25 };
    const bullseye = evaluateShotHit(205, 200, target, 10);
    expect(bullseye.hit).toBe(true);
    expect(bullseye.headshot).toBe(true);

    const edge = evaluateShotHit(222, 200, target, 10);
    expect(edge.hit).toBe(true);
    expect(edge.headshot).toBe(false);

    const miss = evaluateShotHit(260, 200, target, 10);
    expect(miss.hit).toBe(false);
  });

  it('doubles combo multipliers during Overdrive and applies Pro Scrim bonus', () => {
    expect(computeComboMultiplier(8, false)).toBe(3);
    expect(computeComboMultiplier(8, true)).toBe(6);

    const boothScore = computeHitScore(120, 8, true, false, 'booth');
    const proOverdriveScore = computeHitScore(120, 8, true, true, 'pro');
    expect(boothScore).toBe(540);
    expect(proOverdriveScore).toBe(1350);
  });

  it('every Pro Shotcall scenario has exactly one optimal high-winrate macro option', () => {
    for (const sc of SHOTCALL_SCENARIOS) {
      const optimal = sc.options.filter((o) => o.isOptimal);
      const suboptimal = sc.options.filter((o) => !o.isOptimal);
      expect(optimal).toHaveLength(1);
      expect(suboptimal).toHaveLength(1);
      expect(optimal[0].winRatePct).toBeGreaterThan(suboptimal[0].winRatePct);
    }
  });

  it('sanitizes 3-letter arcade booth tags and computes accurate scouting telemetry', () => {
    expect(sanitizeArcadeTag('c9!')).toBe('C9X');
    expect(sanitizeArcadeTag('joker')).toBe('JOK');
    expect(sanitizeArcadeTag('')).toBe('C9F');

    const summary = buildMatchSummary({
      tag: 'jkr',
      mode: 'pro',
      score: 23_100,
      shotsFired: 50,
      shotsHit: 44,
      headshots: 21,
      reactionTimesMs: [320, 400, 380],
      peakCombo: 18,
      threatsCleared: 41,
      shotcallsAttempted: 2,
      shotcallsCorrect: 2,
      abilitiesUsed: 7,
      elapsedMs: 60_000,
      integrityRemaining: 4,
      timestampIso: '2026-12-28T07:00:00.000Z',
    });

    expect(summary.rank).toBe('SKYLINE MVP');
    expect(summary.accuracyPct).toBe(88);
    expect(summary.avgReactionMs).toBe(367);
    expect(summary.shotcallIqPct).toBe(100);
    expect(summary.survivedFullMatch).toBe(true);
    expect(computeRankTier(4999)).toBe('ROOKIE');
  });

  it('merges booth leaderboard in descending order and exports valid staff CSV', () => {
    const merged = mergeLeaderboard(DEFAULT_BOOTH_LEADERBOARD, {
      tag: 'ACE',
      score: 26_500,
      rank: 'SKYLINE MVP',
      mode: 'pro',
      accuracyPct: 94,
      avgReactionMs: 340,
      peakCombo: 27,
      timestampIso: '2026-12-28T07:10:00.000Z',
    });
    expect(merged[0].tag).toBe('ACE');
    const csv = exportLeaderboardCsv(merged);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('rank_pos,tag,score');
    expect(lines[1]).toContain('1,ACE,26500,"SKYLINE MVP"');
  });
});
