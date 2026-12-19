// Node simulation tests for Solstice Post: Coastal Airmail.
// Verifies flight physics, stalls, fuel-out glide, landings/crashes, ring detection,
// mail parcel drop physics/scoring, and campaign grading.

import assert from 'node:assert/strict';
import { RUNWAY } from '../game/src/config.js';
import {
  applyHullDamage,
  checkRingPass,
  createFlightState,
  createNeutralInput,
  stepFlight,
} from '../game/src/flight.js';
import {
  computeSortieDebrief,
  createMissionProgress,
  gradeCampaign,
  gradeSortie,
  scoreParcelDrop,
  spawnMailParcel,
  stepParcels,
} from '../game/src/missions.js';
import { createWorld } from '../game/src/world.js';
import { angleDiffDeg } from '../game/src/random.js';

function runSteps(state, input, seconds, stepDt = 0.05, wind = null) {
  const count = Math.round(seconds / stepDt);
  for (let i = 0; i < count; i++) {
    stepFlight(state, input, stepDt, RUNWAY, wind);
  }
  return state;
}

// 1. Throttle accelerates airspeed
{
  const s = createFlightState({ speedKt: 82, throttle: 0.95, pitchDeg: 0, bankDeg: 0, alt: 500 });
  const startKt = s.speedKt;
  runSteps(s, createNeutralInput(), 3.0);
  assert.ok(s.speedKt > startKt + 18, `expected throttle accel, got ${startKt} -> ${s.speedKt}`);
  console.log(`PASS throttle accelerates (${startKt.toFixed(1)} -> ${s.speedKt.toFixed(1)} kt)`);
}

// 2. Climb bleeds airspeed
{
  const s = createFlightState({ speedKt: 124, throttle: 0.45, alt: 400 });
  const startKt = s.speedKt;
  const inp = { ...createNeutralInput(), pitch: 1 };
  runSteps(s, inp, 2.2);
  assert.ok(s.speedKt < startKt - 12, `expected climb bleed, got ${startKt} -> ${s.speedKt}`);
  assert.ok(s.alt > 460, `expected altitude gain while climbing, got ${s.alt}`);
  console.log(`PASS climb bleeds speed (${startKt.toFixed(1)} -> ${s.speedKt.toFixed(1)} kt, alt ${s.alt.toFixed(0)} ft)`);
}

// 3. Dive gains airspeed
{
  const s = createFlightState({ speedKt: 92, throttle: 0.55, alt: 1200 });
  const startKt = s.speedKt;
  const inp = { ...createNeutralInput(), pitch: -1 };
  runSteps(s, inp, 2.2);
  assert.ok(s.speedKt > startKt + 15, `expected dive gain, got ${startKt} -> ${s.speedKt}`);
  assert.ok(s.alt < 1100, `expected altitude loss while diving, got ${s.alt}`);
  console.log(`PASS dive gains speed (${startKt.toFixed(1)} -> ${s.speedKt.toFixed(1)} kt, alt ${s.alt.toFixed(0)} ft)`);
}

// 4. Bank turns heading proportionally
{
  const s = createFlightState({ headingDeg: 0, speedKt: 118, alt: 500 });
  const inp = { ...createNeutralInput(), bank: 1 };
  runSteps(s, inp, 1.5);
  assert.ok(s.bankDeg > 35, `expected steep right bank, got ${s.bankDeg}`);
  assert.ok(angleDiffDeg(0, s.headingDeg) > 15, `expected right turn, heading=${s.headingDeg}`);
  console.log(`PASS bank turns heading (bank=${s.bankDeg.toFixed(1)}°, hdg=${s.headingDeg.toFixed(1)}°)`);
}

// 5. Stall drops nose & altitude
{
  const s = createFlightState({ speedKt: 50, throttle: 0, pitchDeg: 10, alt: 1000 });
  runSteps(s, createNeutralInput(), 2.0);
  assert.ok(s.stall, 'expected stall flag when speed below stall threshold');
  assert.ok(s.pitchDeg < 0, `expected nose drop during stall, got ${s.pitchDeg}`);
  assert.ok(s.alt < 970, `expected altitude drop during stall, got ${s.alt}`);
  console.log(`PASS stall drops nose & alt (pitch=${s.pitchDeg.toFixed(1)}°, alt=${s.alt.toFixed(0)} ft, spd=${s.speedKt.toFixed(1)} kt)`);
}

// 6. Fuel burn + engine-out glide
{
  const s = createFlightState({ fuel: 0.9, throttle: 1.0, alt: 900, speedKt: 105 });
  runSteps(s, createNeutralInput(), 2.5);
  assert.equal(s.fuel, 0, 'expected fuel depleted to 0');
  assert.ok(s.engineOut, 'expected engineOut when fuel reaches 0');
  assert.ok(s.verticalSpeedFpm < 0, `expected gliding descent when engine out, vsi=${s.verticalSpeedFpm}`);
  assert.ok(!s.crashed, 'expected plane to remain gliding aloft before ground impact');
  console.log(`PASS fuel burn & engine-out glide (alt=${s.alt.toFixed(0)} ft, vsi=${s.verticalSpeedFpm.toFixed(0)} fpm)`);
}

