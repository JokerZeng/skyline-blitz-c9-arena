import './styles.css';
import { generateScoutingCardDataUrl } from './booth/cardGenerator.ts';
import { SkylineBlitzEngine, type HudSnapshot } from './engine/game.ts';
import {
  DEFAULT_BOOTH_LEADERBOARD,
  exportLeaderboardCsv,
  MAX_INTEGRITY,
  mergeLeaderboard,
  sanitizeArcadeTag,
} from './engine/rules.ts';
import type { DifficultyMode, LeaderboardEntry, MatchSummary } from './engine/types.ts';

const STORAGE_KEY = 'skyline_blitz_c9_leaderboard_v1';

function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_BOOTH_LEADERBOARD];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...DEFAULT_BOOTH_LEADERBOARD];
  } catch {
    return [...DEFAULT_BOOTH_LEADERBOARD];
  }
}

function saveLeaderboard(entries: LeaderboardEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota restrictions in kiosk private mode
  }
}

function renderLeaderboardTable(table: HTMLTableElement, entries: LeaderboardEntry[]): void {
  const rows = entries
    .slice(0, 5)
    .map(
      (e, i) => `
      <tr>
        <td>#${i + 1}</td>
        <td><strong>${e.tag}</strong></td>
        <td>${e.score.toLocaleString('en-US')}</td>
        <td>${e.rank}</td>
        <td>${e.accuracyPct}% · ${e.avgReactionMs || '-'}ms</td>
      </tr>`,
    )
    .join('');

  table.innerHTML = `
    <thead>
      <tr>
        <th>POS</th>
        <th>TAG</th>
        <th>SCORE</th>
        <th>TIER</th>
        <th>TELEMETRY</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  `;
}

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const canvas = document.getElementById('arena') as HTMLCanvasElement;
const phaseBadge = document.getElementById('phaseBadge') as HTMLElement;
const clockValue = document.getElementById('clockValue') as HTMLElement;
const scoreValue = document.getElementById('scoreValue') as HTMLElement;
const comboValue = document.getElementById('comboValue') as HTMLElement;
const integrityPips = document.getElementById('integrityPips') as HTMLElement;
const announcerStrip = document.getElementById('announcerStrip') as HTMLElement;

const startOverlay = document.getElementById('startOverlay') as HTMLElement;
const shotcallOverlay = document.getElementById('shotcallOverlay') as HTMLElement;
const endOverlay = document.getElementById('endOverlay') as HTMLElement;
const startLeaderboard = document.getElementById('startLeaderboard') as HTMLTableElement;
const endLeaderboard = document.getElementById('endLeaderboard') as HTMLTableElement;

const shotcallKicker = document.getElementById('shotcallKicker') as HTMLElement;
const shotcallTitle = document.getElementById('shotcallTitle') as HTMLElement;
const shotcallIntel = document.getElementById('shotcallIntel') as HTMLElement;
const btnShotcallA = document.getElementById('btnShotcallA') as HTMLButtonElement;
const btnShotcallB = document.getElementById('btnShotcallB') as HTMLButtonElement;

const endRankBadge = document.getElementById('endRankBadge') as HTMLElement;
const endHeadline = document.getElementById('endHeadline') as HTMLElement;
const summaryGrid = document.getElementById('summaryGrid') as HTMLElement;
const tagInput = document.getElementById('tagInput') as HTMLInputElement;
const btnSaveScore = document.getElementById('btnSaveScore') as HTMLButtonElement;

const abilityButtons = {
  pulse: {
    btn: document.getElementById('abilityPulse') as HTMLButtonElement,
    cd: document.getElementById('cdPulse') as HTMLElement,
  },
  aegis: {
    btn: document.getElementById('abilityAegis') as HTMLButtonElement,
    cd: document.getElementById('cdAegis') as HTMLElement,
  },
  stratus: {
    btn: document.getElementById('abilityStratus') as HTMLButtonElement,
    cd: document.getElementById('cdStratus') as HTMLElement,
  },
};

let leaderboard = loadLeaderboard();
let lastMode: DifficultyMode = 'booth';
let lastSummary: MatchSummary | null = null;
let scoreSavedForRun = false;

