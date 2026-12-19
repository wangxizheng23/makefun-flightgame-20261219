// Screen overlays (title, briefing, pause, debrief, victory, crashed/fail)
// returning clickable button rectangles so every action works via mouse and keyboard.

import { CENTER_X, FONT_FAMILY, HEIGHT, MONO_FAMILY, PALETTE, WIDTH } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawButton(ctx, id, cx, cy, w, h, label, primary = true) {
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;
  ctx.save();
  if (primary) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#ffda66');
    g.addColorStop(1, '#e88b25');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#fff5cf';
    ctx.lineWidth = 2.6;
  } else {
    ctx.fillStyle = 'rgba(20, 30, 54, 0.92)';
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 2;
  }
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary ? '#1b1409' : PALETTE.hudWhite;
  ctx.font = `900 18px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 1);
  ctx.restore();

  return { id, x, y, w, h };
}

export function renderTitleScreen(ctx, bestScore = 0, isCoverShot = false) {
  const buttons = [];
  ctx.save();

  // Keep the middle valley, huge banked plane, ring, runway, and HUD fully unobstructed!
  // Title banner floats boldly in the golden upper sky.
  ctx.textAlign = 'center';

  // Eyebrow badge
  ctx.fillStyle = 'rgba(14, 20, 38, 0.72)';
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 1.6;
  roundRect(ctx, CENTER_X - 150, 96, 300, 26, 13);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = `800 12px ${FONT_FAMILY}`;
  ctx.fillText('★ COASTAL AIRMAIL CAMPAIGN ★', CENTER_X, 113);

  // Monumental title typography readable even at 320px thumbnail width
  ctx.font = `900 76px ${FONT_FAMILY}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(16, 20, 42, 0.92)';
  ctx.strokeText('SOLSTICE POST', CENTER_X, 192);

  const titleGrad = ctx.createLinearGradient(0, 128, 0, 198);
  titleGrad.addColorStop(0.0, '#fff9dc');
  titleGrad.addColorStop(0.55, '#ffd45e');
  titleGrad.addColorStop(1.0, '#f58833');
  ctx.fillStyle = titleGrad;
  ctx.fillText('SOLSTICE POST', CENTER_X, 192);

  // Subtitle
  ctx.font = `800 20px ${FONT_FAMILY}`;
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(14, 18, 34, 0.88)';
  ctx.strokeText('GOLDEN-HOUR PROP COURIER · 4 SORTIES', CENTER_X, 224);
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.fillText('GOLDEN-HOUR PROP COURIER · 4 SORTIES', CENTER_X, 224);

  // Side compact controls chip (kept left so plane & ring stay huge in center!)
  if (!isCoverShot) {
    const cx = 24;
    const cy = 264;
    ctx.fillStyle = 'rgba(10, 16, 30, 0.78)';
    ctx.strokeStyle = 'rgba(255, 207, 94, 0.45)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, cx, cy, 244, 188, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.font = `900 13px ${FONT_FAMILY}`;
    ctx.fillText('FLIGHT CONTROLS', cx + 14, cy + 24);

    const rows = [
      ['A/D · ←/→', 'Bank & Turn'],
      ['W/S · ↑/↓', 'Pitch Climb/Dive'],
      ['Shift / Ctrl', 'Throttle ± (+/−)'],
      ['Space', 'Air-Brake'],
      ['B / Click', 'Drop Mail Parcel'],
      ['P / M / R', 'Pause · Mute · Reset'],
    ];
    ctx.font = `700 12px ${MONO_FAMILY}`;
    let ry = cy + 48;
    for (const [k, v] of rows) {
      ctx.fillStyle = PALETTE.hudCyan;
      ctx.fillText(k, cx + 14, ry);
      ctx.fillStyle = PALETTE.hudWhite;
      ctx.fillText(v, cx + 114, ry);
      ry += 22;
    }

    if (bestScore > 0) {
      ctx.fillStyle = PALETTE.hudAmber;
      ctx.font = `800 13px ${MONO_FAMILY}`;
      ctx.fillText(`BEST SCORE: ${bestScore}`, cx + 14, cy + 178);
    }
  }

  // Right-side gleaming START trigger on title (and subtle compact pill on cover shot)
  if (!isCoverShot) {
    buttons.push(drawButton(ctx, 'start', CENTER_X, 276, 250, 52, 'START CAMPAIGN  ▸', true));
  } else {
    buttons.push(drawButton(ctx, 'start', WIDTH - 148, 280, 224, 46, 'PLAY · ENTER ▸', true));
  }

  ctx.restore();
  return buttons;
}

