// Pseudo-3D chase-view camera projection and golden-hour terrain renderer:
// sea + surf + sun glitter, patchwork fields, winding river, roads, home runway + windsock,
// pine forests, villages with lit windows, lighthouse with rotating beam, beacons, and glowing rings.

import {
  CAM_BACK_FT,
  CAM_PITCH_BIAS,
  CAM_PITCH_FOLLOW,
  CAM_ROLL_FOLLOW,
  CAM_UP_FT,
  CENTER_X,
  CENTER_Y,
  FOV,
  HEIGHT,
  PALETTE,
  SUN,
  WIDTH,
} from './config.js';
import { angleDiffDeg, clamp, degToRad } from './random.js';

const NEAR_DEPTH = 38;
const MAX_DRAW_DIST = 26000;

export function makeCamera(state, lag = { pitch: 0, roll: 0, shakeX: 0, shakeY: 0 }) {
  const hRad = degToRad(state.headingDeg);
  const sinH = Math.sin(hRad);
  const cosH = Math.cos(hRad);

  const pitch = degToRad(state.pitchDeg) * CAM_PITCH_FOLLOW + CAM_PITCH_BIAS + lag.pitch;
  const roll = -degToRad(state.bankDeg) * CAM_ROLL_FOLLOW + lag.roll;

  return {
    x: state.x - sinH * CAM_BACK_FT,
    y: state.y - cosH * CAM_BACK_FT,
    alt: Math.max(22, state.alt + CAM_UP_FT),
    headingDeg: state.headingDeg,
    sinH,
    cosH,
    pitch,
    sinP: Math.sin(pitch),
    cosP: Math.cos(pitch),
    roll,
    sinR: Math.sin(roll),
    cosR: Math.cos(roll),
    shakeX: lag.shakeX || 0,
    shakeY: lag.shakeY || 0,
    fov: FOV,
  };
}

// Transform world point (wx, wy, wAlt) into camera-aligned space before perspective divide.
function toCamSpace(cam, wx, wy, wAlt) {
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const dz = wAlt - cam.alt;
  const fwd = dx * cam.sinH + dy * cam.cosH;
  const lat = dx * cam.cosH - dy * cam.sinH;
  const depth = fwd * cam.cosP + dz * cam.sinP;
  const up = -fwd * cam.sinP + dz * cam.cosP;
  return { depth, lat, up };
}

function camSpaceToScreen(cam, c) {
  const inv = cam.fov / c.depth;
  const sx0 = c.lat * inv;
  const sy0 = -c.up * inv;
  return {
    x: CENTER_X + sx0 * cam.cosR - sy0 * cam.sinR + cam.shakeX,
    y: CENTER_Y + sx0 * cam.sinR + sy0 * cam.cosR + cam.shakeY,
    scale: inv,
    depth: c.depth,
  };
}

export function projectWorld(cam, wx, wy, wAlt = 0) {
  const c = toCamSpace(cam, wx, wy, wAlt);
  if (c.depth < NEAR_DEPTH) return null;
  return camSpaceToScreen(cam, c);
}

// Clip a convex/arbitrary polygon against depth >= NEAR_DEPTH in camera space.
function clipPolyNear(camPts) {
  const out = [];
  const n = camPts.length;
  if (n < 3) return out;
  for (let i = 0; i < n; i++) {
    const a = camPts[i];
    const b = camPts[(i + 1) % n];
    const aIn = a.depth >= NEAR_DEPTH;
    const bIn = b.depth >= NEAR_DEPTH;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const t = (NEAR_DEPTH - a.depth) / (b.depth - a.depth);
      out.push({
        depth: NEAR_DEPTH,
        lat: a.lat + (b.lat - a.lat) * t,
        up: a.up + (b.up - a.up) * t,
      });
    } else if (!aIn && bIn) {
      const t = (NEAR_DEPTH - a.depth) / (b.depth - a.depth);
      out.push({
        depth: NEAR_DEPTH,
        lat: a.lat + (b.lat - a.lat) * t,
        up: a.up + (b.up - a.up) * t,
      });
      out.push(b);
    }
  }
  return out;
}

function drawWorldPoly(ctx, cam, worldPts, fillStyle, strokeStyle = null, lineWidth = 1) {
  const camPts = [];
  let anyNear = false;
  for (const p of worldPts) {
    const c = toCamSpace(cam, p.x, p.y, p.alt || 0);
    if (c.depth >= NEAR_DEPTH && c.depth < MAX_DRAW_DIST) anyNear = true;
    camPts.push(c);
  }
  if (!anyNear) return false;
  const clipped = clipPolyNear(camPts);
  if (clipped.length < 3) return false;

  ctx.beginPath();
  for (let i = 0; i < clipped.length; i++) {
    const sp = camSpaceToScreen(cam, clipped[i]);
    if (i === 0) ctx.moveTo(sp.x, sp.y);
    else ctx.lineTo(sp.x, sp.y);
  }
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  return true;
}

