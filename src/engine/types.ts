export type DifficultyMode = 'booth' | 'pro';

export type MatchPhase = 'PISTOL ROUND' | 'ECO RUSH' | 'BUY ROUND' | 'OVERTIME CLUTCH';

export type ThreatKind = 'breacher' | 'jammer' | 'hacker' | 'juggernaut' | 'bounty';

export type AbilityKey = 'pulse' | 'aegis' | 'stratus';

export type RankTier = 'ROOKIE' | 'CONTENDER' | 'PRO CIRCUIT' | 'ALL-STAR' | 'SKYLINE MVP';

export interface Threat {
  id: number;
  kind: ThreatKind;
  lane: 0 | 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  shielded: boolean;
  spawnedAtMs: number;
  plantProgress: number; // 0..1 for hacker units
  stunnedUntilMs: number;
  revealedUntilMs: number;
  hitFlashMs: number;
  value: number;
}

export interface SmokeCloud {
  id: number;
  x: number;
  y: number;
  radius: number;
  expiresAtMs: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  lifeMs: number;
  maxLifeMs: number;
}

export interface AbilityState {
  key: AbilityKey;
  hotkey: string;
  label: string;
  cooldownMs: number;
  readyAtMs: number;
}

export interface ShotcallOption {
  id: 'A' | 'B';
  label: string;
  rationale: string;
  winRatePct: number;
  isOptimal: boolean;
}

export interface ShotcallScenario {
  id: string;
  situation: string;
  intel: string;
  options: [ShotcallOption, ShotcallOption];
}

export interface MatchSummary {
  tag: string;
  mode: DifficultyMode;
  score: number;
  rank: RankTier;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  accuracyPct: number;
  avgReactionMs: number;
  peakCombo: number;
  threatsCleared: number;
  shotcallsAttempted: number;
  shotcallsCorrect: number;
  shotcallIqPct: number;
  apm: number;
  integrityRemaining: number;
  survivedFullMatch: boolean;
  timestampIso: string;
}

export interface LeaderboardEntry {
  tag: string;
  score: number;
  rank: RankTier;
  mode: DifficultyMode;
  accuracyPct: number;
  avgReactionMs: number;
  peakCombo: number;
  timestampIso: string;
}