// 7. Gentle aligned runway touchdown = landed
{
  const s = createFlightState({
    x: 10,
    y: -500,
    alt: 12,
    headingDeg: 3,
    pitchDeg: -2.0,
    speedKt: 72,
    throttle: 0.15,
    verticalSpeedFpm: -160,
  });
  runSteps(s, createNeutralInput(), 4.5);
  assert.ok(s.landed && s.onGround, 'expected smooth touchdown to land');
  assert.ok(!s.crashed, 'expected no crash on gentle aligned touchdown');
  assert.ok(['S', 'A'].includes(s.landingGrade), `expected S/A landing grade, got ${s.landingGrade}`);
  console.log(`PASS gentle aligned runway touchdown (grade=${s.landingGrade}, sink=${s.touchdownSinkFpm.toFixed(0)} fpm)`);
}

// 8. Steep / fast touchdown crashes & hard damage destroys hull
{
  const sFast = createFlightState({
    x: 0,
    y: -300,
    alt: 15,
    headingDeg: 0,
    pitchDeg: -14,
    speedKt: 132,
    throttle: 0.9,
  });
  runSteps(sFast, createNeutralInput(), 2.0);
  assert.ok(sFast.crashed, 'expected fast/steep touchdown to crash');

  const sMisaligned = createFlightState({
    x: -40,
    y: -300,
    alt: 3,
    headingDeg: 58,
    pitchDeg: -5,
    speedKt: 72,
    throttle: 0.1,
  });
  runSteps(sMisaligned, createNeutralInput(), 2.0);
  assert.ok(sMisaligned.crashed && sMisaligned.crashReason.includes('MISALIGNED'), `expected misaligned crash, got ${sMisaligned.crashReason}`);

  const sDmg = createFlightState({ hull: 20 });
  applyHullDamage(sDmg, 25, 'TEST IMPACT');
  assert.ok(sDmg.crashed && sDmg.hull === 0, 'expected hull=0 to crash');
  console.log(`PASS crash checks (fast='${sFast.crashReason}', align='${sMisaligned.crashReason}')`);
}

// 9. Ring pass & clip detection
{
  const ring = { x: 100, y: 1000, alt: 300, radius: 130 };
  const cleanRes = checkRingPass(
    { x: 100, y: 920, alt: 300 },
    { x: 100, y: 1080, alt: 300 },
    ring
  );
  assert.equal(cleanRes, 'pass', 'expected swept center crossing to pass cleanly');

  const clipRes = checkRingPass(
    { x: 100 + 135, y: 920, alt: 300 },
    { x: 100 + 135, y: 1080, alt: 300 },
    ring
  );
  assert.equal(clipRes, 'clip', 'expected edge crossing to clip ring rim');

  const missRes = checkRingPass(
    { x: 100 + 300, y: 920, alt: 300 },
    { x: 100 + 300, y: 1080, alt: 300 },
    ring
  );
  assert.equal(missRes, null, 'expected distant pass to miss');
  console.log('PASS ring pass / clip / miss detection');
}

// 10. Mail parcel drop physics & scoring
{
  const world = createWorld(1);
  const progress = createMissionProgress(1, world); // Sortie 2: Mail Drop
  const v0 = progress.targets[0];
  const plane = createFlightState({ x: v0.x, y: v0.y - 120, alt: 220, headingDeg: 0, speedKt: 72 });
  const parcel = spawnMailParcel(plane, { dirDeg: 290, baseKt: 0, gustKt: 0 });
  progress.activeParcels.push(parcel);

  for (let i = 0; i < 120; i++) {
    stepParcels(progress, 0.05);
    if (progress.completedParcels.length > 0) break;
  }
  assert.equal(progress.completedParcels.length, 1, 'expected parcel to reach ground');
  assert.ok(progress.score > 0, `expected drop score > 0, got ${progress.score}`);
  const miss = scoreParcelDrop({ x: v0.x + 1500, y: v0.y + 1500 }, progress.targets);
  assert.equal(miss.points, 0, 'expected far drop to score 0');
  console.log(`PASS parcel drop scoring (awarded ${progress.score} pts)`);
}

// 11. Score & grade math + determinism
{
  const w1 = createWorld(42);
  const w2 = createWorld(42);
  assert.deepEqual(w1.sortie1Rings, w2.sortie1Rings, 'expected identical seeded rings');

  const p = createMissionProgress(0, w1);
  p.score = 2400;
  p.basePoints = 2400;
  p.timeElapsed = 58;
  const debrief = computeSortieDebrief(p, { fuel: 70, hull: 100, landed: false, landingGrade: '' });
  assert.ok(debrief.timeBonus > 0 && debrief.fuelBonus > 0 && debrief.hullBonus > 0);
  assert.equal(debrief.grade, gradeSortie(debrief.totalScore, 1));
  assert.equal(gradeCampaign(12000), 'S');
  assert.equal(gradeCampaign(9200), 'A');
  assert.equal(gradeCampaign(6500), 'B');
  assert.equal(gradeCampaign(4000), 'C');
  console.log(`PASS score & grade math (sortie=${debrief.totalScore} [${debrief.grade}])`);
}

console.log('ALL SIM CHECKS PASSED');