export function renderBriefingScreen(ctx, missionDef, bestScore) {
  const buttons = [];
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 24, 0.42)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const w = 660;
  const h = 326;
  const x = CENTER_X - w * 0.5;
  const y = 148;
  ctx.fillStyle = 'rgba(12, 18, 36, 0.94)';
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = `900 15px ${FONT_FAMILY}`;
  ctx.fillText(`SORTIE ${missionDef.id} OF 4 · ${missionDef.code}`, CENTER_X, y + 36);

  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `900 40px ${FONT_FAMILY}`;
  ctx.fillText(missionDef.title.toUpperCase(), CENTER_X, y + 82);

  ctx.fillStyle = '#e7edf7';
  ctx.font = `600 18px ${FONT_FAMILY}`;
  ctx.fillText(missionDef.brief, CENTER_X, y + 124);

  // Key mission chips
  const chips = [
    ['PAR TIME', `${missionDef.parTimeSec}s`],
    ['WIND', `${missionDef.wind.baseKt} KT${missionDef.wind.gustKt ? ` +${missionDef.wind.gustKt} GUST` : ''}`],
    ['START FUEL', `${missionDef.start.fuel}%`],
    ['GOAL', missionDef.goalLabel],
  ];
  const cw = 138;
  let cx = x + 36;
  for (const [k, v] of chips) {
    ctx.fillStyle = 'rgba(24, 34, 62, 0.92)';
    ctx.strokeStyle = 'rgba(255, 207, 94, 0.42)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, cx, y + 158, cw, 64, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `800 11px ${FONT_FAMILY}`;
    ctx.fillText(k, cx + cw * 0.5, y + 180);
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.font = `900 16px ${MONO_FAMILY}`;
    ctx.fillText(v, cx + cw * 0.5, y + 206);
    cx += cw + 12;
  }

  if (bestScore > 0) {
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `700 13px ${MONO_FAMILY}`;
    ctx.fillText(`CAMPAIGN BEST: ${bestScore}`, CENTER_X, y + 246);
  }

  buttons.push(drawButton(ctx, 'fly', CENTER_X, y + 286, 260, 48, 'LAUNCH SORTIE  ▸', true));
  ctx.restore();
  return buttons;
}

export function renderPauseScreen(ctx, muted) {
  const buttons = [];
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 24, 0.58)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const w = 420;
  const h = 300;
  const x = CENTER_X - w * 0.5;
  const y = 160;
  ctx.fillStyle = 'rgba(12, 18, 36, 0.96)';
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2.6;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = `900 34px ${FONT_FAMILY}`;
  ctx.fillText('PAUSED', CENTER_X, y + 52);

  buttons.push(drawButton(ctx, 'resume', CENTER_X, y + 114, 240, 44, 'RESUME (P)', true));
  buttons.push(drawButton(ctx, 'retry', CENTER_X, y + 170, 240, 42, 'RETRY SORTIE (R)', false));
  buttons.push(drawButton(ctx, 'restart', CENTER_X, y + 224, 240, 42, 'RESTART CAMPAIGN', false));

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `700 12px ${MONO_FAMILY}`;
  ctx.fillText(`AUDIO: ${muted ? 'MUTED' : 'ON'}  ·  PRESS M TO TOGGLE`, CENTER_X, y + 276);
  ctx.restore();
  return buttons;
}