function drawWorldRibbon(ctx, cam, pts, halfWidthMul, fillStyle, alt = 0) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const wa = (a.width || 120) * 0.5 * halfWidthMul;
    const wb = (b.width || 120) * 0.5 * halfWidthMul;
    const quad = [
      { x: a.x - nx * wa, y: a.y - ny * wa, alt },
      { x: a.x + nx * wa, y: a.y + ny * wa, alt },
      { x: b.x + nx * wb, y: b.y + ny * wb, alt },
      { x: b.x - nx * wb, y: b.y - ny * wb, alt },
    ];
    drawWorldPoly(ctx, cam, quad, fillStyle);
  }
}

export function renderTerrain(ctx, cam, world, mission, flightState, elapsed) {
  // 1. Patchwork valley fields (draw before coast sea so coast cuts cleanly on West side)
  for (const f of world.fields) {
    if (Math.hypot(f.x - cam.x, f.y - cam.y) > 15000) continue;
    const hw = f.w * 0.5;
    const hh = f.h * 0.5;
    const quad = [
      { x: f.x - hw, y: f.y - hh },
      { x: f.x + hw, y: f.y - hh },
      { x: f.x + hw, y: f.y + hh },
      { x: f.x - hw, y: f.y + hh },
    ];
    if (drawWorldPoly(ctx, cam, quad, f.color, 'rgba(34, 58, 28, 0.36)', 1.2)) {
      // Subtle crop stripe accent across the field for unmistakable farmland texture
      if (Math.hypot(f.x - cam.x, f.y - cam.y) < 7500) {
        const stripe = f.stripeAngle === 0
          ? [
              { x: f.x - hw * 0.85, y: f.y - hh * 0.32 },
              { x: f.x + hw * 0.85, y: f.y - hh * 0.32 },
              { x: f.x + hw * 0.85, y: f.y + hh * 0.08 },
              { x: f.x - hw * 0.85, y: f.y + hh * 0.08 },
            ]
          : [
              { x: f.x - hw * 0.3, y: f.y - hh * 0.85 },
              { x: f.x + hw * 0.14, y: f.y - hh * 0.85 },
              { x: f.x + hw * 0.14, y: f.y + hh * 0.85 },
              { x: f.x - hw * 0.3, y: f.y + hh * 0.85 },
            ];
        drawWorldPoly(ctx, cam, stripe, 'rgba(255, 232, 160, 0.14)');
      }
    }
  }

  // 2. Western sea + sandy shore + foaming surf line
  drawSeaAndCoast(ctx, cam, world.coast, elapsed);

  // 3. Winding river & estuary bay
  drawWorldRibbon(ctx, cam, world.river, 1.28, PALETTE.sand);
  drawWorldRibbon(ctx, cam, world.river, 1.0, PALETTE.riverDeep);
  drawWorldRibbon(ctx, cam, world.river, 0.42, PALETTE.riverEdge);
  drawWorldRibbon(ctx, cam, world.estuary, 1.18, PALETTE.seaShallow);
  drawWorldRibbon(ctx, cam, world.estuary, 0.72, PALETTE.riverDeep);

  // 4. Country roads
  for (const r of world.roads) {
    const segPts = r.map((p) => ({ x: p.x, y: p.y, width: 66 }));
    drawWorldRibbon(ctx, cam, segPts, 1.26, PALETTE.roadEdge);
    drawWorldRibbon(ctx, cam, segPts, 0.84, PALETTE.road);
  }

  // 5. Home Runway (with threshold marks, centreline dashes, edge lights, windsock)
  drawRunway(ctx, cam, world.runway, flightState, elapsed);

  // 6. Village drop-zone ground markers (highlighted during Sortie 2: Mail Drop)
  if (mission && mission.def.id === 2) {
    drawDropZones(ctx, cam, mission.targets, elapsed);
  }

  // 7. Build depth-sorted drawables for pines, villages, lighthouse, beacons, parcels, and rings
  const items = [];

  for (const t of world.pines) {
    const d = Math.hypot(t.x - cam.x, t.y - cam.y);
    if (d > 10500 || d < 40) continue;
    items.push({ depth: d, kind: 'pine', data: t });
  }

  for (const v of world.villages) {
    const dv = Math.hypot(v.x - cam.x, v.y - cam.y);
    if (dv > 13000) continue;
    for (const h of v.houses) {
      const d = Math.hypot(h.x - cam.x, h.y - cam.y);
      if (d < 40) continue;
      items.push({ depth: d, kind: 'house', data: h });
    }
  }

  // Lighthouse & keeper house
  items.push({
    depth: Math.hypot(world.lighthouse.x - cam.x, world.lighthouse.y - cam.y),
    kind: 'lighthouse',
    data: world.lighthouse,
  });
  items.push({
    depth: Math.hypot(world.lighthouse.keeperX - cam.x, world.lighthouse.keeperY - cam.y),
    kind: 'house',
    data: { x: world.lighthouse.keeperX, y: world.lighthouse.keeperY, w: 96, d: 68, h: 46, roof: PALETTE.roofRed, isTower: false, litPhase: 1.2 },
  });

  // Offshore reef beacons
  for (const b of world.beacons) {
    const d = Math.hypot(b.x - cam.x, b.y - cam.y);
    if (d < 14000) items.push({ depth: d, kind: 'beacon', data: b });
  }

  // Target rings / checkpoint gates
  if (mission) {
    if (mission.def.id === 1 || mission.def.id === 3 || mission.def.id === 4) {
      for (let i = 0; i < mission.targets.length; i++) {
        const ring = mission.targets[i];
        const isNext = i === mission.nextIndex && !ring.done;
        if (ring.done && Math.hypot(ring.x - cam.x, ring.y - cam.y) > 4500) continue;
        items.push({
          depth: Math.hypot(ring.x - cam.x, ring.y - cam.y),
          kind: 'ring',
          data: ring,
          isNext,
        });
      }
    }
    // Falling mail parcels
    for (const p of mission.activeParcels) {
      items.push({
        depth: Math.hypot(p.x - cam.x, p.y - cam.y),
        kind: 'parcel',
        data: p,
      });
    }
  }

  // Windsock pole next to runway threshold
  items.push({
    depth: Math.hypot(world.runway.x + 215 - cam.x, world.runway.thresholdY + 340 - cam.y),
    kind: 'windsock',
    data: { x: world.runway.x + 215, y: world.runway.thresholdY + 340 },
  });

  items.sort((a, b) => b.depth - a.depth);

  for (const it of items) {
    if (it.kind === 'pine') drawPine(ctx, cam, it.data);
    else if (it.kind === 'house') drawHouse(ctx, cam, it.data, elapsed);
    else if (it.kind === 'lighthouse') drawLighthouse(ctx, cam, it.data, elapsed);
    else if (it.kind === 'beacon') drawBeacon(ctx, cam, it.data, elapsed);
    else if (it.kind === 'ring') drawTargetRing(ctx, cam, it.data, it.isNext, elapsed);
    else if (it.kind === 'parcel') drawParcel(ctx, cam, it.data);
    else if (it.kind === 'windsock') drawWindsock(ctx, cam, it.data, flightState, elapsed);
  }
}

