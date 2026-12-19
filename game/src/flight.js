// DOM-free flight model for Solstice Post: Coastal Airmail.
// Importable directly by Node tests (test/sim.mjs) with zero browser globals.

import { FLIGHT, FT_PER_KNOT_SEC, MAX_ALT_FT, RUNWAY, WORLD_RADIUS_FT } from './config.js';
import { angleDiffDeg, clamp, degToRad, wrapDeg } from './random.js';

export function createFlightState(overrides = {}) {
  return {
    x: 0,
    y: -1400,
    alt: 360,
    headingDeg: 0,
    speedKt: FLIGHT.cruiseSpeedKt,
    pitchDeg: 0,
    bankDeg: 0,
    throttle: 0.68,
    verticalSpeedFpm: 0,
    fuel: 100,
    hull: 100,
    stall: false,
    overspeed: false,
    lowFuel: false,
    engineOut: false,
    airBrake: false,
    gearDown: false,
    onGround: false,
    landed: false,
    crashed: false,
    crashReason: '',
    landingGrade: '',
    touchdownSinkFpm: 0,
    touchdownSpeedKt: 0,
    touchdownAlignDeg: 0,
    windDirDeg: 280,
    windKt: 4,
    gustKt: 0,
    gustActive: false,
    shake: 0,
    propAngle: 0,
    elapsed: 0,
    aileron: 0,
    elevator: 0,
    rudder: 0,
    hatchOpen: 0,
    damageFlash: 0,
    ...overrides,
  };
}

export function createNeutralInput() {
  return {
    bank: 0,      // -1 left .. +1 right
    pitch: 0,     // -1 nose down .. +1 nose up
    throttle: 0,  // -1 decrease .. +1 increase
    brake: false,
    drop: false,
    gearToggle: false,
  };
}

export function computeGust(elapsed, baseWindKt, gustStrength = 0) {
  if (gustStrength <= 0) return { gustKt: 0, active: false };
  const wave = Math.sin(elapsed * 0.43) * 0.6 + Math.sin(elapsed * 1.17 + 1.4) * 0.4;
  const gustKt = Math.max(0, wave) * gustStrength;
  return { gustKt, active: gustKt > gustStrength * 0.52 };
}