export function renderDebriefScreen(ctx, debrief, isLastSortie, campaignTotal, bestScore) {
  const buttons = [];
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 24, 0.34)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const w = 680;
  const h = 422;
  const x = CENTER_X - w * 0.5;
  const y = 114;
  ctx.fillStyle = 'rgba(11, 17, 34, 0.94)';
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 3.2;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();

  // Header
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.font = `900 14px ${FONT_FAMILY}`;
  ctx.fillText(`✓ SORTIE ${debrief.sortieId}/4 COMPLETE · ${debrief.code}`, x + 32, y + 36);

  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `900 36px ${FONT_FAMILY}`;
  ctx.fillText(debrief.title.toUpperCase(), x + 32, y + 76);

  // Huge Grade Stamp on top-right
  const gradeColor =
    debrief.grade === 'S' ? '#ffd94f' : debrief.grade === 'A' ? PALETTE.hudGreen : debrief.grade === 'B' ? PALETTE.hudCyan : PALETTE.hudAmber;
  ctx.save();
  ctx.translate(x + w - 96, y + 108);
  ctx.fillStyle = 'rgba(20, 28, 52, 0.95)';
  ctx.strokeStyle = gradeColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `800 11px ${FONT_FAMILY}`;
  ctx.fillText('GRADE', 0, -28);
  ctx.fillStyle = gradeColor;
  ctx.font = `900 64px ${FONT_FAMILY}`;
  ctx.fillText(debrief.grade, 0, 24);
  ctx.restore();

  // Score breakdown rows
  const rows = [
    ['OBJECTIVE POINTS', `+${debrief.basePoints}`, PALETTE.hudWhite],
    ['STYLE / LOW-ALT BONUS', `+${debrief.bonusPoints}`, PALETTE.hudCyan],
    [`TIME BONUS (${debrief.timeElapsed.toFixed(1)}s / ${debrief.parTimeSec}s par)`, `+${debrief.timeBonus}`, PALETTE.hudGreen],
    [`FUEL REMAINING (${debrief.fuelLeft}%)`, `+${debrief.fuelBonus}`, PALETTE.hudAmber],
    [`HULL INTEGRITY (${debrief.hullLeft}%)`, `+${debrief.hullBonus}`, PALETTE.hudWhite],
  ];
  if (debrief.landingBonus > 0) {
    rows.push([`LANDING SMOOTHNESS (${debrief.landingGrade})`, `+${debrief.landingBonus}`, '#ffd94f']);
  }

  let ry = y + 126;
  for (const [label, val, col] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c8d4e8';
    ctx.font = `700 15px ${FONT_FAMILY}`;
    ctx.fillText(label, x + 32, ry);

    ctx.textAlign = 'right';
    ctx.fillStyle = col;
    ctx.font = `900 18px ${MONO_FAMILY}`;
    ctx.fillText(val, x + w - 188, ry);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 32, ry + 8);
    ctx.lineTo(x + w - 188, ry + 8);
    ctx.stroke();
    ry += 30;
  }

  // Sortie Total Box
  ctx.fillStyle = 'rgba(26, 36, 66, 0.92)';
  ctx.strokeStyle = gradeColor;
  ctx.lineWidth = 2;
  roundRect(ctx, x + 32, y + 312, w - 64, 48, 9);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = `900 16px ${FONT_FAMILY}`;
  ctx.fillText(`SORTIE SCORE: ${debrief.totalScore}`, x + 50, y + 342);

  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `900 16px ${MONO_FAMILY}`;
  ctx.fillText(`CAMPAIGN: ${campaignTotal}${bestScore > 0 ? `  (BEST ${bestScore})` : ''}`, x + w - 50, y + 342);

  const btnLabel = isLastSortie ? 'FINISH CAMPAIGN  ▸' : `NEXT SORTIE (${debrief.sortieId + 1}/4)  ▸`;
  buttons.push(drawButton(ctx, 'next', CENTER_X, y + 388, 280, 44, btnLabel, true));
  ctx.restore();
  return buttons;
}