function drawSeaAndCoast(ctx, cam, coast, elapsed) {
  const seaEdgeFar = -32000;
  for (let i = 0; i < coast.length - 1; i++) {
    const a = coast[i];
    const b = coast[i + 1];
    // Deep western sea slab
    const seaQuad = [
      { x: seaEdgeFar, y: a.y },
      { x: a.x, y: a.y },
      { x: b.x, y: b.y },
      { x: seaEdgeFar, y: b.y },
    ];
    drawWorldPoly(ctx, cam, seaQuad, PALETTE.seaMid);

    // Shallow turquoise water band along shore
    const shallowQuad = [
      { x: a.x - 420, y: a.y },
      { x: a.x + 15, y: a.y },
      { x: b.x + 15, y: b.y },
      { x: b.x - 420, y: b.y },
    ];
    drawWorldPoly(ctx, cam, shallowQuad, PALETTE.seaShallow);

    // Sandy beach strip
    const sandQuad = [
      { x: a.x - 20, y: a.y },
      { x: a.x + 155, y: a.y },
      { x: b.x + 155, y: b.y },
      { x: b.x - 20, y: b.y },
    ];
    drawWorldPoly(ctx, cam, sandQuad, PALETTE.sand);

    // Animated white surf line
    const pulse = Math.sin(elapsed * 2.2 + i * 0.7) * 28;
    const foamQuad = [
      { x: a.x - 56 + pulse, y: a.y },
      { x: a.x + 8 + pulse, y: a.y },
      { x: b.x + 8 + pulse, y: b.y },
      { x: b.x - 56 + pulse, y: b.y },
    ];
    drawWorldPoly(ctx, cam, foamQuad, 'rgba(255, 246, 224, 0.78)');
  }

  // Golden sun glitter streaks scattered across the water toward the sun
  const sunDiff = Math.abs(angleDiffDeg(cam.headingDeg, SUN.azimuthDeg));
  if (sunDiff < 78) {
    for (let k = 0; k < 20; k++) {
      const gy = -3000 + k * 780 + ((elapsed * 65) % 780);
      const gx = -5200 - (k % 4) * 1450 + Math.sin(elapsed * 2.6 + k) * 240;
      const shimmerW = 360 + (k % 3) * 190;
      const alpha = 0.24 + 0.14 * Math.sin(elapsed * 4.1 + k * 1.3);
      drawWorldPoly(
        ctx,
        cam,
        [
          { x: gx - shimmerW, y: gy - 55 },
          { x: gx + shimmerW, y: gy - 55 },
          { x: gx + shimmerW * 0.8, y: gy + 55 },
          { x: gx - shimmerW * 0.8, y: gy + 55 },
        ],
        `rgba(255, 232, 148, ${alpha})`
      );
    }
  }
}

