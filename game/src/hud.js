// Illuminated aviation HUD and bottom instrument cluster designed to read at a glance
// both at 1280x720 and shrunk to ~320px wide thumbnails.

import { CENTER_X, CENTER_Y, FLIGHT, FONT_FAMILY, HEIGHT, MONO_FAMILY, PALETTE, RUNWAY, WIDTH } from './config.js';
import { angleDiffDeg, clamp, degToRad, wrapDeg } from './random.js';
import { computeGlideSlopeInfo } from './flight.js';
import { getActiveTarget, getBearingToTarget, getDistToTarget } from './missions.js';
import { projectWorld } from './render-terrain.js';

export function renderHud(ctx, cam, state, mission, totalScore, popups, elapsed, opts = {}) {
  const showApproach =
    opts.forceApproach ||
    (!opts.hideApproach &&
      ((mission && mission.def.id === 4) ||
        (state.y < RUNWAY.thresholdY + 300 && state.y > RUNWAY.thresholdY - 4800 && Math.abs(state.x - RUNWAY.x) < 1600 && state.alt < 900)));

  const activeTarget = mission ? getActiveTarget(mission, RUNWAY, state) : null;
  const targetBearing = activeTarget ? getBearingToTarget(state, activeTarget) : state.headingDeg;
  const targetDistFt = activeTarget ? getDistToTarget(state, activeTarget) : 0;

  ctx.save();

  // --- Top-left: BIG SCORE + Sortie pill ---
  drawTopScoreCard(ctx, totalScore + (mission ? mission.score : 0), mission);

  // --- Top-center: Compass Strip + BIG HDG ---
  drawCompassStrip(ctx, state.headingDeg, targetBearing, activeTarget, targetDistFt);

  // --- Top-right: BIG TIMER + Goal counter + Wind/GUST ---
  drawTopTimerCard(ctx, mission, state, elapsed);

  // --- Mission objective banner (subtle upper-mid pill during flight) ---
  if (opts.bannerText) {
    drawMissionBanner(ctx, opts.bannerText, opts.bannerSub || '', opts.bannerAlpha ?? 1);
  }

  // --- Off-screen target pointer chevron ---
  if (activeTarget && !opts.hidePointer) {
    drawOffscreenPointer(ctx, cam, state, activeTarget, targetBearing);
  }

  // --- Final approach glideslope + localizer + speed band ---
  if (showApproach && !state.crashed) {
    drawApproachGuidance(ctx, state, elapsed);
  }

  // --- Bold warning pills (STALL / OVERSPEED / ENGINE OUT / LOW FUEL / PULL UP / GUST) ---
  drawWarnings(ctx, state, mission, elapsed);

  // --- Floating score popups ---
  for (const p of popups) {
    drawPopup(ctx, p);
  }

  // --- Bottom illuminated cockpit instrument cluster ---
  drawInstrumentCluster(ctx, state, mission, elapsed);

  // --- Subtle drop-parcel action hint during Sortie 2 ---
  if (mission && mission.def.id === 2 && !opts.hideHints) {
    const label = mission.parcelsLeft > 0
      ? `PRESS B / CLICK · DROP MAIL (${mission.parcelsLeft} LEFT)`
      : 'OUT OF PARCELS';
    drawHintChip(ctx, CENTER_X, HEIGHT - 150, label, mission.parcelsLeft > 0 ? PALETTE.hudAmber : PALETTE.hudRed);
  }

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTopScoreCard(ctx, displayScore, mission) {
  const x = 18;
  const y = 14;
  const w = 258;
  const h = 84;
  ctx.fillStyle = PALETTE.hudBgStrong;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  const sortieTag = mission ? `SORTIE ${mission.def.id}/4 · ${mission.def.code}` : 'FREE FLIGHT';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = `800 12px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText(sortieTag, x + 14, y + 21);

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `700 11px ${FONT_FAMILY}`;
  ctx.fillText('SCORE', x + 14, y + 40);

  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `900 42px ${MONO_FAMILY}`;
  ctx.fillText(String(Math.round(displayScore)).padStart(5, '0'), x + 14, y + 74);
}

function drawTopTimerCard(ctx, mission, state, elapsed) {
  const w = 268;
  const x = WIDTH - w - 18;
  const y = 14;
  const h = 84;
  ctx.fillStyle = PALETTE.hudBgStrong;
  ctx.strokeStyle = state.gustActive ? PALETTE.hudAmber : PALETTE.hudBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  // Objective progress
  let goalText = 'FREE FLY';
  if (mission) {
    const id = mission.def.id;
    if (id === 1) goalText = `RING ${Math.min(mission.nextIndex + 1, mission.targets.length)}/${mission.targets.length}`;
    else if (id === 2) {
      const done = mission.targets.filter((t) => t.done).length;
      goalText = `DROPS ${done}/${mission.targets.length}`;
    } else if (id === 3) {
      goalText = `GATE ${Math.min(mission.nextIndex + 1, mission.targets.length)}/${mission.targets.length}`;
    } else {
      goalText = 'LAND RWY 36';
    }
  }

  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = `800 13px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText(goalText, x + 14, y + 22);

  // Wind readout badge
  const totalWind = Math.round(state.windKt + state.gustKt);
  ctx.fillStyle = state.gustActive && Math.floor(elapsed * 5) % 2 === 0 ? PALETTE.hudRed : PALETTE.hudAmber;
  ctx.font = `800 12px ${MONO_FAMILY}`;
  ctx.textAlign = 'right';
  ctx.fillText(state.gustActive ? `GUST ${totalWind}KT` : `WND ${totalWind}KT`, x + w - 14, y + 22);

  // BIG timer
  const rem = mission ? Math.max(0, mission.timeRemaining) : 0;
  const mins = Math.floor(rem / 60);
  const secs = Math.floor(rem % 60);
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const lowTime = mission && rem < 20;

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `700 11px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('TIME', x + 14, y + 42);

  ctx.fillStyle = lowTime && Math.floor(elapsed * 4) % 2 === 0 ? PALETTE.hudRed : PALETTE.hudWhite;
  ctx.font = `900 42px ${MONO_FAMILY}`;
  ctx.fillText(timeStr, x + 14, y + 74);

  // Compact parcel pips for Sortie 2
  if (mission && mission.def.id === 2) {
    for (let i = 0; i < mission.def.parcels; i++) {
      const px = x + w - 16 - i * 16;
      ctx.fillStyle = i < mission.parcelsLeft ? PALETTE.hudAmber : 'rgba(255,255,255,0.18)';
      roundRect(ctx, px - 11, y + 50, 12, 18, 2);
      ctx.fill();
    }
  } else if (mission && mission.def.lowCeilingFt) {
    ctx.fillStyle = state.alt <= mission.def.lowCeilingFt ? PALETTE.hudGreen : PALETTE.hudRed;
    ctx.font = `800 12px ${MONO_FAMILY}`;
    ctx.textAlign = 'right';
    ctx.fillText(`CEIL ${mission.def.lowCeilingFt}`, x + w - 14, y + 66);
  }
}

function drawCompassStrip(ctx, headingDeg, targetBearing, activeTarget, targetDistFt) {
  const w = 520;
  const h = 44;
  const x = CENTER_X - w * 0.5;
  const y = 14;

  ctx.fillStyle = PALETTE.hudBgStrong;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 6);
  ctx.clip();

  const spanDeg = 120;
  const pxPerDeg = w / spanDeg;
  const start = Math.floor((headingDeg - spanDeg * 0.55) / 5) * 5;
  const end = Math.ceil((headingDeg + spanDeg * 0.55) / 5) * 5;

  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  for (let d = start; d <= end; d += 5) {
    const wrapped = wrapDeg(d);
    const diff = angleDiffDeg(headingDeg, wrapped);
    const tx = CENTER_X + diff * pxPerDeg;
    const isCard = wrapped % 45 === 0;
    const isMajor = wrapped % 15 === 0;
    ctx.strokeStyle = isCard ? PALETTE.hudAmber : isMajor ? 'rgba(255,248,232,0.7)' : 'rgba(255,248,232,0.32)';
    ctx.lineWidth = isCard ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, y + h);
    ctx.lineTo(tx, y + h - (isCard ? 16 : isMajor ? 11 : 6));
    ctx.stroke();

    if (cardinals[wrapped]) {
      ctx.fillStyle = wrapped === 0 ? PALETTE.hudCyan : PALETTE.hudAmber;
      ctx.font = `900 ${wrapped % 90 === 0 ? 15 : 12}px ${FONT_FAMILY}`;
      ctx.fillText(cardinals[wrapped], tx, y + 20);
    } else if (wrapped % 30 === 0) {
      ctx.fillStyle = PALETTE.hudWhite;
      ctx.font = `700 11px ${MONO_FAMILY}`;
      ctx.fillText(String(wrapped).padStart(3, '0'), tx, y + 19);
    }
  }

  // Active target bearing bug diamond
  if (activeTarget) {
    const tDiff = clamp(angleDiffDeg(headingDeg, targetBearing), -spanDeg * 0.48, spanDeg * 0.48);
    const bx = CENTER_X + tDiff * pxPerDeg;
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.strokeStyle = '#14192b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx, y + 4);
    ctx.lineTo(bx + 7, y + 13);
    ctx.lineTo(bx, y + 22);
    ctx.lineTo(bx - 7, y + 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // BIG center HDG pill attached below compass strip
  const pillW = 138;
  const pillH = 38;
  const px = CENTER_X - pillW * 0.5;
  const py = y + h - 2;
  ctx.fillStyle = '#0d1424';
  ctx.strokeStyle = PALETTE.hudCyan;
  ctx.lineWidth = 2.4;
  roundRect(ctx, px, py, pillW, pillH, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = `800 10px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('HDG', px + 10, py + 23);

  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `900 26px ${MONO_FAMILY}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${String(Math.round(wrapDeg(headingDeg)) % 360).padStart(3, '0')}°`, px + pillW - 10, py + 28);

  // Target distance pill next to HDG
  if (activeTarget && targetDistFt > 0) {
    const nm = (targetDistFt / 6076).toFixed(1);
    const distTxt = targetDistFt < 1200 ? `${Math.round(targetDistFt)} FT` : `${nm} NM`;
    ctx.fillStyle = PALETTE.hudBg;
    ctx.strokeStyle = 'rgba(255, 202, 79, 0.5)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, px + pillW + 10, py + 6, 98, 25, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.font = `800 12px ${MONO_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(`→ ${distTxt}`, px + pillW + 59, py + 23);
  }
}