export function renderVictoryScreen(ctx, campaignTotal, bestScore, overallGrade, sortieHistory) {
  const buttons = [];
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 24, 0.44)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const w = 700;
  const h = 438;
  const x = CENTER_X - w * 0.5;
  const y = 104;
  ctx.fillStyle = 'rgba(12, 18, 36, 0.96)';
  ctx.strokeStyle = '#ffd94f';
  ctx.lineWidth = 3.5;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94f';
  ctx.font = `900 14px ${FONT_FAMILY}`;
  ctx.fillText('★ ALL 4 SORTIES DELIVERED ★', CENTER_X, y + 36);

  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `900 42px ${FONT_FAMILY}`;
  ctx.fillText('CAMPAIGN COMPLETE!', CENTER_X, y + 82);

  ctx.fillStyle = PALETTE.hudGreen;
  ctx.font = `900 22px ${MONO_FAMILY}`;
  ctx.fillText(`FINAL GRADE: ${overallGrade}   ·   TOTAL: ${campaignTotal}`, CENTER_X, y + 120);

  if (campaignTotal >= bestScore && bestScore > 0) {
    ctx.fillStyle = '#ffd94f';
    ctx.font = `800 14px ${FONT_FAMILY}`;
    ctx.fillText('NEW PERSONAL BEST RECORD!', CENTER_X, y + 146);
  } else if (bestScore > 0) {
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `700 13px ${MONO_FAMILY}`;
    ctx.fillText(`BEST SCORE: ${bestScore}`, CENTER_X, y + 146);
  }

  // Individual sortie summary cards
  let ry = y + 174;
  for (const s of sortieHistory) {
    ctx.fillStyle = 'rgba(22, 32, 58, 0.92)';
    ctx.strokeStyle = 'rgba(255, 207, 94, 0.35)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, x + 42, ry, w - 84, 38, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudWhite;
    ctx.font = `800 14px ${FONT_FAMILY}`;
    ctx.fillText(`SORTIE ${s.sortieId}: ${s.title}`, x + 60, ry + 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.font = `900 15px ${MONO_FAMILY}`;
    ctx.fillText(`${s.totalScore} PTS   [${s.grade}]`, x + w - 60, ry + 24);
    ry += 46;
  }

  buttons.push(drawButton(ctx, 'restart', CENTER_X, y + 394, 260, 48, 'FLY AGAIN  ▸', true));
  ctx.restore();
  return buttons;
}

export function renderCrashScreen(ctx, reason, sortieScore, campaignTotal) {
  const buttons = [];
  ctx.save();
  ctx.fillStyle = 'rgba(32, 8, 10, 0.52)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const w = 560;
  const h = 304;
  const x = CENTER_X - w * 0.5;
  const y = 160;
  ctx.fillStyle = 'rgba(18, 12, 18, 0.96)';
  ctx.strokeStyle = PALETTE.hudRed;
  ctx.lineWidth = 3.2;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudRed;
  ctx.font = `900 50px ${FONT_FAMILY}`;
  ctx.fillText('SORTIE FAILED', CENTER_X, y + 72);

  ctx.fillStyle = '#ffd9cf';
  ctx.font = `900 20px ${MONO_FAMILY}`;
  ctx.fillText(reason || 'AIRCRAFT LOST', CENTER_X, y + 114);

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `700 16px ${MONO_FAMILY}`;
  ctx.fillText(`SORTIE: ${sortieScore}   ·   CAMPAIGN: ${campaignTotal}`, CENTER_X, y + 158);

  buttons.push(drawButton(ctx, 'retry', CENTER_X - 130, y + 232, 224, 48, 'RETRY SORTIE (R)', true));
  buttons.push(drawButton(ctx, 'restart', CENTER_X + 130, y + 232, 224, 48, 'RESTART ALL', false));
  ctx.restore();
  return buttons;
}