export function stepFlight(state, input, rawDt, runway = RUNWAY, windConfig = null) {
  const dt = clamp(rawDt, 0, 0.1);
  if (dt <= 0) return state;

  state.elapsed += dt;
  state.shake = Math.max(0, state.shake - dt * 2.8);
  state.damageFlash = Math.max(0, state.damageFlash - dt * 2.4);
  state.hatchOpen = Math.max(0, state.hatchOpen - dt * 1.8);

  if (state.crashed) {
    state.speedKt = Math.max(0, state.speedKt - dt * 60);
    state.verticalSpeedFpm = 0;
    return state;
  }

  // Update ambient wind & gusts
  if (windConfig) {
    state.windDirDeg = windConfig.dirDeg;
    state.windKt = windConfig.baseKt;
    const g = computeGust(state.elapsed, windConfig.baseKt, windConfig.gustKt || 0);
    state.gustKt = g.gustKt;
    state.gustActive = g.active;
  }

  // Throttle input
  const thrInput = clamp(input.throttle || 0, -1, 1);
  if (thrInput !== 0) {
    state.throttle = clamp(state.throttle + thrInput * FLIGHT.throttleRateS * dt, 0, 1);
  }
  state.airBrake = Boolean(input.brake);

  // Fuel consumption & engine-out state
  if (state.fuel > 0) {
    const burn = state.landed
      ? 0
      : FLIGHT.fuelIdleBurn + state.throttle * FLIGHT.fuelBurnFull;
    state.fuel = Math.max(0, state.fuel - burn * dt);
  }
  state.engineOut = state.fuel <= 0;
  state.lowFuel = state.fuel > 0 && state.fuel <= 25;
  const effectiveThrottle = state.engineOut ? 0 : state.throttle;

  // Spin propeller proportional to engine power or windmilling airspeed
  const propRpmFactor = state.engineOut
    ? 0.25 + (state.speedKt / FLIGHT.maxSpeedKt) * 0.45
    : 0.4 + effectiveThrottle * 1.65;
  state.propAngle = (state.propAngle + propRpmFactor * 28 * dt) % (Math.PI * 2);

  // Successful landing rollout on runway
  if (state.onGround && state.landed) {
    const rolloutDrag = state.airBrake ? 38 : 18;
    state.speedKt = Math.max(0, state.speedKt - rolloutDrag * dt);
    state.pitchDeg += (0 - state.pitchDeg) * clamp(dt * 8, 0, 1);
    state.bankDeg += (0 - state.bankDeg) * clamp(dt * 10, 0, 1);
    state.verticalSpeedFpm = 0;
    const hRad = degToRad(state.headingDeg);
    const fps = state.speedKt * FT_PER_KNOT_SEC;
    state.x += Math.sin(hRad) * fps * dt;
    state.y += Math.cos(hRad) * fps * dt;
    state.alt = 0;
    return state;
  }

  // Control surface inputs
  const bankIn = clamp(input.bank || 0, -1, 1);
  const pitchIn = clamp(input.pitch || 0, -1, 1);
  state.aileron = bankIn;
  state.elevator = pitchIn;
  state.rudder = bankIn * 0.65;

  // Bank/roll dynamics (returns gently toward wings level when released)
  if (Math.abs(bankIn) > 0.02) {
    state.bankDeg += bankIn * FLIGHT.bankRateDegS * dt;
  } else {
    const returnAmt = FLIGHT.bankReturnDegS * dt;
    if (Math.abs(state.bankDeg) <= returnAmt) state.bankDeg = 0;
    else state.bankDeg -= Math.sign(state.bankDeg) * returnAmt;
  }
  state.bankDeg = clamp(state.bankDeg, -FLIGHT.maxBankDeg, FLIGHT.maxBankDeg);

  // Pitch dynamics (nose drops automatically when stalled)
  if (state.stall) {
    state.pitchDeg += (-18 - state.pitchDeg) * clamp(dt * 3.1, 0, 1);
    if (pitchIn < 0) state.pitchDeg += pitchIn * FLIGHT.pitchRateDegS * 0.45 * dt;
  } else if (Math.abs(pitchIn) > 0.02) {
    state.pitchDeg += pitchIn * FLIGHT.pitchRateDegS * dt;
  } else {
    const returnAmt = FLIGHT.pitchReturnDegS * dt;
    if (Math.abs(state.pitchDeg) <= returnAmt) state.pitchDeg = 0;
    else state.pitchDeg -= Math.sign(state.pitchDeg) * returnAmt;
  }
  state.pitchDeg = clamp(state.pitchDeg, FLIGHT.minPitchDeg, FLIGHT.maxPitchDeg);

  // Coordinated turn: heading changes with bank angle (faster at moderate airspeed)
  const bankRad = degToRad(state.bankDeg);
  const speedScale = clamp(state.speedKt / FLIGHT.cruiseSpeedKt, 0.55, 1.45);
  const turnRateDegS = Math.sin(bankRad) * 44 * FLIGHT.turnFactor / Math.max(0.68, speedScale * 0.85);
  state.headingDeg = wrapDeg(state.headingDeg + turnRateDegS * dt);

  // Longitudinal forces: thrust, parasitic drag, airbrake, climb/dive energy exchange
  const pitchRad = degToRad(state.pitchDeg);
  const thrustAccel = effectiveThrottle * FLIGHT.thrustAccelKtS;
  const dragAccel = FLIGHT.dragQuad * state.speedKt * state.speedKt;
  const brakeAccel = state.airBrake ? FLIGHT.airBrakeDrag : 0;
  // Climbing bleeds speed, diving gains speed
  const gravityPitchAccel =
    state.pitchDeg >= 0
      ? -Math.sin(pitchRad) * 42 * FLIGHT.climbDragKtS
      : -Math.sin(pitchRad) * 42 * FLIGHT.diveAccelKtS;

  const netAccelKtS = thrustAccel - dragAccel - brakeAccel + gravityPitchAccel;
  state.speedKt = clamp(state.speedKt + netAccelKtS * dt, FLIGHT.minSpeedKt, FLIGHT.maxSpeedKt);

  // Stall / overspeed checks
  if (!state.stall && state.speedKt < FLIGHT.stallSpeedKt) {
    state.stall = true;
  } else if (state.stall && state.speedKt >= FLIGHT.stallRecoverKt && state.pitchDeg > -22) {
    state.stall = false;
  }
  if (state.stall) {
    state.shake = Math.max(state.shake, 0.35);
  }
  state.overspeed = state.speedKt >= FLIGHT.overspeedKt;
  if (state.overspeed) {
    state.shake = Math.max(state.shake, 0.16);
  }

  // Forward velocity & vertical velocity
  const fps = state.speedKt * FT_PER_KNOT_SEC;
  // Lift loss in steep bank causes gentle adverse sink
  const adverseSinkFps = (1 - Math.cos(bankRad)) * 24;
  // Natural gentle glide descent when throttle is reduced below cruise/approach power
  const lowPowerSinkFps = !state.engineOut && effectiveThrottle < 0.45
    ? (0.45 - effectiveThrottle) * 14
    : 0;
  // Engine-out sink glide penalty
  const glideSinkFps = state.engineOut ? 9.5 : 0;
  // Stall sink penalty
  const stallSinkFps = state.stall ? 16 : 0;
  const verticalFps = Math.sin(pitchRad) * fps - adverseSinkFps - lowPowerSinkFps - glideSinkFps - stallSinkFps;
  state.verticalSpeedFpm = verticalFps * 60;

  // Apply wind drift (plus gusts) in world X/Y
  const windSpeedKt = state.windKt + state.gustKt;
  const windRad = degToRad(wrapDeg(state.windDirDeg + 180)); // Wind blows toward opposite dir
  const windFps = windSpeedKt * FT_PER_KNOT_SEC * 0.55;

  const hRad = degToRad(state.headingDeg);
  state.x += (Math.sin(hRad) * fps + Math.sin(windRad) * windFps) * dt;
  state.y += (Math.cos(hRad) * fps + Math.cos(windRad) * windFps) * dt;
  state.alt += verticalFps * dt;

  // Ceiling clamp
  if (state.alt > MAX_ALT_FT) {
    state.alt = MAX_ALT_FT;
    if (state.pitchDeg > 0) state.pitchDeg *= 0.85;
  }

  // Soft boundary turn-back nudge if pilot flies far out over the valley rim
  const distFromCenter = Math.hypot(state.x, state.y);
  if (distFromCenter > WORLD_RADIUS_FT) {
    const scale = WORLD_RADIUS_FT / distFromCenter;
    state.x *= scale;
    state.y *= scale;
    const toHome = wrapDeg((Math.atan2(-state.x, -state.y) * 180) / Math.PI);
    const diff = angleDiffDeg(state.headingDeg, toHome);
    state.headingDeg = wrapDeg(state.headingDeg + Math.sign(diff) * Math.min(Math.abs(diff), 45 * dt));
  }

  // Auto-deploy landing gear indicator when low over runway approach
  if (state.alt < 320 && Math.abs(state.x - runway.x) < 1200 && state.y < runway.farEndY + 400) {
    state.gearDown = true;
  }

  // Ground contact & landing / crash evaluation
  if (state.alt <= 0) {
    state.alt = 0;
    evaluateGroundContact(state, runway);
  }

  return state;
}