function drawRunway(ctx, cam, rw, flightState, elapsed) {
  const hw = rw.widthFt * 0.5;
  const y0 = rw.thresholdY;
  const y1 = rw.farEndY;

  // Cleared turf shoulder apron around runway
  drawWorldPoly(
    ctx,
    cam,
    [
      { x: rw.x - hw - 125, y: y0 - 180 },
      { x: rw.x + hw + 125, y: y0 - 180 },
      { x: rw.x + hw + 125, y: y1 + 180 },
      { x: rw.x - hw - 125, y: y1 + 180 },
    ],
    '#5e8a42',
    'rgba(255, 224, 150, 0.25)',
    1
  );

  // Dark asphalt runway strip
  drawWorldPoly(
    ctx,
    cam,
    [
      { x: rw.x - hw, y: y0 },
      { x: rw.x + hw, y: y0 },
      { x: rw.x + hw, y: y1 },
      { x: rw.x - hw, y: y1 },
    ],
    PALETTE.asphalt,
    PALETTE.asphaltEdge,
    2
  );

  // Side white edge lines
  for (const side of [-1, 1]) {
    const lx = rw.x + side * (hw - 12);
    drawWorldPoly(
      ctx,
      cam,
      [
        { x: lx - 4, y: y0 + 20 },
        { x: lx + 4, y: y0 + 20 },
        { x: lx + 4, y: y1 - 20 },
        { x: lx - 4, y: y1 - 20 },
      ],
      PALETTE.runwayWhite
    );
  }

  // White threshold piano keys (both ends)
  for (const endY of [y0 + 36, y1 - 210]) {
    for (let k = -3; k <= 3; k++) {
      if (k === 0) continue;
      const kx = rw.x + k * 31;
      drawWorldPoly(
        ctx,
        cam,
        [
          { x: kx - 9, y: endY },
          { x: kx + 9, y: endY },
          { x: kx + 9, y: endY + 170 },
          { x: kx - 9, y: endY + 170 },
        ],
        PALETTE.runwayWhite
      );
    }
  }

  // Touchdown aiming point bars (two big crisp white rectangles)
  for (const side of [-1, 1]) {
    drawWorldPoly(
      ctx,
      cam,
      [
        { x: rw.x + side * 66 - 18, y: y0 + 520 },
        { x: rw.x + side * 66 + 18, y: y0 + 520 },
        { x: rw.x + side * 66 + 18, y: y0 + 780 },
        { x: rw.x + side * 66 - 18, y: y0 + 780 },
      ],
      PALETTE.runwayWhite
    );
  }

  // Dashed centreline
  for (let cy = y0 + 260; cy < y1 - 260; cy += 210) {
    drawWorldPoly(
      ctx,
      cam,
      [
        { x: rw.x - 6, y: cy },
        { x: rw.x + 6, y: cy },
        { x: rw.x + 6, y: cy + 120 },
        { x: rw.x - 6, y: cy + 120 },
      ],
      PALETTE.runwayWhite
    );
  }

  // Threshold green light bar + amber/white edge lights
  for (let ex = -hw + 20; ex <= hw - 20; ex += 48) {
    const pt = projectWorld(cam, rw.x + ex, y0 - 8, 5);
    if (pt) {
      drawLightDot(ctx, pt.x, pt.y, clamp(pt.scale * 16, 2.5, 9), PALETTE.runwayGreen);
    }
  }
  for (let ey = y0; ey <= y1; ey += 260) {
    const isEnd = ey > y1 - 600;
    const col = isEnd ? PALETTE.runwayAmber : PALETTE.runwayWhite;
    for (const side of [-1, 1]) {
      const pt = projectWorld(cam, rw.x + side * (hw + 14), ey, 6);
      if (pt) {
        drawLightDot(ctx, pt.x, pt.y, clamp(pt.scale * 14, 2, 7.5), col);
      }
    }
  }

  // Sequential approach "rabbit" strobes leading into the threshold
  const activeStep = Math.floor(elapsed * 8) % 6;
  for (let s = 0; s < 6; s++) {
    const ay = y0 - 150 - s * 175;
    const pt = projectWorld(cam, rw.x, ay, 8);
    if (pt) {
      const lit = s === 5 - activeStep;
      drawLightDot(
        ctx,
        pt.x,
        pt.y,
        clamp(pt.scale * (lit ? 26 : 12), 2.5, lit ? 12 : 6),
        lit ? '#ffffff' : PALETTE.runwayAmber
      );
    }
  }

  // Subtle painted "36" label on the threshold
  const numPt = projectWorld(cam, rw.x, y0 + 340, 2);
  if (numPt && numPt.scale > 0.25) {
    ctx.save();
    ctx.translate(numPt.x, numPt.y);
    ctx.rotate(cam.roll);
    ctx.scale(clamp(numPt.scale * 0.9, 0.2, 2.1), clamp(numPt.scale * 0.45, 0.14, 1.0));
    ctx.font = '900 44px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(250, 246, 236, 0.92)';
    ctx.fillText('36', 0, 0);
    ctx.restore();
  }

  // PAPI visual glideslope indicator lights on left of threshold
  const distFt = Math.max(1, y0 - flightState.y);
  const idealAlt = Math.tan(degToRad(rw.glideSlopeDeg)) * distFt + 22;
  const slopeDiff = flightState.alt - idealAlt;
  const redCount = slopeDiff < -90 ? 4 : slopeDiff < -35 ? 3 : slopeDiff < 35 ? 2 : slopeDiff < 95 ? 1 : 0;
  for (let i = 0; i < 4; i++) {
    const px = rw.x - hw - 44 - i * 30;
    const pt = projectWorld(cam, px, y0 + 500, 10);
    if (pt) {
      drawLightDot(
        ctx,
        pt.x,
        pt.y,
        clamp(pt.scale * 16, 3, 9),
        i < redCount ? PALETTE.runwayRed : '#fffbe6'
      );
    }
  }
}