function drawMissionBanner(ctx, title, sub, alpha) {
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  const w = 520;
  const h = sub ? 58 : 38;
  const x = CENTER_X - w * 0.5;
  const y = 108;
  ctx.fillStyle = 'rgba(12, 18, 34, 0.78)';
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = `900 20px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText(title, CENTER_X, y + 25);
  if (sub) {
    ctx.fillStyle = PALETTE.hudWhite;
    ctx.font = `700 13px ${FONT_FAMILY}`;
    ctx.fillText(sub, CENTER_X, y + 46);
  }
  ctx.restore();
}

function drawOffscreenPointer(ctx, cam, state, target, targetBearing) {
  const proj = projectWorld(cam, target.x, target.y, target.alt || 80);
  if (proj && proj.x > 60 && proj.x < WIDTH - 60 && proj.y > 100 && proj.y < HEIGHT - 170) {
    return; // Clearly visible in frame
  }
  const diff = angleDiffDeg(state.headingDeg, targetBearing);
  const side = diff >= 0 ? 1 : -1;
  const px = CENTER_X + side * 470;
  const py = CENTER_Y - 12;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(side > 0 ? 0 : Math.PI);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.strokeStyle = '#14192b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-10, -16);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-10, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `800 12px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText(target.name || `RING ${target.index || ''}`, px, py + 32);
}