renderLeaderboardTable(startLeaderboard, leaderboard);

function updateIntegrity(current: number): void {
  integrityPips.innerHTML = Array.from({ length: MAX_INTEGRITY }, (_, i) =>
    `<span class="integrity-pip ${i < current ? 'alive' : ''}"></span>`,
  ).join('');
}

function handleHudUpdate(hud: HudSnapshot): void {
  phaseBadge.textContent = hud.attractMode
    ? 'ATTRACT MODE · LIVE BOOTH PREVIEW'
    : hud.overdriveRemainingMs > 0
      ? `2× OVERDRIVE · ${(hud.overdriveRemainingMs / 1000).toFixed(1)}s`
      : hud.phase;

  clockValue.textContent = `${(hud.remainingMs / 1000).toFixed(1)}s`;
  clockValue.classList.toggle('overdrive', hud.overdriveRemainingMs > 0);
  scoreValue.textContent = hud.score.toLocaleString('en-US');
  comboValue.textContent = `${hud.multiplier}x (${hud.combo})`;
  updateIntegrity(hud.integrity);

  announcerStrip.textContent = hud.announcerText;
  announcerStrip.classList.toggle('visible', Boolean(hud.announcerText));

  const now = performance.now();
  for (const ab of hud.abilities) {
    const ui = abilityButtons[ab.key];
    const remainSec = Math.max(0, (ab.readyAtMs - now) / 1000);
    const isReady = remainSec <= 0.05;
    ui.btn.classList.toggle('ready', isReady);
    ui.btn.classList.toggle('cooling', !isReady);
    ui.cd.textContent = isReady ? 'RDY' : `${remainSec.toFixed(1)}s`;
  }

  if (hud.activeShotcall) {
    shotcallOverlay.classList.remove('hidden');
    shotcallKicker.textContent = `PRO SHOTCALL · ${(hud.shotcallRemainingMs / 1000).toFixed(1)}s TO DECIDE`;
    shotcallTitle.textContent = hud.activeShotcall.situation;
    shotcallIntel.textContent = hud.activeShotcall.intel;
    const [optA, optB] = hud.activeShotcall.options;
    btnShotcallA.innerHTML = `<strong>[1] ${optA.label}</strong><div class="ability-sub" style="margin-top:4px">${optA.rationale.replace(/\([^)]*\)/g, '')}</div>`;
    btnShotcallB.innerHTML = `<strong>[2] ${optB.label}</strong><div class="ability-sub" style="margin-top:4px">${optB.rationale.replace(/\([^)]*\)/g, '')}</div>`;
  } else {
    shotcallOverlay.classList.add('hidden');
  }
}

function handleMatchEnd(summary: MatchSummary): void {
  lastSummary = summary;
  scoreSavedForRun = false;
  btnSaveScore.disabled = false;
  btnSaveScore.textContent = 'LOCK TO LEADERBOARD';
  endRankBadge.textContent = `TIER // ${summary.rank}`;
  endHeadline.textContent = summary.survivedFullMatch
    ? `SKYLINE HELD — ${summary.score.toLocaleString('en-US')} PTS`
    : `SECTOR BREACHED — ${summary.score.toLocaleString('en-US')} PTS`;

  const tiles: Array<[string, string]> = [
    ['SNAP ACCURACY', `${summary.accuracyPct}%`],
    ['AVG REACTION', summary.avgReactionMs > 0 ? `${summary.avgReactionMs} ms` : 'N/A'],
    ['PEAK COMBO', `${summary.peakCombo}x`],
    ['SHOTCALL IQ', `${summary.shotcallIqPct}%`],
    ['CRIT HITS', `${summary.headshots}`],
    ['TEMPO', `${summary.apm} APM`],
  ];
  summaryGrid.innerHTML = tiles
    .map(([k, v]) => `<div class="summary-tile"><div class="k">${k}</div><div class="v">${v}</div></div>`)
    .join('');

  renderLeaderboardTable(endLeaderboard, leaderboard);
  endOverlay.classList.remove('hidden');
}

const engine = new SkylineBlitzEngine(canvas, {
  onHudUpdate: handleHudUpdate,
  onMatchEnd: handleMatchEnd,
});
engine.startLoop();

