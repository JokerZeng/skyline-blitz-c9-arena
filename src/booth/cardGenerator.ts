import type { MatchSummary } from '../engine/types.ts';

/**
 * Renders a 1200x630 broadcast-ready Cloud9 Booth Scouting Card PNG
 * so event visitors can snap/download their 60-second performance card.
 */
export function generateScoutingCardDataUrl(summary: MatchSummary): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Deep obsidian arena background
  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, '#040812');
  bg.addColorStop(0.55, '#081529');
  bg.addColorStop(1, '#050C1A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle tactical grid
  ctx.strokeStyle = 'rgba(0, 174, 239, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1200; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 630);
    ctx.stroke();
  }
  for (let y = 0; y <= 630; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1200, y);
    ctx.stroke();
  }

  // Cyan top accent stripe
  const stripe = ctx.createLinearGradient(0, 0, 1200, 0);
  stripe.addColorStop(0, '#00AEEF');
  stripe.addColorStop(0.5, '#38BDF8');
  stripe.addColorStop(1, '#FFB800');
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, 1200, 10);

  // Header badge
  ctx.fillStyle = 'rgba(0, 174, 239, 0.14)';
  ctx.fillRect(56, 48, 390, 42);
  ctx.strokeStyle = '#00AEEF';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(56, 48, 390, 42);
  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('SKYLINE BLITZ · BOOTH SCOUTING CARD', 72, 75);

  // Mode badge
  ctx.fillStyle = summary.mode === 'pro' ? 'rgba(255, 184, 0, 0.16)' : 'rgba(56, 189, 248, 0.14)';
  ctx.fillRect(920, 48, 224, 42);
  ctx.fillStyle = summary.mode === 'pro' ? '#FFB800' : '#E2E8F0';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillText(summary.mode === 'pro' ? 'MODE: PRO SCRIM' : 'MODE: FAN BOOTH', 944, 75);

  // Player tag & Rank
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 112px "Inter", system-ui, sans-serif';
  ctx.fillText(summary.tag, 56, 224);

  ctx.fillStyle = '#00AEEF';
  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.fillText(`TIER // ${summary.rank}`, 58, 276);

  // Score hero panel
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(540, 120, 604, 174);
  ctx.strokeStyle = 'rgba(0, 174, 239, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(540, 120, 604, 174);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('FINAL MATCH SCORE', 576, 160);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 84px "JetBrains Mono", monospace';
  ctx.fillText(summary.score.toLocaleString('en-US'), 576, 255);

  // 6 Telemetry cards
  const metrics: Array<[string, string, string]> = [
    ['SNAP ACCURACY', `${summary.accuracyPct}%`, `${summary.headshots} CRIT HITS`],
    ['AVG REACTION', summary.avgReactionMs > 0 ? `${summary.avgReactionMs} ms` : 'N/A', 'FIRST-HIT SPEED'],
    ['PEAK COMBO', `${summary.peakCombo}x`, `${summary.threatsCleared} CLEARED`],
    ['SHOTCALL IQ', `${summary.shotcallIqPct}%`, `${summary.shotcallsCorrect}/${summary.shotcallsAttempted} OPTIMAL`],
    ['ACTIONS / MIN', `${summary.apm} APM`, 'BOOTH TEMPO'],
    ['SITE INTEGRITY', `${summary.integrityRemaining}/5`, summary.survivedFullMatch ? 'FULL 60s CLEAR' : 'BREACHED'],
  ];

  metrics.forEach(([label, val, sub], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = 56 + col * 372;
    const y = 332 + row * 124;
    ctx.fillStyle = 'rgba(12, 22, 40, 0.88)';
    ctx.fillRect(x, y, 344, 102);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, 344, 102);

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(label, x + 20, y + 28);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px "JetBrains Mono", monospace';
    ctx.fillText(val, x + 20, y + 70);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 13px "Inter", sans-serif';
    ctx.fillText(sub, x + 20, y + 90);
  });

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillText(
    `CLOUD9 × JETBRAINS SKY'S THE LIMIT 2026  ·  ${summary.timestampIso.slice(0, 10)}`,
    56,
    604,
  );

  return canvas.toDataURL('image/png');
}