export function evaluateGroundContact(state, runway = RUNWAY) {
  const inRunwayX = Math.abs(state.x - runway.x) <= runway.widthFt * 0.52;
  const inRunwayY = state.y >= runway.thresholdY - 60 && state.y <= runway.farEndY + 60;
  const onRunway = inRunwayX && inRunwayY;

  const alignFwd = Math.abs(angleDiffDeg(state.headingDeg, runway.headingDeg));
  const alignRev = Math.abs(angleDiffDeg(state.headingDeg, wrapDeg(runway.headingDeg + 180)));
  const alignErr = Math.min(alignFwd, alignRev);
  const sinkFpm = Math.max(0, -state.verticalSpeedFpm);

  state.touchdownSinkFpm = sinkFpm;
  state.touchdownSpeedKt = state.speedKt;
  state.touchdownAlignDeg = alignErr;

  if (!onRunway) {
    state.crashed = true;
    state.crashReason = state.engineOut ? 'FUEL-OUT OFF-FIELD CRASH' : 'TERRAIN IMPACT';
    state.hull = 0;
    state.shake = 1.0;
    return;
  }

  if (alignErr > runway.headingTolDeg) {
    state.crashed = true;
    state.crashReason = `MISALIGNED TOUCHDOWN (${Math.round(alignErr)}° OFF)`;
    state.hull = 0;
    state.shake = 1.0;
    return;
  }

  if (sinkFpm > runway.maxSinkFpm) {
    state.crashed = true;
    state.crashReason = `HARD IMPACT (${Math.round(sinkFpm)} FPM)`;
    state.hull = 0;
    state.shake = 1.0;
    return;
  }

  if (state.speedKt > runway.maxLandKt) {
    state.crashed = true;
    state.crashReason = `EXCESSIVE SPEED (${Math.round(state.speedKt)} KT)`;
    state.hull = 0;
    state.shake = 1.0;
    return;
  }

  // Hard but survivable landing damages hull
  if (sinkFpm > runway.gentleSinkFpm) {
    applyHullDamage(state, FLIGHT.hardLandingDamage, 'HARD LANDING');
    if (state.crashed) return;
  }

  // Successful landing! Compute smoothness grade S/A/B/C
  state.onGround = true;
  state.landed = true;
  state.gearDown = true;
  state.landingGrade = gradeLanding(sinkFpm, alignErr, state.speedKt, runway);
  state.shake = sinkFpm > runway.gentleSinkFpm ? 0.55 : 0.14;
}