function drawLightDot(ctx, x, y, r, color) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0.5, x, y, r * 2.2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.38, color);
  g.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPine(ctx, cam, tree) {
  const base = projectWorld(cam, tree.x, tree.y, 0);
  if (!base || base.x < -120 || base.x > WIDTH + 120) return;
  const s = base.scale;
  const h = tree.h * s;
  const r = tree.r * s;
  if (h < 3) return;

  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(cam.roll);

  // Soft ground shadow east of pine
  ctx.fillStyle = 'rgba(18, 32, 18, 0.28)';
  ctx.beginPath();
  ctx.ellipse(r * 0.45, 0, r * 0.9, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#4e3524';
  ctx.fillRect(-r * 0.14, -h * 0.22, r * 0.28, h * 0.24);

  // Two stacked triangular boughs (sunlit left side from western sun!)
  ctx.fillStyle = tree.shade > 0.5 ? PALETTE.pineDark : PALETTE.pineMid;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.78);
  ctx.lineTo(-r, -h * 0.16);
  ctx.lineTo(r, -h * 0.16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.pineMid;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(-r * 0.78, -h * 0.45);
  ctx.lineTo(r * 0.78, -h * 0.45);
  ctx.closePath();
  ctx.fill();

  // Golden western sun rim highlight
  ctx.fillStyle = PALETTE.pineLit;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(-r * 0.78, -h * 0.45);
  ctx.lineTo(-r * 0.08, -h * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHouse(ctx, cam, h, elapsed) {
  const base = projectWorld(cam, h.x, h.y, 0);
  if (!base || base.x < -140 || base.x > WIDTH + 140) return;
  const s = base.scale;
  const w = h.w * s;
  const ht = h.h * s;
  if (ht < 3) return;

  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(cam.roll);

  // Shadow
  ctx.fillStyle = 'rgba(20, 22, 18, 0.28)';
  ctx.fillRect(-w * 0.3, -2, w * 1.1, w * 0.28);

  // Cream front facade
  ctx.fillStyle = PALETTE.wallCream;
  ctx.fillRect(-w * 0.5, -ht, w * 0.72, ht);
  // Shaded right side wall
  ctx.fillStyle = PALETTE.wallShade;
  ctx.fillRect(w * 0.22, -ht, w * 0.32, ht);

  // Pitched roof or steeple
  ctx.fillStyle = h.roof;
  ctx.beginPath();
  if (h.isTower) {
    ctx.moveTo(-w * 0.02, -ht - ht * 0.55);
    ctx.lineTo(-w * 0.58, -ht);
    ctx.lineTo(w * 0.6, -ht);
  } else {
    ctx.moveTo(-w * 0.05, -ht - ht * 0.52);
    ctx.lineTo(-w * 0.58, -ht + 2);
    ctx.lineTo(w * 0.6, -ht + 2);
  }
  ctx.closePath();
  ctx.fill();

  // Warm glowing golden-hour cottage windows
  if (w > 6) {
    const flicker = 0.85 + 0.15 * Math.sin(elapsed * 2.5 + (h.litPhase || 0));
    ctx.fillStyle = `rgba(255, 206, 86, ${flicker})`;
    const ww = Math.max(2, w * 0.18);
    const wh = Math.max(2, ht * 0.26);
    ctx.fillRect(-w * 0.36, -ht * 0.68, ww, wh);
    ctx.fillRect(-w * 0.06, -ht * 0.68, ww, wh);
    if (h.isTower && w > 10) {
      ctx.fillRect(-w * 0.18, -ht * 0.9, ww * 0.9, wh * 1.1);
    }
  }
  ctx.restore();
}

function drawLighthouse(ctx, cam, lh, elapsed) {
  const base = projectWorld(cam, lh.x, lh.y, 0);
  if (!base || base.x < -220 || base.x > WIDTH + 220) return;
  const s = base.scale;
  const h = lh.height * s;
  const rBase = lh.baseRadius * s;
  const rTop = rBase * 0.62;
  if (h < 6) return;

  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(cam.roll);

  // Rocky headland mound beneath tower
  ctx.fillStyle = PALETTE.cliff;
  ctx.beginPath();
  ctx.ellipse(0, rBase * 0.2, rBase * 2.1, rBase * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotating golden lighthouse beam cone
  const beamAngle = elapsed * 0.85;
  const beamDir = Math.cos(beamAngle);
  const beamLen = Math.max(80, h * 3.8);
  const lanternY = -h * 0.92;
  const beamGrad = ctx.createLinearGradient(0, lanternY, beamDir * beamLen, lanternY - h * 0.18);
  beamGrad.addColorStop(0, 'rgba(255, 244, 175, 0.76)');
  beamGrad.addColorStop(0.55, 'rgba(255, 224, 128, 0.24)');
  beamGrad.addColorStop(1, 'rgba(255, 214, 110, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(0, lanternY);
  ctx.lineTo(beamDir * beamLen, lanternY - h * 0.56);
  ctx.lineTo(beamDir * beamLen, lanternY + h * 0.34);
  ctx.closePath();
  ctx.fill();

  // Red & white striped tapered tower body (5 bands)
  for (let i = 0; i < 5; i++) {
    const t0 = i / 5;
    const t1 = (i + 1) / 5;
    const y0 = -t0 * h * 0.86;
    const y1 = -t1 * h * 0.86;
    const w0 = rBase + (rTop - rBase) * t0;
    const w1 = rBase + (rTop - rBase) * t1;
    ctx.fillStyle = i % 2 === 0 ? PALETTE.lighthouseWhite : PALETTE.lighthouseRed;
    ctx.beginPath();
    ctx.moveTo(-w0, y0);
    ctx.lineTo(w0, y0);
    ctx.lineTo(w1, y1);
    ctx.lineTo(-w1, y1);
    ctx.closePath();
    ctx.fill();
  }

  // Lantern gallery balcony + glowing glass + crimson dome
  ctx.fillStyle = '#262b36';
  ctx.fillRect(-rTop * 1.25, -h * 0.89, rTop * 2.5, Math.max(2, h * 0.04));
  ctx.fillStyle = '#fff5bd';
  ctx.fillRect(-rTop * 0.75, -h * 0.99, rTop * 1.5, Math.max(4, h * 0.1));
  ctx.fillStyle = PALETTE.lighthouseRed;
  ctx.beginPath();
  ctx.arc(0, -h * 0.99, rTop * 0.92, Math.PI, 0);
  ctx.fill();

  // Intense lantern flash star
  drawLightDot(ctx, 0, lanternY - h * 0.02, clamp(rTop * 1.6, 4, 24), '#ffe875');
  ctx.restore();
}

function drawBeacon(ctx, cam, b, elapsed) {
  const base = projectWorld(cam, b.x, b.y, 0);
  if (!base || base.x < -160 || base.x > WIDTH + 160) return;
  const s = base.scale;
  const h = 155 * s;
  const r = 34 * s;
  if (h < 5) return;

  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(cam.roll);
  ctx.fillStyle = '#c83e31';
  ctx.fillRect(-r * 0.9, -r * 0.4, r * 1.8, r * 0.6);
  ctx.strokeStyle = '#f2ede0';
  ctx.lineWidth = Math.max(1.5, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, -r * 0.4);
  ctx.lineTo(0, -h);
  ctx.lineTo(r * 0.55, -r * 0.4);
  ctx.stroke();

  const pulse = 0.7 + 0.3 * Math.sin(elapsed * 5.2);
  drawLightDot(ctx, 0, -h, clamp(r * 0.9 * pulse, 4, 20), PALETTE.beaconCyan);
  ctx.restore();
}

function drawWindsock(ctx, cam, pos, flightState, elapsed) {
  const base = projectWorld(cam, pos.x, pos.y, 0);
  if (!base || base.scale < 0.08) return;
  const s = base.scale;
  const h = 76 * s;
  if (h < 8) return;

  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(cam.roll);
  ctx.strokeStyle = '#e8ecf2';
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -h);
  ctx.stroke();

  // Sock tilts away from wind & flutters more in gusts
  const relWind = angleDiffDeg(cam.headingDeg, flightState.windDirDeg + 180);
  const side = Math.sin(degToRad(relWind)) >= 0 ? 1 : -1;
  const strength = clamp((flightState.windKt + flightState.gustKt) / 18, 0.25, 1.25);
  const flutter = Math.sin(elapsed * 12) * 3.5 * s * strength;
  const len = 46 * s * Math.min(1.15, 0.5 + strength * 0.55);
  const droop = (1 - Math.min(1, strength)) * 18 * s;

  for (let i = 0; i < 4; i++) {
    const t0 = i / 4;
    const t1 = (i + 1) / 4;
    const x0 = side * t0 * len;
    const x1 = side * t1 * len;
    const y0 = -h + t0 * droop + flutter * t0;
    const y1 = -h + t1 * droop + flutter * t1;
    const w0 = (11 - i * 2) * s;
    const w1 = (9 - i * 2) * s;
    ctx.fillStyle = i % 2 === 0 ? '#ff4e33' : '#fff8ec';
    ctx.beginPath();
    ctx.moveTo(x0, y0 - w0 * 0.5);
    ctx.lineTo(x1, y1 - w1 * 0.5);
    ctx.lineTo(x1, y1 + w1 * 0.5);
    ctx.lineTo(x0, y0 + w0 * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawDropZones(ctx, cam, targets, elapsed) {
  for (const v of targets) {
    const pulse = 1 + 0.14 * Math.sin(elapsed * 4.2 + v.index);
    const col = v.done ? 'rgba(78, 240, 154, 0.52)' : 'rgba(255, 108, 60, 0.56)';
    const rim = v.done ? PALETTE.ringDone : PALETTE.ringGold;
    const pts = [];
    const r = v.radius * pulse;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pts.push({ x: v.x + Math.cos(a) * r, y: v.y + Math.sin(a) * r, alt: 3 });
    }
    drawWorldPoly(ctx, cam, pts, col, rim, 4);

    // Tall vertical floating beacon beam over active drop villages
    if (!v.done) {
      const pTop = projectWorld(cam, v.x, v.y, 440);
      const pBot = projectWorld(cam, v.x, v.y, 0);
      if (pTop && pBot) {
        ctx.save();
        const beamG = ctx.createLinearGradient(pTop.x, pTop.y, pBot.x, pBot.y);
        beamG.addColorStop(0, 'rgba(255, 210, 96, 0)');
        beamG.addColorStop(1, 'rgba(255, 118, 62, 0.55)');
        ctx.strokeStyle = beamG;
        ctx.lineWidth = clamp(pBot.scale * 36, 4, 26);
        ctx.beginPath();
        ctx.moveTo(pTop.x, pTop.y);
        ctx.lineTo(pBot.x, pBot.y);
        ctx.stroke();

        ctx.translate(pTop.x, pTop.y - 16);
        ctx.font = '800 18px "Trebuchet MS", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = PALETTE.hudAmber;
        ctx.strokeStyle = 'rgba(10, 14, 28, 0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(`DROP: ${v.name}`, 0, 0);
        ctx.fillText(`DROP: ${v.name}`, 0, 0);
        ctx.restore();
      }
    }
  }
}

function drawTargetRing(ctx, cam, ring, isNext, elapsed) {
  const c = projectWorld(cam, ring.x, ring.y, ring.alt);
  if (!c || c.x < -360 || c.x > WIDTH + 360 || c.y < -360 || c.y > HEIGHT + 360) return;

  const rPx = clamp(ring.radius * c.scale, 10, 310);
  // Subtle perspective flattening based on angle to ring normal
  const faceErr = angleDiffDeg(cam.headingDeg, ring.headingDeg);
  const rxFactor = clamp(Math.abs(Math.cos(degToRad(faceErr))), 0.36, 1.0);
  const pulse = isNext ? 1 + 0.045 * Math.sin(elapsed * 5.2) : 1;
  const rx = rPx * rxFactor * pulse;
  const ry = rPx * pulse;
  const thick = clamp(rPx * 0.16, 4, 28);

  const mainCol = ring.done ? PALETTE.ringDone : isNext ? PALETTE.ringGold : 'rgba(255, 214, 118, 0.55)';
  const glowCol = ring.done ? 'rgba(75, 232, 168, 0.35)' : isNext ? 'rgba(255, 130, 42, 0.65)' : 'rgba(255, 180, 72, 0.22)';

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(cam.roll);

  // Soft translucent golden portal fill inside active ring
  if (isNext) {
    const portal = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, ry);
    portal.addColorStop(0, 'rgba(255, 240, 175, 0.16)');
    portal.addColorStop(0.85, 'rgba(255, 172, 62, 0.08)');
    portal.addColorStop(1, 'rgba(255, 120, 40, 0.30)');
    ctx.fillStyle = portal;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer glowing torus aura
  ctx.strokeStyle = glowCol;
  ctx.lineWidth = thick * 2.15;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Dark contrast bevel rim
  ctx.strokeStyle = 'rgba(42, 22, 8, 0.55)';
  ctx.lineWidth = thick * 1.18;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Main solid torus ring
  ctx.strokeStyle = mainCol;
  ctx.lineWidth = thick;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Specular hot inner highlight arc (gives genuine 3D tube feel!)
  ctx.strokeStyle = ring.done ? '#d9ffef' : PALETTE.ringHot;
  ctx.lineWidth = Math.max(2, thick * 0.32);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.985, ry * 0.985, 0, -Math.PI * 0.88, Math.PI * 0.12);
  ctx.stroke();

  // Cardinal tick chevrons on the active target ring
  if (isNext && rPx > 28) {
    ctx.fillStyle = PALETTE.ringHot;
    for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
      const tx = Math.cos(ang) * rx;
      const ty = Math.sin(ang) * ry;
      ctx.beginPath();
      ctx.arc(tx, ty, thick * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp bold number inside ring
  if (ring.index != null && rPx >= 18) {
    const fontSize = clamp(Math.round(rPx * 0.58), 16, 118);
    ctx.font = `900 ${fontSize}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, fontSize * 0.11);
    ctx.strokeStyle = 'rgba(20, 14, 6, 0.72)';
    const label = ring.done ? '✓' : String(ring.index);
    ctx.strokeText(label, 0, 2);
    ctx.fillStyle = ring.done ? '#d9ffef' : isNext ? '#fff9d6' : 'rgba(255, 240, 195, 0.85)';
    ctx.fillText(label, 0, 2);
  }
  ctx.restore();
}

function drawParcel(ctx, cam, p) {
  const ground = projectWorld(cam, p.x, p.y, 0);
  if (ground) {
    const sr = clamp(24 * ground.scale, 3, 24);
    ctx.fillStyle = 'rgba(18, 22, 16, 0.42)';
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, sr, sr * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const c = projectWorld(cam, p.x, p.y, p.alt);
  if (!c) return;
  const s = clamp(c.scale * 16, 4, 24);

  ctx.save();
  ctx.translate(c.x, c.y);
  // Little white mail parachute canopy
  ctx.fillStyle = '#fff9ee';
  ctx.beginPath();
  ctx.arc(0, -s * 1.15, s * 0.95, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 240, 220, 0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.8, -s * 1.1);
  ctx.lineTo(-s * 0.25, 0);
  ctx.moveTo(s * 0.8, -s * 1.1);
  ctx.lineTo(s * 0.25, 0);
  ctx.stroke();

  // Cream mail parcel box with crimson cross-strap
  ctx.fillStyle = '#f6ebd2';
  ctx.fillRect(-s * 0.48, -s * 0.34, s * 0.96, s * 0.68);
  ctx.fillStyle = '#d63e2e';
  ctx.fillRect(-s * 0.48, -s * 0.08, s * 0.96, s * 0.16);
  ctx.restore();
}

export function renderSpeedLines(ctx, speedKt, elapsed, gustActive) {
  const factor = clamp((speedKt - 92) / 76, 0, 1);
  if (factor <= 0.02 && !gustActive) return;

  ctx.save();
  const count = gustActive ? 22 : Math.round(6 + factor * 16);
  for (let i = 0; i < count; i++) {
    const seed = i * 19.37;
    const angle = ((seed * 3.1) % (Math.PI * 2));
    const phase = ((elapsed * (1.8 + factor * 2.2) + i * 0.37) % 1);
    const r0 = 220 + phase * 490;
    const r1 = r0 + 36 + factor * 92;
    const x0 = CENTER_X + Math.cos(angle) * r0 * 1.18;
    const y0 = CENTER_Y + Math.sin(angle) * r0 * 0.78;
    const x1 = CENTER_X + Math.cos(angle) * r1 * 1.18;
    const y1 = CENTER_Y + Math.sin(angle) * r1 * 0.78;
    const alpha = Math.sin(phase * Math.PI) * (0.14 + factor * 0.24);
    ctx.strokeStyle = gustActive
      ? `rgba(255, 240, 200, ${alpha * 1.15})`
      : `rgba(255, 248, 224, ${alpha})`;
    ctx.lineWidth = gustActive ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}
