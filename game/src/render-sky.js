// Golden-hour sky, radiant sun, drifting layered clouds, snow-capped mountain silhouettes,
// and shimmering sea base with sun glitter path.

import { CENTER_X, CENTER_Y, FOV, HEIGHT, PALETTE, SUN, WIDTH } from './config.js';
import { angleDiffDeg, degToRad, wrapDeg } from './random.js';

export function renderSky(ctx, cam, world, elapsed = 0) {
  ctx.save();

  // Apply camera bank roll around screen center so horizon tilts realistically
  ctx.translate(CENTER_X, CENTER_Y);
  ctx.rotate(cam.roll);
  ctx.translate(-CENTER_X, -CENTER_Y);

  const horizonY = CENTER_Y + Math.tan(cam.pitch) * FOV;
  const span = 1850; // Wide margin so corners never expose gaps during steep bank

  // --- Sky gradient ---
  const skyTop = horizonY - 920;
  const skyGrad = ctx.createLinearGradient(0, skyTop, 0, horizonY + 18);
  skyGrad.addColorStop(0.0, PALETTE.skyZenith);
  skyGrad.addColorStop(0.36, PALETTE.skyMid);
  skyGrad.addColorStop(0.68, PALETTE.skyRose);
  skyGrad.addColorStop(0.88, PALETTE.skyAmber);
  skyGrad.addColorStop(1.0, PALETTE.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-span * 0.5, -span, WIDTH + span, horizonY + span + 8);

  // Subtle high atmospheric haze streak & dusk stars at top
  const starAlpha = Math.max(0, Math.min(0.45, (horizonY - 120) / 520));
  if (starAlpha > 0.05) {
    ctx.fillStyle = `rgba(255, 248, 224, ${starAlpha * 0.5})`;
    for (let i = 0; i < 24; i++) {
      const ang = wrapDeg(i * 15.7 + cam.headingDeg * 0.05);
      const dx = angleDiffDeg(cam.headingDeg, ang);
      if (Math.abs(dx) > 58) continue;
      const sx = CENTER_X + (dx / 55) * (WIDTH * 0.65);
      const sy = skyTop + 560 + ((i * 73) % 210);
      if (sy < horizonY - 160) {
        const twinkle = 1 + ((i * 13) % 3) * 0.55;
        ctx.beginPath();
        ctx.arc(sx, sy, twinkle, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // --- Sun position in camera view ---
  const sunDiffDeg = angleDiffDeg(cam.headingDeg, SUN.azimuthDeg);
  const sunScreenX = CENTER_X + Math.tan(degToRad(sunDiffDeg)) * FOV * 0.92;
  const sunScreenY = horizonY - Math.tan(degToRad(SUN.elevDeg)) * FOV * 0.92;

  if (Math.abs(sunDiffDeg) < 88) {
    // Huge atmospheric outer halo
    const halo = ctx.createRadialGradient(sunScreenX, sunScreenY, 18, sunScreenX, sunScreenY, 460);
    halo.addColorStop(0.0, 'rgba(255, 245, 200, 0.92)');
    halo.addColorStop(0.18, 'rgba(255, 200, 96, 0.62)');
    halo.addColorStop(0.45, 'rgba(255, 128, 60, 0.28)');
    halo.addColorStop(1.0, 'rgba(255, 96, 56, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunScreenX, sunScreenY, 460, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sun disc
    const discGrad = ctx.createRadialGradient(sunScreenX, sunScreenY, 4, sunScreenX, sunScreenY, 64);
    discGrad.addColorStop(0.0, '#ffffff');
    discGrad.addColorStop(0.55, PALETTE.sunCore);
    discGrad.addColorStop(1.0, 'rgba(255, 198, 92, 0.0)');
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(sunScreenX, sunScreenY, 64, 0, Math.PI * 2);
    ctx.fill();

    // Horizontal warm lens band near horizon
    const flare = ctx.createLinearGradient(sunScreenX - 360, sunScreenY, sunScreenX + 360, sunScreenY);
    flare.addColorStop(0, 'rgba(255, 224, 150, 0)');
    flare.addColorStop(0.5, 'rgba(255, 236, 178, 0.28)');
    flare.addColorStop(1, 'rgba(255, 224, 150, 0)');
    ctx.fillStyle = flare;
    ctx.fillRect(sunScreenX - 360, sunScreenY - 14, 720, 28);
  }

  // --- Layered drifting clouds ---
  for (let layer = 0; layer <= 1; layer++) {
    for (const c of world.clouds) {
      if (c.layer !== layer) continue;
      const driftDeg = wrapDeg(c.deg + elapsed * c.speed * 0.6);
      const diff = angleDiffDeg(cam.headingDeg, driftDeg);
      if (Math.abs(diff) > 78) continue;
      const cx = CENTER_X + Math.tan(degToRad(diff)) * FOV * 0.88;
      const cy = horizonY - c.elev * 660;
      const scale = layer === 0 ? 0.78 : 1.08;
      drawCloud(ctx, cx, cy, c.width * scale, c.height * scale, c.puffs, layer, sunScreenX);
    }
  }

  // --- Base ground / valley horizon band before terrain polygons paint over ---
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, horizonY + 860);
  groundGrad.addColorStop(0.0, '#3a6c5c');
  groundGrad.addColorStop(0.18, '#3d7041');
  groundGrad.addColorStop(0.58, '#325d36');
  groundGrad.addColorStop(1.0, '#224127');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(-span * 0.5, horizonY - 2, WIDTH + span, HEIGHT + span);

  // --- Distant mountain silhouettes with sunlit snow caps ---
  drawMountainRange(ctx, cam, world.mountains, horizonY, 'far');
  drawMountainRange(ctx, cam, world.mountains, horizonY, 'mid');

  // --- Subtle atmospheric horizon mist tying mountains to valley ---
  const mist = ctx.createLinearGradient(0, horizonY - 22, 0, horizonY + 34);
  mist.addColorStop(0.0, 'rgba(255, 206, 134, 0.0)');
  mist.addColorStop(0.5, 'rgba(255, 212, 138, 0.34)');
  mist.addColorStop(1.0, 'rgba(255, 198, 128, 0.0)');
  ctx.fillStyle = mist;
  ctx.fillRect(-span * 0.5, horizonY - 22, WIDTH + span, 56);

  ctx.restore();
}

function drawCloud(ctx, cx, cy, w, h, puffs, layer, sunX) {
  const nearSun = Math.max(0, 1 - Math.abs(cx - sunX) / 560);
  const topColor = layer === 0
    ? nearSun > 0.35 ? 'rgba(255, 232, 178, 0.85)' : 'rgba(255, 206, 174, 0.72)'
    : nearSun > 0.3 ? 'rgba(255, 246, 214, 0.94)' : 'rgba(255, 228, 196, 0.86)';
  const underColor = layer === 0
    ? 'rgba(130, 96, 132, 0.52)'
    : 'rgba(176, 112, 120, 0.58)';

  ctx.save();
  // Soft lavender/rose underside
  ctx.fillStyle = underColor;
  ctx.beginPath();
  for (let i = 0; i < puffs; i++) {
    const t = puffs === 1 ? 0 : i / (puffs - 1) - 0.5;
    const px = cx + t * w * 0.74;
    const py = cy + h * 0.14 + Math.abs(t) * h * 0.12;
    const rx = (w / puffs) * (0.68 + (1 - Math.abs(t)) * 0.35);
    const ry = h * (0.44 + (1 - Math.abs(t)) * 0.25);
    ctx.moveTo(px + rx, py);
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Golden sunlit upper puffs
  ctx.fillStyle = topColor;
  ctx.beginPath();
  for (let i = 0; i < puffs; i++) {
    const t = puffs === 1 ? 0 : i / (puffs - 1) - 0.5;
    const px = cx + t * w * 0.72;
    const py = cy - h * 0.05 + Math.abs(t) * h * 0.16;
    const rx = (w / puffs) * (0.64 + (1 - Math.abs(t)) * 0.32);
    const ry = h * (0.42 + (1 - Math.abs(t)) * 0.32);
    ctx.moveTo(px + rx, py);
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

function drawMountainRange(ctx, cam, mountains, horizonY, which) {
  const isFar = which === 'far';
  const heightScale = isFar ? 195 : 118;
  const fillCol = isFar ? PALETTE.mountainFar : PALETTE.mountainMid;

  const pts = [];
  for (const m of mountains) {
    const diff = angleDiffDeg(cam.headingDeg, m.deg);
    if (Math.abs(diff) > 74) continue;
    const sx = CENTER_X + Math.tan(degToRad(diff)) * FOV * 0.96;
    const h = (isFar ? m.far : m.mid) * heightScale;
    pts.push({ diff, sx, sy: horizonY - h + 4, h, snow: isFar && m.snow });
  }
  if (pts.length < 2) return;
  pts.sort((a, b) => a.diff - b.diff);

  // Mountain body silhouette
  ctx.fillStyle = fillCol;
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, horizonY + 8);
  for (const p of pts) ctx.lineTo(p.sx, p.sy);
  ctx.lineTo(pts[pts.length - 1].sx, horizonY + 8);
  ctx.closePath();
  ctx.fill();

  // Golden sunlit rim & snow caps on far peaks
  if (isFar) {
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      if (!p.snow || p.h < 90) continue;
      const prev = pts[i - 1];
      const next = pts[i + 1];
      if (p.sy <= prev.sy && p.sy <= next.sy) {
        ctx.fillStyle = PALETTE.snowLit;
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy);
        ctx.lineTo((p.sx + prev.sx) * 0.5, (p.sy + prev.sy) * 0.5 + 8);
        ctx.lineTo(p.sx - 2, p.sy + 32);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PALETTE.snowShade;
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy);
        ctx.lineTo((p.sx + next.sx) * 0.5, (p.sy + next.sy) * 0.5 + 10);
        ctx.lineTo(p.sx - 2, p.sy + 32);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else {
    // Warm golden ridge highlight on mid-range hills
    ctx.strokeStyle = 'rgba(255, 196, 118, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (const p of pts) ctx.lineTo(p.sx, p.sy);
    ctx.stroke();
  }
}

export function drawSeaGlitterOverlay(ctx, cam, horizonY, elapsed) {
  const sunDiffDeg = angleDiffDeg(cam.headingDeg, SUN.azimuthDeg);
  if (Math.abs(sunDiffDeg) > 76) return;
  const sunX = CENTER_X + Math.tan(degToRad(sunDiffDeg)) * FOV * 0.92;

  ctx.save();
  ctx.translate(CENTER_X, CENTER_Y);
  ctx.rotate(cam.roll);
  ctx.translate(-CENTER_X, -CENTER_Y);

  // Shimmering vertical sparkle ribbon on water surface
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    const distY = horizonY + 8 + t * t * 320;
    const shimmer = Math.sin(elapsed * 3.8 + i * 2.1) * 14;
    const halfW = 14 + t * 140;
    const alpha = (1 - t * 0.55) * (0.28 + 0.16 * Math.sin(elapsed * 4.5 + i));
    ctx.fillStyle = `rgba(255, 232, 152, ${alpha})`;
    ctx.fillRect(sunX - halfW + shimmer * 0.4, distY, halfW * 2, 2.5 + t * 4);
  }
  ctx.restore();
}