export function gradeLanding(sinkFpm, alignErrDeg, speedKt, runway = RUNWAY) {
  let score = 100;
  // Sink smoothness penalty
  if (sinkFpm > 120) score -= (sinkFpm - 120) * 0.11;
  // Alignment penalty
  score -= alignErrDeg * 1.4;
  // Speed band penalty
  if (speedKt < runway.idealMinKt) score -= (runway.idealMinKt - speedKt) * 1.6;
  else if (speedKt > runway.idealMaxKt) score -= (speedKt - runway.idealMaxKt) * 1.5;

  if (score >= 86) return 'S';
  if (score >= 70) return 'A';
  if (score >= 52) return 'B';
  return 'C';
}

export function applyHullDamage(state, amount, reason = 'STRUCTURAL FAILURE') {
  state.hull = Math.max(0, state.hull - amount);
  state.shake = Math.min(1, state.shake + 0.55);
  state.damageFlash = 1.0;
  if (state.hull <= 0) {
    state.crashed = true;
    state.crashReason = reason;
  }
}

// Swept proximity check for flying through a target ring.
// Returns 'pass', 'clip' (passed close enough to clip rim), or null.
export function checkRingPass(prevPos, currPos, ring) {
  const dx1 = prevPos.x - ring.x;
  const dy1 = prevPos.y - ring.y;
  const dz1 = prevPos.alt - ring.alt;
  const dx2 = currPos.x - ring.x;
  const dy2 = currPos.y - ring.y;
  const dz2 = currPos.alt - ring.alt;

  //Closest point on segment [0..1] to ring center in 3D
  const sx = dx2 - dx1;
  const sy = dy2 - dy1;
  const sz = dz2 - dz1;
  const segLenSq = sx * sx + sy * sy + sz * sz;
  let t = 0;
  if (segLenSq > 1e-6) {
    t = clamp(-(dx1 * sx + dy1 * sy + dz1 * sz) / segLenSq, 0, 1);
  }
  const cx = dx1 + sx * t;
  const cy = dy1 + sy * t;
  const cz = dz1 + sz * t;
  const dist = Math.hypot(cx, cy, cz);

  const innerR = ring.radius * 0.92;
  const clipR = ring.radius * 1.18;
  if (dist <= innerR) return 'pass';
  if (dist <= clipR) return 'clip';
  return null;
}

export function computeGlideSlopeInfo(state, runway = RUNWAY) {
  const distFt = Math.max(1, runway.thresholdY - state.y);
  const lateralFt = state.x - runway.x;
  const idealAltFt = Math.tan(degToRad(runway.glideSlopeDeg)) * Math.max(0, distFt) + 22;
  const altErrFt = state.alt - idealAltFt;
  const alignErrDeg = angleDiffDeg(state.headingDeg, runway.headingDeg);
  const inSpeedBand = state.speedKt >= runway.idealMinKt && state.speedKt <= runway.idealMaxKt;
  const onGlide = Math.abs(altErrFt) < 65;
  const aligned = Math.abs(lateralFt) < runway.widthFt * 0.65 && Math.abs(alignErrDeg) < runway.headingTolDeg;
  return {
    distFt,
    lateralFt,
    idealAltFt,
    altErrFt,
    alignErrDeg,
    inSpeedBand,
    onGlide,
    aligned,
  };
}
