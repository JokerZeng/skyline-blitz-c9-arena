import { ArcadeAudio } from '../audio/sfx.ts';
import {
  buildMatchSummary,
  COMBO_TIMEOUT_MS,
  computeComboMultiplier,
  computeHitScore,
  DIFFICULTY_CONFIGS,
  evaluateShotHit,
  getMatchPhase,
  getSpawnIntervalMs,
  MATCH_DURATION_MS,
  MAX_INTEGRITY,
  OVERDRIVE_DURATION_MS,
  SHOTCALL_SCENARIOS,
  SHOTCALL_TRIGGER_SECONDS,
} from './rules.ts';
import type {
  AbilityKey,
  AbilityState,
  BeamEffect,
  DifficultyMode,
  FloatingCallout,
  MatchPhase,
  MatchSummary,
  Particle,
  ShotcallOption,
  ShotcallScenario,
  SmokeCloud,
  Threat,
  ThreatKind,
} from './types.ts';

export interface HudSnapshot {
  nowMs: number;
  running: boolean;
  attractMode: boolean;
  elapsedMs: number;
  remainingMs: number;
  phase: MatchPhase;
  score: number;
  combo: number;
  multiplier: number;
  integrity: number;
  overdriveRemainingMs: number;
  aegisActiveMs: number;
  abilities: AbilityState[];
  activeShotcall: ShotcallScenario | null;
  shotcallRemainingMs: number;
  announcerText: string;
}

export interface GameCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onMatchEnd: (summary: MatchSummary) => void;
}

const LANE_LABELS = ['SECTOR ALPHA', 'MID CONDUIT', 'SECTOR BETA'] as const;