function drawApproachGuidance(ctx, state, elapsed) {
  const info = computeGlideSlopeInfo(state, RUNWAY);

  // Vertical glideslope ladder on right side of plane sightline
  const gx = CENTER_X + 260;
  const gy = CENTER_Y - 6;
  const barH = 190;
  ctx.fillStyle = PALETTE.hudBg;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1.8;
  roundRect(ctx, gx - 24, gy - barH * 0.5, 48, barH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = `800 10px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText('G/S', gx, gy - barH * 0.5 - 6);

  // Diamond pips
  for (let i = -2; i <= 2; i++) {
    const py = gy + i * 32;
    ctx.strokeStyle = i === 0 ? PALETTE.hudGreen : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(gx, py, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Active glideslope diamond (above center = too high, below = too low)
  const normErr = clamp(-info.altErrFt / 130, -1, 1);
  const dy = gy + normErr * 72;
  ctx.fillStyle = info.onGlide ? PALETTE.hudGreen : PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(gx, dy - 10);
  ctx.lineTo(gx + 10, dy);
  ctx.lineTo(gx, dy + 10);
  ctx.lineTo(gx - 10, dy);
  ctx.closePath();
  ctx.fill();

  // Horizontal landing speed band readout on left side of center
  const sx = CENTER_X - 280;
  const sy = CENTER_Y - 40;
  ctx.fillStyle = PALETTE.hudBgStrong;
  ctx.strokeStyle = info.inSpeedBand ? PALETTE.hudGreen : PALETTE.hudAmber;
  ctx.lineWidth = 2.2;
  roundRect(ctx, sx - 96, sy, 192, 82, 9);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `800 11px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText('APPROACH SPEED BAND', sx, sy + 18);

  const okStr = info.inSpeedBand ? 'ON SPEED' : state.speedKt > RUNWAY.idealMaxKt ? 'SLOW DOWN' : 'ADD POWER';
  ctx.fillStyle = info.inSpeedBand ? PALETTE.hudGreen : PALETTE.hudAmber;
  ctx.font = `900 18px ${MONO_FAMILY}`;
  ctx.fillText(`${RUNWAY.idealMinKt}–${RUNWAY.idealMaxKt} KT`, sx, sy + 42);
  ctx.font = `800 13px ${FONT_FAMILY}`;
  ctx.fillText(okStr, sx, sy + 64);

  // Localizer centerline indicator bar above bottom cluster
  const locW = 240;
  const locY = HEIGHT - 156;
  ctx.fillStyle = PALETTE.hudBgStrong;
  ctx.strokeStyle = info.aligned ? PALETTE.hudGreen : PALETTE.hudAmber;
  ctx.lineWidth = 1.6;
  roundRect(ctx, CENTER_X - locW * 0.5, locY, locW, 20, 6);
  ctx.fill();
  ctx.stroke();
  const locErr = clamp(info.lateralFt / 380, -1, 1);
  ctx.fillStyle = info.aligned ? PALETTE.hudGreen : PALETTE.hudAmber;
  ctx.beginPath();
  ctx.arc(CENTER_X + locErr * (locW * 0.42), locY + 10, 6, 0, Math.PI * 2);
  ctx.fill();
  if (Math.floor(elapsed * 4) % 2 === 0 || info.aligned) {
    ctx.strokeStyle = PALETTE.hudWhite;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(CENTER_X, locY + 2);
    ctx.lineTo(CENTER_X, locY + 18);
    ctx.stroke();
  }
}

function drawWarnings(ctx, state, mission, elapsed) {
  const blink = Math.floor(elapsed * 6) % 2 === 0;
  const warnings = [];
  if (state.stall) warnings.push({ text: 'STALL — NOSE DOWN', color: PALETTE.hudRed });
  if (state.engineOut) warnings.push({ text: 'ENGINE OUT — GLIDE!', color: PALETTE.hudRed });
  else if (state.lowFuel) warnings.push({ text: 'LOW FUEL', color: PALETTE.hudAmber });
  if (state.overspeed) warnings.push({ text: 'OVERSPEED', color: PALETTE.hudRed });
  if (state.alt < 120 && !state.onGround && !state.landed && state.verticalSpeedFpm < -420) {
    warnings.push({ text: 'PULL UP', color: PALETTE.hudRed });
  }
  if (mission && mission.def.lowCeilingFt && state.alt > mission.def.lowCeilingFt) {
    warnings.push({ text: `DESCEND BELOW ${mission.def.lowCeilingFt} FT`, color: PALETTE.hudAmber });
  }

  let y = 178;
  for (const w of warnings) {
    if (!blink && w.color === PALETTE.hudRed) continue;
    ctx.font = `900 18px ${FONT_FAMILY}`;
    const tw = ctx.measureText(w.text).width + 38;
    ctx.fillStyle = 'rgba(18, 10, 14, 0.88)';
    ctx.strokeStyle = w.color;
    ctx.lineWidth = 2.6;
    roundRect(ctx, CENTER_X - tw * 0.5, y, tw, 34, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = w.color;
    ctx.textAlign = 'center';
    ctx.fillText(w.text, CENTER_X, y + 23);
    y += 42;
  }
}

function drawHintChip(ctx, cx, cy, text, color) {
  ctx.font = `800 13px ${FONT_FAMILY}`;
  const tw = ctx.measureText(text).width + 28;
  ctx.fillStyle = PALETTE.hudBgStrong;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  roundRect(ctx, cx - tw * 0.5, cy - 14, tw, 28, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, cx, cy + 5);
}

function drawPopup(ctx, p) {
  const alpha = clamp(1 - p.age / p.life, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `900 28px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(12, 16, 28, 0.9)';
  ctx.lineWidth = 6;
  const y = CENTER_Y - 72 - p.age * 48;
  ctx.strokeText(p.text, CENTER_X, y);
  ctx.fillStyle = p.color || PALETTE.hudAmber;
  ctx.fillText(p.text, CENTER_X, y);
  ctx.restore();
}

function drawInstrumentCluster(ctx, state, mission, elapsed) {
  const panelH = 128;
  const panelY = HEIGHT - panelH;

  // Sleek dark cockpit dashboard bezel spanning bottom
  const bg = ctx.createLinearGradient(0, panelY, 0, HEIGHT);
  bg.addColorStop(0, 'rgba(12, 18, 34, 0.92)');
  bg.addColorStop(1, 'rgba(7, 10, 20, 0.98)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, panelY, WIDTH, panelH);
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, panelY);
  ctx.lineTo(WIDTH, panelY);
  ctx.stroke();

  // --- LEFT: Airspeed Round Gauge + HUGE SPD readout ---
  drawAirspeedDial(ctx, 88, panelY + 66, 50, state.speedKt);
  drawBigReadoutCard(
    ctx,
    152,
    panelY + 18,
    172,
    94,
    'SPD',
    String(Math.round(state.speedKt)).padStart(3, '0'),
    'KT',
    state.stall || state.overspeed ? PALETTE.hudRed : PALETTE.hudCyan
  );

  // --- LEFT-CENTER: Altimeter Round Gauge + HUGE ALT readout ---
  drawAltimeterDial(ctx, 392, panelY + 66, 50, state.alt);
  drawBigReadoutCard(
    ctx,
    456,
    panelY + 18,
    182,
    94,
    'ALT',
    String(Math.round(state.alt)).padStart(4, '0'),
    'FT',
    mission && mission.def.lowCeilingFt && state.alt > mission.def.lowCeilingFt
      ? PALETTE.hudAmber
      : PALETTE.hudGreen
  );

  // --- CENTER: Artificial Horizon (Attitude Indicator) ---
  drawAttitudeBall(ctx, 712, panelY + 64, 52, state.pitchDeg, state.bankDeg);

  // --- RIGHT-CENTER: Vertical Speed + Throttle bar ---
  drawVerticalBar(
    ctx,
    794,
    panelY + 18,
    36,
    94,
    state.throttle,
    'THR',
    `${Math.round(state.throttle * 100)}%`,
    state.engineOut ? PALETTE.hudRed : PALETTE.hudAmber
  );
  drawVerticalBar(
    ctx,
    858,
    panelY + 18,
    36,
    94,
    state.fuel / 100,
    'FUEL',
    `${Math.round(state.fuel)}%`,
    state.engineOut || (state.lowFuel && Math.floor(elapsed * 5) % 2 === 0)
      ? PALETTE.hudRed
      : state.lowFuel
        ? PALETTE.hudAmber
        : PALETTE.hudGreen
  );

  // --- RIGHT: VSI, Hull hearts/bar, Gear badge ---
  const rightX = 924;
  ctx.fillStyle = 'rgba(20, 29, 50, 0.9)';
  ctx.strokeStyle = 'rgba(255, 207, 94, 0.42)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, rightX, panelY + 18, 336, 94, 10);
  ctx.fill();
  ctx.stroke();

  // VSI readout
  const vsi = Math.round(state.verticalSpeedFpm / 10) * 10;
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `800 12px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText('VSI', rightX + 14, panelY + 38);
  ctx.fillStyle = vsi < -420 ? PALETTE.hudRed : vsi >= 0 ? PALETTE.hudGreen : PALETTE.hudAmber;
  ctx.font = `900 22px ${MONO_FAMILY}`;
  ctx.fillText(`${vsi >= 0 ? '+' : ''}${vsi} FPM`, rightX + 14, panelY + 62);

  // Hull integrity bar + label
  const hullPct = clamp(state.hull / 100, 0, 1);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `800 12px ${FONT_FAMILY}`;
  ctx.fillText(`HULL ${Math.round(state.hull)}%`, rightX + 14, panelY + 84);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, rightX + 14, panelY + 90, 198, 12, 4);
  ctx.fill();
  ctx.fillStyle = hullPct > 0.55 ? PALETTE.hudGreen : hullPct > 0.25 ? PALETTE.hudAmber : PALETTE.hudRed;
  if (hullPct > 0) {
    roundRect(ctx, rightX + 14, panelY + 90, 198 * hullPct, 12, 4);
    ctx.fill();
  }

  // Gear status & air-brake lamp pills on far right
  drawLampPill(ctx, rightX + 228, panelY + 26, 94, 24, state.gearDown ? 'GEAR DN' : 'GEAR UP', state.gearDown ? PALETTE.hudGreen : PALETTE.hudMuted);
  drawLampPill(ctx, rightX + 228, panelY + 54, 94, 24, state.airBrake ? 'BRAKE ON' : 'BRAKE', state.airBrake ? PALETTE.hudAmber : PALETTE.hudMuted);
  drawLampPill(ctx, rightX + 228, panelY + 82, 94, 22, state.stall ? 'STALL' : 'FLIGHT OK', state.stall ? PALETTE.hudRed : PALETTE.hudCyan);
}

function drawBigReadoutCard(ctx, x, y, w, h, label, value, unit, accent) {
  ctx.fillStyle = 'rgba(18, 26, 46, 0.94)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = `900 14px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 12, y + 23);

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `800 13px ${FONT_FAMILY}`;
  ctx.textAlign = 'right';
  ctx.fillText(unit, x + w - 12, y + 23);

  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `900 54px ${MONO_FAMILY}`;
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 12, y + 78);
}

function drawAirspeedDial(ctx, cx, cy, r, speedKt) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#0f1628';
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const angForKt = (kt) => degToRad(135 + clamp(kt / 180, 0, 1) * 270);
  // Arcs: stall red, safe green, caution amber, overspeed red
  drawArc(ctx, r - 6, angForKt(0), angForKt(FLIGHT.stallSpeedKt), PALETTE.hudRed, 5);
  drawArc(ctx, r - 6, angForKt(FLIGHT.stallSpeedKt), angForKt(135), PALETTE.hudGreen, 5);
  drawArc(ctx, r - 6, angForKt(135), angForKt(FLIGHT.overspeedKt), PALETTE.hudAmber, 5);
  drawArc(ctx, r - 6, angForKt(FLIGHT.overspeedKt), angForKt(180), PALETTE.hudRed, 5);

  for (let kt = 0; kt <= 180; kt += 30) {
    const a = angForKt(kt);
    ctx.strokeStyle = PALETTE.hudWhite;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 14), Math.sin(a) * (r - 14));
    ctx.lineTo(Math.cos(a) * (r - 5), Math.sin(a) * (r - 5));
    ctx.stroke();
  }

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `800 10px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText('IAS', 0, -14);
  ctx.fillText('KT', 0, 22);

  // Needle
  const na = angForKt(speedKt);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-Math.cos(na) * 8, -Math.sin(na) * 8);
  ctx.lineTo(Math.cos(na) * (r - 11), Math.sin(na) * (r - 11));
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAltimeterDial(ctx, cx, cy, r, altFt) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#0f1628';
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  for (let i = 0; i < 10; i++) {
    const a = degToRad(-90 + i * 36);
    ctx.strokeStyle = PALETTE.hudWhite;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 11), Math.sin(a) * (r - 11));
    ctx.lineTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
    ctx.stroke();
  }

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `800 10px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText('ALT', 0, -14);
  ctx.fillText('FT', 0, 22);

  // 1000-ft fat needle
  const a1000 = degToRad(-90 + ((altFt % 10000) / 10000) * 360);
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(a1000) * (r - 20), Math.sin(a1000) * (r - 20));
  ctx.stroke();

  // 100-ft crisp needle
  const a100 = degToRad(-90 + ((altFt % 1000) / 1000) * 360);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(a100) * (r - 10), Math.sin(a100) * (r - 10));
  ctx.stroke();

  ctx.fillStyle = PALETTE.hudGreen;
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAttitudeBall(ctx, cx, cy, r, pitchDeg, bankDeg) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(-degToRad(bankDeg));
  const pitchOffset = clamp(pitchDeg * 1.4, -r * 0.9, r * 0.9);

  // Blue sky upper / warm earth lower
  ctx.fillStyle = '#2d79c4';
  ctx.fillRect(-r * 1.6, -r * 2 + pitchOffset, r * 3.2, r * 2);
  ctx.fillStyle = '#8b572a';
  ctx.fillRect(-r * 1.6, pitchOffset, r * 3.2, r * 2);

  // White horizon line & pitch ladder
  ctx.strokeStyle = '#fff9eb';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.3, pitchOffset);
  ctx.lineTo(r * 1.3, pitchOffset);
  ctx.stroke();

  ctx.lineWidth = 1.4;
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchOffset - deg * 1.4;
    const hw = Math.abs(deg) === 10 ? 14 : 22;
    ctx.beginPath();
    ctx.moveTo(-hw, py);
    ctx.lineTo(hw, py);
    ctx.stroke();
  }
  ctx.restore();

  // Outer bezel + fixed yellow aircraft wings reference
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(-9, 0);
  ctx.lineTo(-9, 6);
  ctx.moveTo(26, 0);
  ctx.lineTo(9, 0);
  ctx.lineTo(9, 6);
  ctx.stroke();
  ctx.fillStyle = '#ffd54f';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawVerticalBar(ctx, x, y, w, h, ratio, label, valText, color) {
  const r = clamp(ratio, 0, 1);
  ctx.fillStyle = 'rgba(20, 29, 50, 0.9)';
  ctx.strokeStyle = 'rgba(255,207,94,0.45)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();

  const barH = h - 38;
  const bx = x + 8;
  const by = y + 18;
  const bw = w - 16;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(bx, by, bw, barH);
  ctx.fillStyle = color;
  ctx.fillRect(bx, by + barH * (1 - r), bw, barH * r);

  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `800 10px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w * 0.5, y + 13);

  ctx.fillStyle = PALETTE.hudWhite;
  ctx.font = `800 10px ${MONO_FAMILY}`;
  ctx.fillText(valText, x + w * 0.5, y + h - 6);
}

function drawLampPill(ctx, x, y, w, h, text, color) {
  ctx.fillStyle = 'rgba(8, 12, 22, 0.85)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = `800 10px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText(text, x + w * 0.5, y + h * 0.66);
}

function drawArc(ctx, r, a0, a1, color, lw) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(0, 0, r, a0, a1);
  ctx.stroke();
}
