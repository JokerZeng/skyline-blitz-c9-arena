import type {
  DifficultyMode,
  LeaderboardEntry,
  MatchPhase,
  MatchSummary,
  RankTier,
  ShotcallScenario,
  Threat,
} from './types.ts';

export const MATCH_DURATION_MS = 60_000;
export const MAX_INTEGRITY = 5;
export const COMBO_TIMEOUT_MS = 3_400;
export const OVERDRIVE_DURATION_MS = 6_500;
export const SHOTCALL_TRIGGER_SECONDS = [18, 40] as const;

export interface DifficultyConfig {
  label: string;
  spawnIntervalStartMs: number;
  spawnIntervalEndMs: number;
  speedMultiplier: number;
  touchMagnetPx: number;
  scoreBonusMultiplier: number;
}

export const DIFFICULTY_CONFIGS: Record<DifficultyMode, DifficultyConfig> = {
  booth: {
    label: 'FAN BOOTH (60s)',
    spawnIntervalStartMs: 1180,
    spawnIntervalEndMs: 560,
    speedMultiplier: 1.0,
    touchMagnetPx: 14,
    scoreBonusMultiplier: 1.0,
  },
  pro: {
    label: 'PRO SCRIM (60s)',
    spawnIntervalStartMs: 920,
    spawnIntervalEndMs: 410,
    speedMultiplier: 1.28,
    touchMagnetPx: 4,
    scoreBonusMultiplier: 1.25,
  },
};

export const SHOTCALL_SCENARIOS: readonly ShotcallScenario[] = [
  {
    id: 'sc-eco-rotate',
    situation: '0:25 LEFT · 3v3 POST-UTILITY',
    intel: 'Enemy Jammer stack burned 2 smokes on Sector Alpha; Sector Beta anchor is isolated.',
    options: [
      {
        id: 'A',
        label: 'FAST ROTATE SECTOR BETA',
        rationale: 'Exploits empty utility window on weak anchor (+74% win prob).',
        winRatePct: 74,
        isOptimal: true,
      },
      {
        id: 'B',
        label: 'DRY RE-PEEK SECTOR ALPHA',
        rationale: 'Walks straight into stacked crossfire with zero flash cover (31% win prob).',
        winRatePct: 31,
        isOptimal: false,
      },
    ],
  },
  {
    id: 'sc-eco-save',
    situation: 'BUY ROUND · 2v4 DEFICIT',
    intel: 'Enemy Juggernaut holds Mid Conduit with full shields; next round grants team bonus.',
    options: [
      {
        id: 'A',
        label: 'FORCE SOLO HERO PUSH',
        rationale: 'Low trade equity against shielded juggernaut (22% win prob).',
        winRatePct: 22,
        isOptimal: false,
      },
      {
        id: 'B',
        label: 'EXIT TRAP + BANK ECONOMY',
        rationale: 'Secures 2 exit frags and preserves full rifle economy (+69% match equity).',
        winRatePct: 69,
        isOptimal: true,
      },
    ],
  },
  {
    id: 'sc-mid-split',
    situation: 'ECO RUSH · MID CONDUIT OPEN',
    intel: 'Recon ping confirms 3 breachers over-rotated to Sector Beta; Mid Conduit is unguarded.',
    options: [
      {
        id: 'A',
        label: 'PINCH MID CONDUIT SPLIT',
        rationale: 'Cuts defender rotation lanes and isolates flankers (+78% win prob).',
        winRatePct: 78,
        isOptimal: true,
      },
      {
        id: 'B',
        label: 'FIVE-STACK SECTOR BETA',
        rationale: 'Collisions in choke point feed enemy AoE jammer (34% win prob).',
        winRatePct: 34,
        isOptimal: false,
      },
    ],
  },
  {
    id: 'sc-overtime-fake',
    situation: 'OVERTIME CLUTCH · SPIKE CARRIER SPOTTED',
    intel: 'Spike Hacker dropped audio cue at Sector Alpha while Stratus Strike is online.',
    options: [
      {
        id: 'A',
        label: 'ANCHOR ALPHA + DENY PLANT',
        rationale: 'Denies plant clock and forces enemy into open lane (+81% win prob).',
        winRatePct: 81,
        isOptimal: true,
      },
      {
        id: 'B',
        label: 'GAMBLE STACK SECTOR BETA',
        rationale: 'Leaves active carrier uncontested on free plant site (27% win prob).',
        winRatePct: 27,
        isOptimal: false,
      },
    ],
  },
];

export function getMatchPhase(elapsedMs: number): MatchPhase {
  if (elapsedMs < 15_000) return 'PISTOL ROUND';
  if (elapsedMs < 30_000) return 'ECO RUSH';
  if (elapsedMs < 45_000) return 'BUY ROUND';
  return 'OVERTIME CLUTCH';
}

export function getSpawnIntervalMs(elapsedMs: number, mode: DifficultyMode): number {
  const cfg = DIFFICULTY_CONFIGS[mode];
  const progress = Math.max(0, Math.min(1, elapsedMs / MATCH_DURATION_MS));
  return Math.round(
    cfg.spawnIntervalStartMs - (cfg.spawnIntervalStartMs - cfg.spawnIntervalEndMs) * progress,
  );
}

export function computeComboMultiplier(combo: number, overdriveActive: boolean): number {
  const base = Math.min(6, 1 + Math.floor(Math.max(0, combo) / 4));
  return overdriveActive ? base * 2 : base;
}

export interface HitEvaluation {
  hit: boolean;
  headshot: boolean;
  distance: number;
}

