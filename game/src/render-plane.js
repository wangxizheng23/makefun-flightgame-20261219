// Detailed hero coastal mail plane (Solstice Post SP-07) rendered from chase view:
// huge wingspan, bank/pitch attitude, aileron/elevator/rudder deflection, spinning prop blur,
// canopy glint, nav lights & strobe, landing gear, exhaust puffs, wingtip trails, and ground shadow.

import { CENTER_X, HEIGHT, PALETTE } from './config.js';
import { clamp, degToRad } from './random.js';
import { projectWorld } from './render-terrain.js';

export function renderPlaneShadow(ctx, cam, state) {
  if (state.alt > 760 || state.crashed) return;
  const pt = projectWorld(cam, state.x, state.y, 0);
  if (!pt) return;
  const altFactor = clamp(1 - state.alt / 760, 0.14, 1);
  const rx = clamp(pt.scale * 42 * (0.65 + altFactor * 0.55), 10, 120);
  const ry = rx * 0.36;

  ctx.save();
  ctx.translate(pt.x, pt.y);
  ctx.rotate(cam.roll + degToRad(state.bankDeg) * 0.35);
  ctx.fillStyle = `rgba(12, 18, 14, ${0.44 * altFactor})`;
  // Fuselage shadow
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.24, ry * 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wing shadow
  ctx.beginPath();
  ctx.ellipse(0, -ry * 0.15, rx, ry * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function renderPlane(ctx, state, elapsed, screenOffset = { x: 0, y: 0 }) {
  if (state.crashed) {
    renderCrashPlume(ctx, CENTER_X + screenOffset.x, HEIGHT - 235 + screenOffset.y, elapsed);
    return;
  }

  const baseX = CENTER_X + screenOffset.x + state.aileron * 14;
  const pitchShift = clamp(-state.pitchDeg * 2.1, -34, 38);
  const stallJitterX = state.stall ? Math.sin(elapsed * 58) * 5 : 0;
  const stallJitterY = state.stall ? Math.cos(elapsed * 47) * 4 : 0;
  const engineVib = state.engineOut ? 0 : Math.sin(elapsed * 52) * (0.45 + state.throttle * 0.8);
  const baseY = HEIGHT - 228 + screenOffset.y + pitchShift + stallJitterY + engineVib;

  const bankVisual = degToRad(state.bankDeg) * 0.68;
  const pitchScaleY = clamp(1 - state.pitchDeg * 0.011, 0.78, 1.24);
  const gearDrop = state.gearDown ? 1 : 0.72; // Bush courier has fixed gear; drops struts lower on approach
  const propSpeed = state.engineOut ? 0.35 : 0.55 + state.throttle * 1.3;

  ctx.save();
  ctx.translate(baseX + stallJitterX, baseY);
  ctx.rotate(bankVisual);
  ctx.scale(1.06, 1.06 * pitchScaleY);

  // Subtle wingtip vortex ribbons at high airspeed or steep bank
  const vortexAlpha = clamp(
    Math.max((state.speedKt - 110) / 80, Math.abs(state.bankDeg) / 72) * 0.42,
    0,
    0.42
  );
  if (vortexAlpha > 0.06) {
    for (const side of [-1, 1]) {
      const vg = ctx.createLinearGradient(side * 176, -12, side * 198, 92);
      vg.addColorStop(0, `rgba(255, 250, 238, ${vortexAlpha})`);
      vg.addColorStop(1, 'rgba(255, 240, 210, 0)');
      ctx.strokeStyle = vg;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(side * 174, -10);
      ctx.quadraticCurveTo(side * 184, 34, side * 198, 96);
      ctx.stroke();
    }
  }

  // --- Spinning propeller disc peeking behind fuselage nose / cheeks ---
  const propR = 46;
  ctx.save();
  ctx.translate(0, -14);
  const propGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, propR);
  propGrad.addColorStop(0, 'rgba(255, 248, 224, 0.14)');
  propGrad.addColorStop(0.75, 'rgba(215, 224, 240, 0.24)');
  propGrad.addColorStop(1, 'rgba(255, 232, 168, 0.05)');
  ctx.fillStyle = propGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, propR, propR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated blade blur arcs
  ctx.strokeStyle = `rgba(255, 244, 200, ${0.28 + propSpeed * 0.14})`;
  ctx.lineWidth = 3.5;
  for (let b = 0; b < 2; b++) {
    const a = state.propAngle + b * Math.PI;
    ctx.beginPath();
    ctx.arc(0, 0, propR * 0.86, a, a + 0.62);
    ctx.stroke();
  }
  ctx.restore();

  // --- Exhaust puffs trailing beneath cowling ---
  if (!state.engineOut && state.throttle > 0.25) {
    const puffStrength = (state.throttle - 0.15) * 0.8;
    for (let i = 0; i < 4; i++) {
      const t = ((elapsed * 4.5 + i * 0.25) % 1);
      const px = -14 - t * 22 + Math.sin(elapsed * 14 + i) * 3;
      const py = 16 + t * 44;
      const r = 4 + t * 14 * puffStrength;
      ctx.fillStyle = `rgba(255, 236, 205, ${(1 - t) * 0.28 * puffStrength})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Landing gear (struts + wheel fairings + tires) ---
  const strutY = 48 * gearDrop;
  ctx.strokeStyle = PALETTE.planeNavy;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 16, 14);
    ctx.lineTo(side * 38, strutY);
    ctx.moveTo(side * 10, 22);
    ctx.lineTo(side * 34, strutY - 4);
    ctx.stroke();

    // Rubber tire
    ctx.fillStyle = '#1d222b';
    ctx.beginPath();
    ctx.ellipse(side * 39, strutY + 5, 7, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cream & crimson wheel fairing pant
    ctx.fillStyle = PALETTE.planeCream;
    ctx.beginPath();
    ctx.ellipse(side * 39, strutY, 8.5, 9, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeStripe;
    ctx.fillRect(side * 39 - 7, strutY - 1, 14, 3);
  }
  // Tiny tailwheel
  ctx.fillStyle = '#1d222b';
  ctx.beginPath();
  ctx.arc(0, 34, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // --- Wing brace struts ---
  ctx.strokeStyle = PALETTE.planeShade;
  ctx.lineWidth = 3.5;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 18, 16);
    ctx.lineTo(side * 96, -24);
    ctx.stroke();
  }

  // --- High-wing monoplane main wing (HUGE & unmistakable!) ---
  const wingTipX = 178;
  const wingTopY = -36;
  const wingRootChord = 34;

  // Shaded wing underside slab
  ctx.fillStyle = PALETTE.planeShade;
  ctx.beginPath();
  ctx.moveTo(-wingTipX, wingTopY + 12);
  ctx.lineTo(-22, wingTopY + wingRootChord);
  ctx.lineTo(22, wingTopY + wingRootChord);
  ctx.lineTo(wingTipX, wingTopY + 12);
  ctx.lineTo(wingTipX - 6, wingTopY + 1);
  ctx.lineTo(-wingTipX + 6, wingTopY + 1);
  ctx.closePath();
  ctx.fill();

  // Cream upper wing skin (slight dihedral rise to tips)
  const wingGrad = ctx.createLinearGradient(-wingTipX, wingTopY, wingTipX, wingTopY + 16);
  wingGrad.addColorStop(0.0, '#fff7e4'); // Golden western sun catches port wing!
  wingGrad.addColorStop(0.5, PALETTE.planeCream);
  wingGrad.addColorStop(1.0, '#e2d2b8');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-wingTipX, wingTopY + 6);
  ctx.lineTo(-16, wingTopY - 3);
  ctx.lineTo(16, wingTopY - 3);
  ctx.lineTo(wingTipX, wingTopY + 6);
  ctx.lineTo(wingTipX - 8, wingTopY + 21);
  ctx.lineTo(26, wingTopY + 26);
  ctx.lineTo(-26, wingTopY + 26);
  ctx.lineTo(-wingTipX + 8, wingTopY + 21);
  ctx.closePath();
  ctx.fill();

  // Dark outline for crisp contrast against bright golden horizon
  ctx.strokeStyle = PALETTE.planeNavy;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Crimson postal wing stripes & navy wingtip caps
  for (const side of [-1, 1]) {
    ctx.fillStyle = PALETTE.planeStripe;
    ctx.beginPath();
    ctx.moveTo(side * 116, wingTopY + 2);
    ctx.lineTo(side * 138, wingTopY + 4);
    ctx.lineTo(side * 134, wingTopY + 22);
    ctx.lineTo(side * 112, wingTopY + 23);
    ctx.closePath();
    ctx.fill();

    // Navy outer wingtip fairing
    ctx.fillStyle = PALETTE.planeNavy;
    ctx.beginPath();
    ctx.moveTo(side * 164, wingTopY + 5);
    ctx.lineTo(side * wingTipX, wingTopY + 6);
    ctx.lineTo(side * (wingTipX - 8), wingTopY + 21);
    ctx.lineTo(side * 158, wingTopY + 21);
    ctx.closePath();
    ctx.fill();
  }

  // Animated ailerons (deflect asymmetrically with bank input)
  for (const side of [-1, 1]) {
    const deflect = state.aileron * side * 7;
    ctx.fillStyle = '#e7d7bd';
    ctx.strokeStyle = PALETTE.planeNavy;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(side * 82, wingTopY + 23);
    ctx.lineTo(side * 152, wingTopY + 20);
    ctx.lineTo(side * 149, wingTopY + 26 + deflect);
    ctx.lineTo(side * 82, wingTopY + 29 + deflect);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Registration stencil on starboard wing top ("SP-07")
  ctx.fillStyle = PALETTE.planeNavy;
  ctx.font = '800 10px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SP-07', 74, wingTopY + 14);
  ctx.fillText('POST', -74, wingTopY + 14);

  // --- Fuselage body (behind-above perspective tapering to tail) ---
  // Belly shadow
  ctx.fillStyle = PALETTE.planeNavy;
  ctx.beginPath();
  ctx.ellipse(0, 12, 26, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Optional open mail drop hatch on belly
  if (state.hatchOpen > 0.05) {
    ctx.fillStyle = '#0e131e';
    ctx.fillRect(-10, 22, 20, 12 * state.hatchOpen);
  }

  // Cream upper fuselage spine & cowling
  const bodyGrad = ctx.createLinearGradient(-28, -28, 28, 22);
  bodyGrad.addColorStop(0.0, '#fff7e5');
  bodyGrad.addColorStop(0.55, PALETTE.planeCream);
  bodyGrad.addColorStop(1.0, '#ccb89c');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 4, 25, 29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.planeNavy;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Crimson-gold postal fuselage stripe band wrapping rear fuselage
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.beginPath();
  ctx.ellipse(0, 7, 23, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.planeGold;
  ctx.beginPath();
  ctx.ellipse(0, 4, 18, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rear cockpit greenhouse glass canopy with bright golden glint
  ctx.fillStyle = PALETTE.canopyDark;
  ctx.beginPath();
  ctx.ellipse(0, -18, 17, 13, 0, Math.PI, 0);
  ctx.fill();
  const glassGrad = ctx.createLinearGradient(-12, -30, 8, -16);
  glassGrad.addColorStop(0, PALETTE.canopyTop);
  glassGrad.addColorStop(0.5, 'rgba(130, 198, 240, 0.55)');
  glassGrad.addColorStop(1, 'rgba(22, 42, 70, 0.85)');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.ellipse(-2, -20, 13, 9.5, 0, Math.PI, 0);
  ctx.fill();
  // Specular glint streak
  ctx.strokeStyle = 'rgba(255, 250, 224, 0.88)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-3, -20, 10, Math.PI * 1.15, Math.PI * 1.48);
  ctx.stroke();

  // --- Horizontal stabilizer + animated elevators ---
  const stabY = 8;
  const stabSpan = 68;
  ctx.fillStyle = PALETTE.planeCream;
  ctx.strokeStyle = PALETTE.planeNavy;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-stabSpan, stabY + 2);
  ctx.lineTo(0, stabY - 4);
  ctx.lineTo(stabSpan, stabY + 2);
  ctx.lineTo(stabSpan - 7, stabY + 12);
  ctx.lineTo(-stabSpan + 7, stabY + 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crimson stabilizer tips
  for (const side of [-1, 1]) {
    ctx.fillStyle = PALETTE.planeStripe;
    ctx.fillRect(side > 0 ? stabSpan - 18 : -stabSpan + 6, stabY + 2, 12, 8);
  }

  // Animated elevators
  const elevDeflect = state.elevator * 6.5;
  ctx.fillStyle = '#e5d4ba';
  ctx.strokeStyle = PALETTE.planeNavy;
  ctx.lineWidth = 1.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 8, stabY + 11);
    ctx.lineTo(side * (stabSpan - 8), stabY + 11);
    ctx.lineTo(side * (stabSpan - 10), stabY + 17 + elevDeflect);
    ctx.lineTo(side * 8, stabY + 17 + elevDeflect);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // --- Tall swept vertical tail fin + animated rudder ---
  const rudderShift = state.rudder * 7;
  ctx.fillStyle = PALETTE.planeCream;
  ctx.strokeStyle = PALETTE.planeNavy;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-6, 12);
  ctx.lineTo(-4, -52);
  ctx.quadraticCurveTo(0, -64, 5, -52);
  ctx.lineTo(6, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crimson & gold rudder accent deflecting with bank/turn
  ctx.fillStyle = PALETTE.planeStripe;
  ctx.beginPath();
  ctx.moveTo(-3.5, -48);
  ctx.lineTo(3.5, -48);
  ctx.lineTo(4.5 + rudderShift * 0.65, 8);
  ctx.lineTo(-4.5 + rudderShift * 0.65, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.planeGold;
  ctx.fillRect(-3.5 + rudderShift * 0.2, -32, 7, 5);
  ctx.fillStyle = PALETTE.planeNavy;
  ctx.fillRect(-4 + rudderShift * 0.3, -24, 8, 4);

  // --- Wingtip navigation lights & white strobe ---
  drawNavGlow(ctx, -wingTipX, wingTopY + 12, PALETTE.navRed, 14);
  drawNavGlow(ctx, wingTipX, wingTopY + 12, PALETTE.navGreen, 14);

  const strobePulse = (elapsed * 1.9) % 1;
  if (strobePulse < 0.08) {
    drawNavGlow(ctx, 0, -56, PALETTE.strobeWhite, 18);
    drawNavGlow(ctx, -wingTipX, wingTopY + 12, PALETTE.strobeWhite, 12);
    drawNavGlow(ctx, wingTipX, wingTopY + 12, PALETTE.strobeWhite, 12);
  }

  // Damage flash tint on fuselage rim
  if (state.damageFlash > 0.05) {
    ctx.strokeStyle = `rgba(255, 64, 56, ${state.damageFlash * 0.85})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, -4, 185, 58, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawNavGlow(ctx, x, y, color, r) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.32, color);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function renderCrashPlume(ctx, x, y, elapsed) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 8; i++) {
    const t = ((elapsed * 0.9 + i * 0.14) % 1);
    const px = Math.sin(i * 2.1 + elapsed) * 28 * t;
    const py = -t * 145;
    const r = 18 + t * 44;
    ctx.fillStyle = t < 0.3
      ? `rgba(255, 168, 52, ${(1 - t) * 0.72})`
      : `rgba(52, 46, 48, ${(1 - t) * 0.62})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