export class SkylineBlitzEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly callbacks: GameCallbacks;
  public readonly audio: ArcadeAudio;

  private width = 1040;
  private height = 580;
  private rafId = 0;
  private lastFrameMs = 0;
  private nowMs = 0;

  // Match state
  private running = false;
  private attractMode = true;
  private mode: DifficultyMode = 'booth';
  private elapsedMs = 0;
  private score = 0;
  private combo = 0;
  private peakCombo = 0;
  private comboExpiresAtMs = 0;
  private integrity = MAX_INTEGRITY;
  private overdriveUntilMs = 0;
  private aegisUntilMs = 0;
  private pulseSlowUntilMs = 0;
  private hitstopUntilMs = 0;
  private shakeIntensity = 0;
  private announcerText = 'HOLD THE SKYLINE · PROTECT ALL 3 SECTORS';
  private announcerUntilMs = 0;

  // Telemetry
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private threatsCleared = 0;
  private abilitiesUsed = 0;
  private reactionTimesMs: number[] = [];
  private shotcallsAttempted = 0;
  private shotcallsCorrect = 0;
  private triggeredShotcalls = new Set<number>();
  private activeShotcall: ShotcallScenario | null = null;
  private shotcallDeadlineMs = 0;

  // Entities
  private nextEntityId = 1;
  private nextSpawnAtMs = 0;
  private nextAttractShotAtMs = 0;
  private threats: Threat[] = [];
  private smokes: SmokeCloud[] = [];
  private particles: Particle[] = [];
  private beams: BeamEffect[] = [];
  private callouts: FloatingCallout[] = [];
  private abilities: AbilityState[] = [];

  // Pointer & reticle
  private pointerX = 520;
  private pointerY = 290;
  private pointerRecoil = 0;
  private gridOffset = 0;
  private lastHudPushMs = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.audio = new ArcadeAudio();
    this.resetAbilities(0);
    this.resize();
    this.startAttractMode();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(640, Math.round(rect.width || 1040));
    this.height = Math.max(380, Math.round(rect.height || 580));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private resetAbilities(now: number): void {
    this.abilities = [
      { key: 'pulse', hotkey: 'Q', label: 'PULSE SCAN', cooldownMs: 8_000, readyAtMs: now },
      { key: 'aegis', hotkey: 'W', label: 'AEGIS DOME', cooldownMs: 12_000, readyAtMs: now },
      { key: 'stratus', hotkey: 'E', label: 'STRATUS STRIKE', cooldownMs: 14_000, readyAtMs: now },
    ];
  }

  public startLoop(): void {
    if (this.rafId) return;
    this.lastFrameMs = performance.now();
    const tick = (ts: number) => {
      const rawDt = Math.min(50, Math.max(0, ts - this.lastFrameMs));
      this.lastFrameMs = ts;
      this.update(rawDt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  public startAttractMode(): void {
    this.running = false;
    this.attractMode = true;
    this.elapsedMs = 0;
    this.score = 0;
    this.combo = 0;
    this.integrity = MAX_INTEGRITY;
    this.threats = [];
    this.smokes = [];
    this.particles = [];
    this.beams = [];
    this.callouts = [];
    this.activeShotcall = null;
    this.nextSpawnAtMs = this.nowMs + 300;
    this.nextAttractShotAtMs = this.nowMs + 600;
    this.pushHud(true);
  }

  public startMatch(mode: DifficultyMode): void {
    this.mode = mode;
    this.running = true;
    this.attractMode = false;
    this.elapsedMs = 0;
    this.score = 0;
    this.combo = 0;
    this.peakCombo = 0;
    this.comboExpiresAtMs = 0;
    this.integrity = MAX_INTEGRITY;
    this.overdriveUntilMs = 0;
    this.aegisUntilMs = 0;
    this.pulseSlowUntilMs = 0;
    this.hitstopUntilMs = 0;
    this.shakeIntensity = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.threatsCleared = 0;
    this.abilitiesUsed = 0;
    this.reactionTimesMs = [];
    this.shotcallsAttempted = 0;
    this.shotcallsCorrect = 0;
    this.triggeredShotcalls.clear();
    this.activeShotcall = null;
    this.threats = [];
    this.smokes = [];
    this.particles = [];
    this.beams = [];
    this.callouts = [];
    this.resetAbilities(this.nowMs);
    this.nextSpawnAtMs = this.nowMs + 450;
    this.announce('PISTOL ROUND · LOCK IN!', 2_200);
    this.pushHud(true);
  }

  public setPointer(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerX = ((clientX - rect.left) / rect.width) * this.width;
    this.pointerY = ((clientY - rect.top) / rect.height) * this.height;
  }

  public handleFire(clientX: number, clientY: number, isTouch: boolean): void {
    if (!this.running || this.activeShotcall) return;
    this.setPointer(clientX, clientY);
    this.fireAt(this.pointerX, this.pointerY, isTouch);
  }

  private fireAt(x: number, y: number, isTouch: boolean): void {
    const overdrive = this.nowMs < this.overdriveUntilMs;
    this.pointerRecoil = overdrive ? 14 : 10;
    if (!this.attractMode) {
      this.shotsFired += 1;
      this.audio.playShot(overdrive);
    }

    // Visual laser bolt from bottom striker turret to cursor
    const originX = this.width / 2;
    const originY = this.height - 26;
    this.beams.push({
      x1: originX,
      y1: originY,
      x2: x,
      y2: y,
      color: overdrive ? '#FFB800' : '#00AEEF',
      width: overdrive ? 4 : 2.5,
      lifeMs: 110,
      maxLifeMs: 110,
    });

    const cfg = DIFFICULTY_CONFIGS[this.mode];
    const magnet = isTouch ? cfg.touchMagnetPx + 10 : cfg.touchMagnetPx;

    // Pick closest hit target (prioritizing front-most threats)
    let bestThreat: Threat | null = null;
    let bestEval = { hit: false, headshot: false, distance: Number.POSITIVE_INFINITY };

    for (const threat of this.threats) {
      const ev = evaluateShotHit(x, y, threat, magnet);
      if (ev.hit && ev.distance < bestEval.distance) {
        bestThreat = threat;
        bestEval = ev;
      }
    }

    if (!bestThreat) {
      if (!this.attractMode && this.combo > 0) {
        this.combo = Math.max(0, this.combo - 1);
      }
      this.spawnBurst(x, y, '#64748B', 5, 100);
      return;
    }

    if (!this.attractMode) {
      this.shotsHit += 1;
      const reaction = Math.min(2800, Math.max(110, this.nowMs - bestThreat.spawnedAtMs));
      if (bestThreat.hp === bestThreat.maxHp) {
        this.reactionTimesMs.push(reaction);
      }
    }

    // Juggernaut frontal shield mechanic (shattered by overdrive, headshot core, or Stratus/Pulse)
    if (bestThreat.shielded && !overdrive && !bestEval.headshot && this.nowMs > bestThreat.stunnedUntilMs) {
      bestThreat.shielded = false;
      bestThreat.hitFlashMs = 140;
      if (!this.attractMode) this.audio.playShieldBlock();
      this.spawnBurst(bestThreat.x, bestThreat.y, '#38BDF8', 12, 160);
      this.addCallout(bestThreat.x, bestThreat.y - 26, 'SHIELD CRACKED!', '#38BDF8', 1.0);
      return;
    }

    const damage = overdrive ? 2 : bestEval.headshot ? 2 : 1;
    bestThreat.hp -= damage;
    bestThreat.hitFlashMs = 130;

    if (bestEval.headshot && !this.attractMode) {
      this.headshots += 1;
    }

    if (bestThreat.hp <= 0) {
      this.eliminateThreat(bestThreat, bestEval.headshot);
    } else {
      if (!this.attractMode) this.audio.playHit(this.combo, false);
      this.spawnBurst(bestThreat.x, bestThreat.y, '#38BDF8', 8, 130);
      this.addCallout(bestThreat.x, bestThreat.y - 20, 'HIT', '#E2E8F0', 0.9);
    }
  }

  private eliminateThreat(threat: Threat, headshot: boolean): void {
    this.threats = this.threats.filter((t) => t.id !== threat.id);
    const overdrive = this.nowMs < this.overdriveUntilMs;

    if (!this.attractMode) {
      this.combo += 1;
      this.peakCombo = Math.max(this.peakCombo, this.combo);
      this.comboExpiresAtMs = this.nowMs + COMBO_TIMEOUT_MS;
      this.threatsCleared += 1;

      const pts = computeHitScore(threat.value, this.combo, headshot, overdrive, this.mode);
      this.score += pts;
      this.audio.playHit(this.combo, headshot || threat.kind === 'bounty');

      if (threat.kind === 'bounty') {
        // Bounty orb resets 3s off all ability cooldowns
        this.abilities.forEach((a) => {
          a.readyAtMs = Math.max(this.nowMs, a.readyAtMs - 3_500);
        });
        this.addCallout(threat.x, threat.y - 22, `+${pts} BOUNTY! -3.5s CD`, '#FFB800', 1.25);
        this.shakeIntensity = Math.max(this.shakeIntensity, 6);
      } else if (threat.kind === 'juggernaut') {
        this.hitstopUntilMs = this.nowMs + 28;
        this.shakeIntensity = Math.max(this.shakeIntensity, 10);
        this.addCallout(threat.x, threat.y - 26, `+${pts} BOSS SHATTER!`, '#FFB800', 1.3);
      } else if (headshot) {
        this.addCallout(threat.x, threat.y - 22, `+${pts} CRIT!`, '#38BDF8', 1.15);
      } else {
        this.addCallout(threat.x, threat.y - 18, `+${pts}`, '#F8FAFC', 0.95);
      }

      if (this.combo === 8 || this.combo === 16 || this.combo === 24) {
        this.announce(`ACE STREAK ×${this.combo}!`, 1_600);
      }
    }

    const burstColor =
      threat.kind === 'bounty'
        ? '#FFB800'
        : threat.kind === 'juggernaut'
          ? '#F97316'
          : headshot
            ? '#00AEEF'
            : '#FF3B5C';
    this.spawnBurst(threat.x, threat.y, burstColor, threat.kind === 'juggernaut' ? 28 : 16, 230);
  }

  public triggerAbility(key: AbilityKey): void {
    if (!this.running || this.activeShotcall) return;
    const ability = this.abilities.find((a) => a.key === key);
    if (!ability || this.nowMs < ability.readyAtMs) return;

    ability.readyAtMs = this.nowMs + ability.cooldownMs;
    this.abilitiesUsed += 1;
    this.audio.playAbility(key);

    if (key === 'pulse') {
      // Clears all smoke clouds, reveals & stuns threats + slows wave
      this.smokes = [];
      this.pulseSlowUntilMs = this.nowMs + 3_200;
      for (const t of this.threats) {
        t.stunnedUntilMs = this.nowMs + 2_200;
        t.revealedUntilMs = this.nowMs + 4_000;
        if (t.kind === 'jammer') {
          t.hp -= 1;
        }
      }
      this.threats = this.threats.filter((t) => {
        if (t.hp <= 0) {
          this.score += computeHitScore(t.value, this.combo + 1, false, this.nowMs < this.overdriveUntilMs, this.mode);
          this.threatsCleared += 1;
          this.spawnBurst(t.x, t.y, '#00AEEF', 14, 180);
          return false;
        }
        return true;
      });
      this.announce('PULSE SCAN · SMOKES CLEARED & THREATS STUNNED!', 1_800);
      this.shakeIntensity = Math.max(this.shakeIntensity, 5);
    } else if (key === 'aegis') {
      this.aegisUntilMs = this.nowMs + 4_500;
      if (this.integrity < MAX_INTEGRITY) {
        this.integrity += 1;
      }
      this.announce('AEGIS DOME ONLINE · +1 INTEGRITY SHIELD!', 1_800);
    } else if (key === 'stratus') {
      // Orbital beam sweeps the lane currently under the pointer (or most crowded lane)
      const targetLane = this.getLaneAtX(this.pointerX);
      const laneCenterX = this.getLaneCenterX(targetLane);
      this.beams.push({
        x1: laneCenterX,
        y1: 0,
        x2: laneCenterX,
        y2: this.height,
        color: '#00AEEF',
        width: this.width / 3.4,
        lifeMs: 360,
        maxLifeMs: 360,
      });
      this.hitstopUntilMs = this.nowMs + 32;
      this.shakeIntensity = Math.max(this.shakeIntensity, 13);

      const targets = this.threats.filter((t) => t.lane === targetLane);
      for (const t of targets) {
        t.shielded = false;
        t.hp -= 4;
        if (t.hp <= 0) {
          this.eliminateThreat(t, true);
        }
      }
      this.announce(`STRATUS STRIKE · ${LANE_LABELS[targetLane]} VAPORIZED!`, 1_800);
    }
    this.pushHud(true);
  }

  public resolveShotcall(optionId: 'A' | 'B'): void {
    if (!this.activeShotcall) return;
    const chosen: ShotcallOption | undefined = this.activeShotcall.options.find(
      (o) => o.id === optionId,
    );
    const correct = Boolean(chosen?.isOptimal);
    this.shotcallsAttempted += 1;
    if (correct) {
      this.shotcallsCorrect += 1;
      this.overdriveUntilMs = this.nowMs + OVERDRIVE_DURATION_MS;
      this.score += 1_200;
      this.announce('PRO SHOTCALL NAILED · 2× OVERDRIVE ACTIVATED!', 2_400);
      this.shakeIntensity = Math.max(this.shakeIntensity, 7);
    } else {
      this.announce('SUBOPTIMAL CALL · HOLD POSITION!', 1_800);
    }
    this.audio.playShotcallResult(correct);
    this.activeShotcall = null;
    this.pushHud(true);
  }

  private announce(text: string, durationMs: number): void {
    this.announcerText = text;
    this.announcerUntilMs = this.nowMs + durationMs;
  }

  private getLaneAtX(x: number): 0 | 1 | 2 {
    const third = this.width / 3;
    if (x < third) return 0;
    if (x < third * 2) return 1;
    return 2;
  }

  private getLaneCenterX(lane: 0 | 1 | 2): number {
    return (this.width / 3) * lane + this.width / 6;
  }

  private spawnThreat(): void {
    const phase = getMatchPhase(this.elapsedMs);
    const roll = Math.random();
    let kind: ThreatKind = 'breacher';
    if (this.attractMode) {
      kind = roll < 0.7 ? 'breacher' : roll < 0.88 ? 'jammer' : 'bounty';
    } else if (phase === 'PISTOL ROUND') {
      kind = roll < 0.84 ? 'breacher' : 'bounty';
    } else if (phase === 'ECO RUSH') {
      kind = roll < 0.56 ? 'breacher' : roll < 0.82 ? 'jammer' : roll < 0.92 ? 'hacker' : 'bounty';
    } else if (phase === 'BUY ROUND') {
      kind =
        roll < 0.42
          ? 'breacher'
          : roll < 0.62
            ? 'jammer'
            : roll < 0.8
              ? 'hacker'
              : roll < 0.92
                ? 'juggernaut'
                : 'bounty';
    } else {
      kind =
        roll < 0.34
          ? 'breacher'
          : roll < 0.54
            ? 'jammer'
            : roll < 0.74
              ? 'hacker'
              : roll < 0.9
                ? 'juggernaut'
                : 'bounty';
    }

    const lane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
    const cfg = DIFFICULTY_CONFIGS[this.mode];
    const speedScale = cfg.speedMultiplier * (1 + (this.elapsedMs / MATCH_DURATION_MS) * 0.45);

    if (kind === 'bounty') {
      const fromLeft = Math.random() < 0.5;
      this.threats.push({
        id: this.nextEntityId++,
        kind,
        lane: 1,
        x: fromLeft ? 20 : this.width - 20,
        y: 120 + Math.random() * (this.height * 0.42),
        vx: (fromLeft ? 1 : -1) * (175 * speedScale),
        vy: Math.sin(this.nowMs) * 20,
        radius: 20,
        hp: 1,
        maxHp: 1,
        shielded: false,
        spawnedAtMs: this.nowMs,
        plantProgress: 0,
        stunnedUntilMs: 0,
        revealedUntilMs: 0,
        hitFlashMs: 0,
        value: 450,
      });
      return;
    }

    const laneWidth = this.width / 3;
    const x = lane * laneWidth + 46 + Math.random() * Math.max(20, laneWidth - 92);
    const stats: Record<
      Exclude<ThreatKind, 'bounty'>,
      { radius: number; hp: number; speed: number; value: number; shielded: boolean }
    > = {
      breacher: { radius: 22, hp: 1, speed: 92, value: 120, shielded: false },
      jammer: { radius: 25, hp: 2, speed: 74, value: 190, shielded: false },
      hacker: { radius: 24, hp: 2, speed: 84, value: 240, shielded: false },
      juggernaut: { radius: 33, hp: 4, speed: 54, value: 420, shielded: true },
    };

    const st = stats[kind];
    this.threats.push({
      id: this.nextEntityId++,
      kind,
      lane,
      x,
      y: -30,
      vx: (Math.random() - 0.5) * 34,
      vy: st.speed * speedScale,
      radius: st.radius,
      hp: st.hp,
      maxHp: st.hp,
      shielded: st.shielded,
      spawnedAtMs: this.nowMs,
      plantProgress: 0,
      stunnedUntilMs: 0,
      revealedUntilMs: 0,
      hitFlashMs: 0,
      value: st.value,
    });
  }

  private update(dtMs: number): void {
    this.nowMs += dtMs;
    this.gridOffset = (this.gridOffset + dtMs * 0.04) % 44;
    this.pointerRecoil = Math.max(0, this.pointerRecoil - dtMs * 0.05);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dtMs * 0.025);

    if (this.nowMs < this.hitstopUntilMs) {
      return;
    }

    // Slow down world to 25% while Pro Shotcall decision modal is open
    const timeScale = this.activeShotcall ? 0.22 : this.nowMs < this.pulseSlowUntilMs ? 0.45 : 1.0;
    const simDt = dtMs * timeScale;

    if (this.running) {
      const prevPhase = getMatchPhase(this.elapsedMs);
      if (!this.activeShotcall) {
        this.elapsedMs += dtMs;
      }
      const nextPhase = getMatchPhase(this.elapsedMs);
      if (nextPhase !== prevPhase) {
        this.announce(`${nextPhase} · INTENSITY UP!`, 2_000);
      }

      // Trigger Pro Shotcall moments cleanly at 18s and 40s
      const elapsedSec = Math.floor(this.elapsedMs / 1000);
      for (let i = 0; i < SHOTCALL_TRIGGER_SECONDS.length; i++) {
        const triggerSec = SHOTCALL_TRIGGER_SECONDS[i];
        if (elapsedSec >= triggerSec && !this.triggeredShotcalls.has(triggerSec) && !this.activeShotcall) {
          this.triggeredShotcalls.add(triggerSec);
          const scenario =
            SHOTCALL_SCENARIOS[(i + Math.floor(Math.random() * 2) * 2) % SHOTCALL_SCENARIOS.length];
          this.activeShotcall = scenario;
          this.shotcallDeadlineMs = this.nowMs + 4_500;
          this.audio.playShotcallPrompt();
          this.pushHud(true);
        }
      }

      if (this.activeShotcall && this.nowMs >= this.shotcallDeadlineMs) {
        // Timed out -> counts as missed call
        this.shotcallsAttempted += 1;
        this.activeShotcall = null;
        this.announce('SHOTCALL TIMED OUT · STAY SHARP!', 1_600);
        this.pushHud(true);
      }

      if (this.combo > 0 && this.nowMs >= this.comboExpiresAtMs) {
        this.combo = 0;
      }

      if (this.elapsedMs >= MATCH_DURATION_MS || this.integrity <= 0) {
        this.finishMatch();
        return;
      }
    }

    // Spawn threats
    if ((this.running || this.attractMode) && this.nowMs >= this.nextSpawnAtMs) {
      this.spawnThreat();
      const interval = this.attractMode ? 780 : getSpawnIntervalMs(this.elapsedMs, this.mode);
      this.nextSpawnAtMs = this.nowMs + interval;
    }

    // Attract Mode AI showcases precision flick shots automatically
    if (this.attractMode && this.nowMs >= this.nextAttractShotAtMs && this.threats.length > 0) {
      const target = this.threats[0];
      this.pointerX = target.x;
      this.pointerY = target.y;
      this.fireAt(target.x, target.y, false);
      this.nextAttractShotAtMs = this.nowMs + 520;
    }

    // Update threats
    const defenseLineY = this.height - 62;
    const remainingThreats: Threat[] = [];

    for (const t of this.threats) {
      t.hitFlashMs = Math.max(0, t.hitFlashMs - dtMs);
      const stunned = this.nowMs < t.stunnedUntilMs;
      const moveFactor = stunned ? 0.1 : 1.0;

      if (t.kind === 'hacker' && t.y >= this.height * 0.62) {
        // Stops and attempts spike breach plant
        t.plantProgress += (simDt * moveFactor) / 4_400;
        if (t.plantProgress >= 1) {
          this.handleSectorBreach(t);
          continue;
        }
      } else {
        t.x += (t.vx * simDt * moveFactor) / 1000;
        t.y += (t.vy * simDt * moveFactor) / 1000;
      }

      // Keep lane units inside lane bounds
      if (t.kind !== 'bounty') {
        const laneLeft = (this.width / 3) * t.lane + t.radius + 10;
        const laneRight = (this.width / 3) * (t.lane + 1) - t.radius - 10;
        if (t.x < laneLeft) {
          t.x = laneLeft;
          t.vx = Math.abs(t.vx);
        } else if (t.x > laneRight) {
          t.x = laneRight;
          t.vx = -Math.abs(t.vx);
        }
      } else if (t.x < -50 || t.x > this.width + 50) {
        continue;
      }

      // Jammer deploys smoke mid-lane once
      if (
        t.kind === 'jammer' &&
        t.y > this.height * 0.36 &&
        !this.smokes.some((s) => s.id === t.id) &&
        !stunned
      ) {
        this.smokes.push({
          id: t.id,
          x: t.x,
          y: t.y,
          radius: 78,
          expiresAtMs: this.nowMs + 4_800,
        });
      }

      if (t.y >= defenseLineY) {
        this.handleSectorBreach(t);
        continue;
      }

      remainingThreats.push(t);
    }
    this.threats = remainingThreats;

    // Expire smokes, particles, beams, callouts
    this.smokes = this.smokes.filter((s) => s.expiresAtMs > this.nowMs);
    this.particles = this.particles.filter((p) => {
      p.lifeMs -= dtMs;
      p.x += (p.vx * dtMs) / 1000;
      p.y += (p.vy * dtMs) / 1000;
      p.alpha = Math.max(0, p.lifeMs / p.maxLifeMs);
      return p.lifeMs > 0;
    });
    this.beams = this.beams.filter((b) => {
      b.lifeMs -= dtMs;
      return b.lifeMs > 0;
    });
    this.callouts = this.callouts.filter((c) => {
      c.lifeMs -= dtMs;
      c.y -= (34 * dtMs) / 1000;
      return c.lifeMs > 0;
    });

    if (this.nowMs - this.lastHudPushMs >= 75) {
      this.pushHud(false);
    }
  }

  private handleSectorBreach(threat: Threat): void {
    if (this.attractMode) return;
    if (this.nowMs < this.aegisUntilMs) {
      this.spawnBurst(threat.x, this.height - 68, '#00AEEF', 18, 200);
      this.addCallout(threat.x, this.height - 92, 'BLOCKED BY AEGIS!', '#00AEEF', 1.1);
      return;
    }
    this.integrity = Math.max(0, this.integrity - 1);
    this.combo = 0;
    this.shakeIntensity = Math.max(this.shakeIntensity, 14);
    this.audio.playBreach();
    this.spawnBurst(threat.x, threat.y, '#FF3B5C', 22, 220);
    this.addCallout(threat.x, Math.min(this.height - 86, threat.y), 'SITE BREACH -1', '#FF3B5C', 1.2);
  }

  private finishMatch(): void {
    this.running = false;
    this.activeShotcall = null;
    const survived = this.integrity > 0;
    this.audio.playFinish(survived);
    const summary = buildMatchSummary({
      tag: 'C9F',
      mode: this.mode,
      score: this.score,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      reactionTimesMs: this.reactionTimesMs,
      peakCombo: this.peakCombo,
      threatsCleared: this.threatsCleared,
      shotcallsAttempted: this.shotcallsAttempted,
      shotcallsCorrect: this.shotcallsCorrect,
      abilitiesUsed: this.abilitiesUsed,
      elapsedMs: Math.min(MATCH_DURATION_MS, this.elapsedMs),
      integrityRemaining: this.integrity,
    });
    this.pushHud(true);
    this.callbacks.onMatchEnd(summary);
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.35 + Math.random() * 0.75);
      const life = 260 + Math.random() * 260;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.2 + Math.random() * 3.5,
        color,
        alpha: 1,
        lifeMs: life,
        maxLifeMs: life,
      });
    }
  }

  private addCallout(x: number, y: number, text: string, color: string, scale: number): void {
    this.callouts.push({
      x: Math.max(70, Math.min(this.width - 70, x)),
      y: Math.max(46, y),
      text,
      color,
      scale,
      lifeMs: 820,
      maxLifeMs: 820,
    });
  }

  private pushHud(force: boolean): void {
    if (!force && this.nowMs - this.lastHudPushMs < 75) return;
    this.lastHudPushMs = this.nowMs;
    const overdriveRemainingMs = Math.max(0, this.overdriveUntilMs - this.nowMs);
    this.callbacks.onHudUpdate({
      nowMs: this.nowMs,
      running: this.running,
      attractMode: this.attractMode,
      elapsedMs: this.elapsedMs,
      remainingMs: Math.max(0, MATCH_DURATION_MS - this.elapsedMs),
      phase: getMatchPhase(this.elapsedMs),
      score: this.score,
      combo: this.combo,
      multiplier: computeComboMultiplier(this.combo, overdriveRemainingMs > 0),
      integrity: this.integrity,
      overdriveRemainingMs,
      aegisActiveMs: Math.max(0, this.aegisUntilMs - this.nowMs),
      abilities: this.abilities.map((a) => ({ ...a })),
      activeShotcall: this.activeShotcall,
      shotcallRemainingMs: this.activeShotcall
        ? Math.max(0, this.shotcallDeadlineMs - this.nowMs)
        : 0,
      announcerText: this.nowMs < this.announcerUntilMs ? this.announcerText : '',
    });
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeIntensity > 0.3) {
      const sx = (Math.random() - 0.5) * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * this.shakeIntensity;
      ctx.translate(sx, sy);
    }

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, this.height);
    bg.addColorStop(0, '#040914');
    bg.addColorStop(0.65, '#08152A');
    bg.addColorStop(1, '#040B18');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Animated tactical arena grid
    ctx.strokeStyle = 'rgba(0, 174, 239, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= this.width; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = this.gridOffset; y <= this.height; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }

    // 3 Sector dividers & labels
    const laneW = this.width / 3;
    for (let i = 1; i < 3; i++) {
      ctx.strokeStyle = 'rgba(0, 174, 239, 0.24)';
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(laneW * i, 0);
      ctx.lineTo(laneW * i, this.height - 62);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let lane = 0; lane < 3; lane++) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.fillText(LANE_LABELS[lane], lane * laneW + laneW / 2, 26);
    }

    // Defense barrier line (glows bright cyan when Aegis Dome is active)
    const defenseY = this.height - 62;
    const aegisOn = this.nowMs < this.aegisUntilMs;
    ctx.strokeStyle = aegisOn ? '#38BDF8' : 'rgba(0, 174, 239, 0.55)';
    ctx.lineWidth = aegisOn ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(0, defenseY);
    ctx.lineTo(this.width, defenseY);
    ctx.stroke();

    if (aegisOn) {
      const grad = ctx.createLinearGradient(0, defenseY - 34, 0, defenseY);
      grad.addColorStop(0, 'rgba(0, 174, 239, 0)');
      grad.addColorStop(1, 'rgba(0, 174, 239, 0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, defenseY - 34, this.width, 34);
    }

    // Turret base at bottom center
    ctx.fillStyle = '#00AEEF';
    ctx.beginPath();
    ctx.arc(this.width / 2, this.height - 24, 14, Math.PI, 0);
    ctx.fill();

    // Beams
    for (const b of this.beams) {
      const alpha = b.lifeMs / b.maxLifeMs;
      ctx.save();
      ctx.globalAlpha = alpha * 0.88;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Threats
    for (const t of this.threats) {
      this.drawThreat(ctx, t);
    }

    // Smoke clouds (drawn above threats unless Pulse Scan cleared them)
    for (const s of this.smokes) {
      const remain = Math.min(1, (s.expiresAtMs - this.nowMs) / 900);
      const rad = ctx.createRadialGradient(s.x, s.y, 12, s.x, s.y, s.radius);
      rad.addColorStop(0, `rgba(15, 23, 42, ${0.9 * remain})`);
      rad.addColorStop(0.7, `rgba(30, 41, 59, ${0.72 * remain})`);
      rad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating combat callouts
    for (const c of this.callouts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (c.lifeMs / c.maxLifeMs) * 1.4);
      ctx.fillStyle = c.color;
      ctx.font = `800 ${Math.round(14 * c.scale)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }

    // Overdrive golden screen vignette
    if (this.nowMs < this.overdriveUntilMs) {
      ctx.strokeStyle = 'rgba(255, 184, 0, 0.72)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, this.width - 8, this.height - 8);
    }

    // Precision crosshair
    if (this.running && !this.activeShotcall) {
      this.drawCrosshair(ctx);
    }

    ctx.restore();
  }

  private drawThreat(ctx: CanvasRenderingContext2D, t: Threat): void {
    const stunned = this.nowMs < t.stunnedUntilMs;
    const flash = t.hitFlashMs > 0;
    const baseColors: Record<ThreatKind, string> = {
      breacher: '#FF3B5C',
      jammer: '#A855F7',
      hacker: '#F59E0B',
      juggernaut: '#F97316',
      bounty: '#FFB800',
    };
    const fill = flash ? '#FFFFFF' : stunned ? '#38BDF8' : baseColors[t.kind];

    ctx.save();
    ctx.translate(t.x, t.y);

    // Outer glow ring
    ctx.shadowBlur = t.kind === 'bounty' ? 18 : 12;
    ctx.shadowColor = fill;

    // Distinct silhouette per threat archetype
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (t.kind === 'breacher') {
      // Sharp chevron drone
      ctx.moveTo(0, t.radius);
      ctx.lineTo(t.radius * 0.92, -t.radius * 0.75);
      ctx.lineTo(0, -t.radius * 0.35);
      ctx.lineTo(-t.radius * 0.92, -t.radius * 0.75);
      ctx.closePath();
    } else if (t.kind === 'juggernaut') {
      // Heavy armored hexagon
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = Math.cos(a) * t.radius;
        const py = Math.sin(a) * t.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (t.kind === 'bounty') {
      // Golden diamond core
      ctx.moveTo(0, -t.radius);
      ctx.lineTo(t.radius, 0);
      ctx.lineTo(0, t.radius);
      ctx.lineTo(-t.radius, 0);
      ctx.closePath();
    } else {
      ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    // Precision headshot core bullseye
    ctx.fillStyle = '#040914';
    ctx.beginPath();
    ctx.arc(0, 0, t.radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.arc(0, 0, t.radius * 0.18, 0, Math.PI * 2);
    ctx.fill();

    // Frontal energy shield arc for juggernaut
    if (t.shielded) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius + 7, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    // Hacker breach countdown progress ring
    if (t.kind === 'hacker' && t.plantProgress > 0) {
      ctx.strokeStyle = '#FF3B5C';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, t.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t.plantProgress);
      ctx.stroke();
    }

    // HP bar for multi-HP threats
    if (t.maxHp > 1) {
      const barW = t.radius * 1.7;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(-barW / 2, -t.radius - 12, barW, 5);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-barW / 2, -t.radius - 12, barW * (t.hp / t.maxHp), 5);
    }

    ctx.restore();
  }

  private drawCrosshair(ctx: CanvasRenderingContext2D): void {
    const x = this.pointerX;
    const y = this.pointerY;
    const gap = 7 + this.pointerRecoil;
    const overdrive = this.nowMs < this.overdriveUntilMs;
    const color = overdrive ? '#FFB800' : '#00AEEF';

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - gap - 9, y);
    ctx.lineTo(x - gap, y);
    ctx.moveTo(x + gap, y);
    ctx.lineTo(x + gap + 9, y);
    ctx.moveTo(x, y - gap - 9);
    ctx.lineTo(x, y - gap);
    ctx.moveTo(x, y + gap);
    ctx.lineTo(x, y + gap + 9);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