export function evaluateShotHit(
  shotX: number,
  shotY: number,
  threat: Pick<Threat, 'x' | 'y' | 'radius'>,
  magnetPaddingPx: number,
): HitEvaluation {
  const dx = shotX - threat.x;
  const dy = shotY - threat.y;
  const distance = Math.hypot(dx, dy);
  const effectiveRadius = threat.radius + Math.max(0, magnetPaddingPx);
  if (distance > effectiveRadius) {
    return { hit: false, headshot: false, distance };
  }
  const coreRadius = threat.radius * 0.48;
  return {
    hit: true,
    headshot: distance <= coreRadius,
    distance,
  };
}

export function computeHitScore(
  baseValue: number,
  combo: number,
  headshot: boolean,
  overdriveActive: boolean,
  mode: DifficultyMode,
): number {
  const mult = computeComboMultiplier(combo, overdriveActive);
  const critBonus = headshot ? 1.5 : 1.0;
  const modeBonus = DIFFICULTY_CONFIGS[mode].scoreBonusMultiplier;
  return Math.round(baseValue * mult * critBonus * modeBonus);
}

export function computeRankTier(score: number): RankTier {
  if (score >= 22_000) return 'SKYLINE MVP';
  if (score >= 15_000) return 'ALL-STAR';
  if (score >= 9_500) return 'PRO CIRCUIT';
  if (score >= 5_000) return 'CONTENDER';
  return 'ROOKIE';
}

export function sanitizeArcadeTag(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  return cleaned.length > 0 ? cleaned.padEnd(3, 'X') : 'C9F';
}

export function buildMatchSummary(input: {
  tag: string;
  mode: DifficultyMode;
  score: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  reactionTimesMs: number[];
  peakCombo: number;
  threatsCleared: number;
  shotcallsAttempted: number;
  shotcallsCorrect: number;
  abilitiesUsed: number;
  elapsedMs: number;
  integrityRemaining: number;
  timestampIso?: string;
}): MatchSummary {
  const accuracyPct =
    input.shotsFired > 0 ? Math.round((input.shotsHit / input.shotsFired) * 100) : 0;
  const avgReactionMs =
    input.reactionTimesMs.length > 0
      ? Math.round(
          input.reactionTimesMs.reduce((acc, v) => acc + v, 0) / input.reactionTimesMs.length,
        )
      : 0;
  const shotcallIqPct =
    input.shotcallsAttempted > 0
      ? Math.round((input.shotcallsCorrect / input.shotcallsAttempted) * 100)
      : 100;
  const minutes = Math.max(0.1, input.elapsedMs / 60_000);
  const totalActions = input.shotsFired + input.abilitiesUsed + input.shotcallsAttempted;
  const apm = Math.round(totalActions / minutes);

  return {
    tag: sanitizeArcadeTag(input.tag),
    mode: input.mode,
    score: Math.max(0, Math.round(input.score)),
    rank: computeRankTier(input.score),
    shotsFired: input.shotsFired,
    shotsHit: input.shotsHit,
    headshots: input.headshots,
    accuracyPct,
    avgReactionMs,
    peakCombo: input.peakCombo,
    threatsCleared: input.threatsCleared,
    shotcallsAttempted: input.shotcallsAttempted,
    shotcallsCorrect: input.shotcallsCorrect,
    shotcallIqPct,
    apm,
    integrityRemaining: Math.max(0, input.integrityRemaining),
    survivedFullMatch: input.integrityRemaining > 0 && input.elapsedMs >= MATCH_DURATION_MS,
    timestampIso: input.timestampIso ?? new Date().toISOString(),
  };
}

export const DEFAULT_BOOTH_LEADERBOARD: LeaderboardEntry[] = [
  {
    tag: 'C9J',
    score: 24800,
    rank: 'SKYLINE MVP',
    mode: 'pro',
    accuracyPct: 91,
    avgReactionMs: 368,
    peakCombo: 24,
    timestampIso: '2026-12-27T18:00:00.000Z',
  },
  {
    tag: 'SKY',
    score: 18450,
    rank: 'ALL-STAR',
    mode: 'booth',
    accuracyPct: 86,
    avgReactionMs: 420,
    peakCombo: 19,
    timestampIso: '2026-12-27T18:15:00.000Z',
  },
  {
    tag: 'BLZ',
    score: 13900,
    rank: 'PRO CIRCUIT',
    mode: 'booth',
    accuracyPct: 81,
    avgReactionMs: 472,
    peakCombo: 14,
    timestampIso: '2026-12-27T18:30:00.000Z',
  },
  {
    tag: 'JET',
    score: 9850,
    rank: 'PRO CIRCUIT',
    mode: 'booth',
    accuracyPct: 77,
    avgReactionMs: 515,
    peakCombo: 11,
    timestampIso: '2026-12-27T18:45:00.000Z',
  },
  {
    tag: 'FAN',
    score: 6200,
    rank: 'CONTENDER',
    mode: 'booth',
    accuracyPct: 72,
    avgReactionMs: 580,
    peakCombo: 8,
    timestampIso: '2026-12-27T19:00:00.000Z',
  },
];

export function mergeLeaderboard(
  current: LeaderboardEntry[],
  next: LeaderboardEntry,
  maxEntries = 10,
): LeaderboardEntry[] {
  return [...current, next]
    .sort((a, b) => b.score - a.score || b.accuracyPct - a.accuracyPct)
    .slice(0, maxEntries);
}

export function exportLeaderboardCsv(entries: LeaderboardEntry[]): string {
  const header = 'rank_pos,tag,score,tier,mode,accuracy_pct,avg_reaction_ms,peak_combo,timestamp_iso';
  const rows = entries.map((e, idx) =>
    [
      idx + 1,
      e.tag,
      e.score,
      `"${e.rank}"`,
      e.mode,
      e.accuracyPct,
      e.avgReactionMs,
      e.peakCombo,
      e.timestampIso,
    ].join(','),
  );
  return [header, ...rows].join('\n');
}