function beginGame(mode: DifficultyMode): void {
  lastMode = mode;
  startOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  engine.startMatch(mode);
}

document.getElementById('btnStartBooth')?.addEventListener('click', () => beginGame('booth'));
document.getElementById('btnStartPro')?.addEventListener('click', () => beginGame('pro'));
document.getElementById('btnRematch')?.addEventListener('click', () => beginGame(lastMode));
document.getElementById('btnReturnMenu')?.addEventListener('click', () => {
  endOverlay.classList.add('hidden');
  startOverlay.classList.remove('hidden');
  renderLeaderboardTable(startLeaderboard, leaderboard);
  engine.startAttractMode();
});

btnSaveScore.addEventListener('click', () => {
  if (!lastSummary || scoreSavedForRun) return;
  const tag = sanitizeArcadeTag(tagInput.value);
  tagInput.value = tag;
  lastSummary = { ...lastSummary, tag };
  leaderboard = mergeLeaderboard(leaderboard, {
    tag,
    score: lastSummary.score,
    rank: lastSummary.rank,
    mode: lastSummary.mode,
    accuracyPct: lastSummary.accuracyPct,
    avgReactionMs: lastSummary.avgReactionMs,
    peakCombo: lastSummary.peakCombo,
    timestampIso: lastSummary.timestampIso,
  });
  saveLeaderboard(leaderboard);
  renderLeaderboardTable(endLeaderboard, leaderboard);
  renderLeaderboardTable(startLeaderboard, leaderboard);
  scoreSavedForRun = true;
  btnSaveScore.disabled = true;
  btnSaveScore.textContent = `LOCKED AS ${tag}`;
});

document.getElementById('btnDownloadCard')?.addEventListener('click', () => {
  if (!lastSummary) return;
  const tagged: MatchSummary = { ...lastSummary, tag: sanitizeArcadeTag(tagInput.value) };
  const dataUrl = generateScoutingCardDataUrl(tagged);
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `skyline-blitz-${tagged.tag}-${tagged.score}.png`;
  a.click();
});

const handleCsvExport = () => {
  downloadTextFile(
    `cloud9-booth-leaderboard-${new Date().toISOString().slice(0, 10)}.csv`,
    exportLeaderboardCsv(leaderboard),
    'text/csv;charset=utf-8',
  );
};
document.getElementById('btnExportCsvStart')?.addEventListener('click', handleCsvExport);
document.getElementById('btnExportCsvEnd')?.addEventListener('click', handleCsvExport);

btnShotcallA.addEventListener('click', () => engine.resolveShotcall('A'));
btnShotcallB.addEventListener('click', () => engine.resolveShotcall('B'));

abilityButtons.pulse.btn.addEventListener('click', () => engine.triggerAbility('pulse'));
abilityButtons.aegis.btn.addEventListener('click', () => engine.triggerAbility('aegis'));
abilityButtons.stratus.btn.addEventListener('click', () => engine.triggerAbility('stratus'));

const btnMute = document.getElementById('btnMute') as HTMLButtonElement;
btnMute.addEventListener('click', () => {
  engine.audio.muted = !engine.audio.muted;
  btnMute.textContent = engine.audio.muted ? 'SFX OFF' : 'SFX ON';
});

document.getElementById('btnKiosk')?.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    void document.documentElement.requestFullscreen().catch(() => undefined);
  } else {
    void document.exitFullscreen().catch(() => undefined);
  }
});

canvas.addEventListener('pointermove', (e) => engine.setPointer(e.clientX, e.clientY));
canvas.addEventListener('pointerdown', (e) => {
  engine.handleFire(e.clientX, e.clientY, e.pointerType === 'touch');
});

window.addEventListener('keydown', (e) => {
  if (document.activeElement === tagInput) return;
  const k = e.key.toLowerCase();
  if (k === 'q') engine.triggerAbility('pulse');
  else if (k === 'w') engine.triggerAbility('aegis');
  else if (k === 'e') engine.triggerAbility('stratus');
  else if (k === '1') engine.resolveShotcall('A');
  else if (k === '2') engine.resolveShotcall('B');
});

window.addEventListener('resize', () => engine.resize());
