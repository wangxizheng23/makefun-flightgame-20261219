// Sortie definitions, parcel drop physics, goal tracking, scoring, and grades.
// DOM-free so Node tests (test/sim.mjs) can verify scoring & mission logic directly.

import { FT_PER_KNOT_SEC, GRAVITY_FT_S2 } from './config.js';
import { clamp, degToRad, vecToHeadingDeg, wrapDeg } from './random.js';

export const SORTIES = [
  {
    id: 1,
    code: 'RING RUN',
    title: 'Valley Ring Run',
    brief: 'Fly through all 6 glowing sky rings in sequence before time runs out.',
    goalLabel: 'RINGS',
    parTimeSec: 90,
    timeLimitSec: 120,
    wind: { dirDeg: 275, baseKt: 4, gustKt: 0 },
    start: { x: 0, y: -550, alt: 320, headingDeg: 0, speedKt: 118, throttle: 0.68, fuel: 100 },
    parcels: 0,
    lowCeilingFt: null,
  },
  {
    id: 2,
    code: 'MAIL DROP',
    title: 'Village Mail Drop',
    brief: 'Fly over Oakhaven, Millbrook & Cliffside. Press B or click to drop mail!',
    goalLabel: 'DROPS',
    parTimeSec: 105,
    timeLimitSec: 140,
    wind: { dirDeg: 290, baseKt: 8, gustKt: 3 },
    start: { x: -450, y: -900, alt: 460, headingDeg: 28, speedKt: 114, throttle: 0.65, fuel: 95 },
    parcels: 5,
    lowCeilingFt: null,
  },
  {
    id: 3,
    code: 'LIGHTHOUSE CIRCUIT',
    title: 'Headland Beacon Run',
    brief: 'Round Solstice Point & 2 reef beacons. Stay under 450 ft for low-alt bonus!',
    goalLabel: 'GATES',
    parTimeSec: 95,
    timeLimitSec: 125,
    wind: { dirDeg: 265, baseKt: 11, gustKt: 7 },
    start: { x: -1650, y: 2450, alt: 310, headingDeg: 344, speedKt: 122, throttle: 0.72, fuel: 90 },
    parcels: 0,
    lowCeilingFt: 450,
  },
  {
    id: 4,
    code: 'HOME LANDING',
    title: 'Sunset Final Approach',
    brief: 'Fuel is tight! Manage throttle & air-brake, line up North, land smoothly.',
    goalLabel: 'LANDING',
    parTimeSec: 80,
    timeLimitSec: 110,
    wind: { dirDeg: 255, baseKt: 10, gustKt: 8 },
    start: { x: 180, y: -5600, alt: 520, headingDeg: 356, speedKt: 108, throttle: 0.56, fuel: 28 },
    parcels: 0,
    lowCeilingFt: null,
  },
];

export function getSortie(index) {
  const safe = clamp(index, 0, SORTIES.length - 1);
  return SORTIES[safe];
}

export function createMissionProgress(sortieIndex, world) {
  const def = getSortie(sortieIndex);
  let targets = [];
  if (def.id === 1) {
    targets = world.sortie1Rings.map((r) => ({ ...r, done: false, clipped: false }));
  } else if (def.id === 2) {
    targets = world.villages.map((v, i) => ({
      index: i + 1,
      id: v.id,
      name: v.name,
      x: v.x,
      y: v.y,
      alt: 0,
      radius: v.dropRadius,
      done: false,
      bestDist: Infinity,
    }));
  } else if (def.id === 3) {
    targets = world.sortie3Gates.map((g) => ({ ...g, done: false, clipped: false, lowBonus: false }));
  } else {
    targets = world.sortie4Gates.map((g) => ({ ...g, done: false, clipped: false }));
  }

  return {
    sortieIndex,
    def,
    targets,
    nextIndex: 0,
    score: 0,
    basePoints: 0,
    bonusPoints: 0,
    timeElapsed: 0,
    timeRemaining: def.timeLimitSec,
    parcelsLeft: def.parcels,
    activeParcels: [],
    completedParcels: [],
    lowAltViolated: false,
    lowAltStreak: 0,
    ringsClipped: 0,
    complete: false,
    failed: false,
    failReason: '',
    debrief: null,
  };
}

export function spawnMailParcel(flightState, windConfig = null) {
  const hRad = degToRad(flightState.headingDeg);
  const fps = flightState.speedKt * FT_PER_KNOT_SEC;
  const windKt = (windConfig ? windConfig.baseKt : flightState.windKt) + (flightState.gustKt || 0);
  const windRad = degToRad(wrapDeg((windConfig ? windConfig.dirDeg : flightState.windDirDeg) + 180));
  const windFps = windKt * FT_PER_KNOT_SEC * 0.45;
  return {
    x: flightState.x,
    y: flightState.y,
    alt: Math.max(20, flightState.alt - 10),
    vx: Math.sin(hRad) * fps * 0.58 + Math.sin(windRad) * windFps,
    vy: Math.cos(hRad) * fps * 0.58 + Math.cos(windRad) * windFps,
    vz: flightState.verticalSpeedFpm / 60 - 14,
    age: 0,
    landed: false,
    hitVillage: null,
    points: 0,
    label: '',
  };
}

export function stepParcels(progress, rawDt) {
  const dt = clamp(rawDt, 0, 0.1);
  const events = [];
  for (let i = progress.activeParcels.length - 1; i >= 0; i--) {
    const p = progress.activeParcels[i];
    p.age += dt;
    p.vz -= GRAVITY_FT_S2 * 1.45 * dt; // Crisp arcade gravity so drops feel snappy
    p.vx *= Math.max(0, 1 - dt * 0.65);
    p.vy *= Math.max(0, 1 - dt * 0.65);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.alt += p.vz * dt;

    if (p.alt <= 0) {
      p.alt = 0;
      p.landed = true;
      const result = scoreParcelDrop(p, progress.targets);
      p.points = result.points;
      p.label = result.label;
      p.hitVillage = result.villageName;
      if (result.target) {
        result.target.bestDist = Math.min(result.target.bestDist, result.dist);
        if (!result.target.done && result.points > 0) {
          result.target.done = true;
        }
      }
      if (result.points > 0) {
        progress.score += result.points;
        progress.basePoints += result.points;
      }
      progress.completedParcels.push(p);
      progress.activeParcels.splice(i, 1);
      events.push(result);
    }
  }
  return events;
}

export function scoreParcelDrop(parcel, villages) {
  let best = null;
  let bestDist = Infinity;
  for (const v of villages) {
    const d = Math.hypot(parcel.x - v.x, parcel.y - v.y);
    if (d < bestDist) {
      bestDist = d;
      best = v;
    }
  }
  if (!best) return { points: 0, label: 'MISS', dist: bestDist, villageName: '', target: null };
  if (bestDist <= 190) {
    return { points: 500, label: 'BULLSEYE!', dist: bestDist, villageName: best.name, target: best };
  }
  if (bestDist <= 380) {
    return { points: 320, label: 'GREAT DROP', dist: bestDist, villageName: best.name, target: best };
  }
  if (bestDist <= 640) {
    return { points: 160, label: 'DELIVERED', dist: bestDist, villageName: best.name, target: best };
  }
  return { points: 0, label: 'OFF TARGET', dist: bestDist, villageName: best.name, target: null };
}

export function getActiveTarget(progress, runway, flightState = null) {
  const id = progress.def.id;
  if (id === 1 || id === 3) {
    return progress.targets[progress.nextIndex] || null;
  }
  if (id === 2) {
    return progress.targets.find((t) => !t.done) || null;
  }
  if (id === 4) {
    // Guide through optional alignment gates still ahead, then straight onto runway threshold
    for (let i = progress.nextIndex; i < progress.targets.length; i++) {
      const gate = progress.targets[i];
      if (gate.done || gate.missed) continue;
      if (flightState && flightState.y > gate.y + 80) continue;
      return { ...gate, kind: 'gate' };
    }
    return {
      name: 'RUNWAY 36',
      x: runway.x,
      y: runway.thresholdY + 320,
      alt: 20,
      radius: runway.widthFt,
      kind: 'runway',
    };
  }
  return null;
}

export function getBearingToTarget(flightState, target) {
  if (!target) return flightState.headingDeg;
  return vecToHeadingDeg(target.x - flightState.x, target.y - flightState.y);
}

export function getDistToTarget(flightState, target) {
  if (!target) return 0;
  return Math.hypot(target.x - flightState.x, target.y - flightState.y);
}

export function computeSortieDebrief(progress, flightState) {
  const par = progress.def.parTimeSec;
  const timeBonus = Math.max(0, Math.round((par - progress.timeElapsed) * 12));
  const fuelBonus = Math.round(flightState.fuel * 6);
  const hullBonus = Math.round(flightState.hull * 5);

  let landingBonus = 0;
  if (flightState.landed) {
    const gradeMap = { S: 900, A: 650, B: 400, C: 200 };
    landingBonus = gradeMap[flightState.landingGrade] || 200;
  }

  const totalScore = progress.score + timeBonus + fuelBonus + hullBonus + landingBonus;
  const grade = gradeSortie(totalScore, progress.def.id);

  return {
    sortieId: progress.def.id,
    title: progress.def.title,
    code: progress.def.code,
    basePoints: progress.basePoints,
    bonusPoints: progress.bonusPoints,
    timeElapsed: progress.timeElapsed,
    parTimeSec: par,
    timeBonus,
    fuelLeft: Math.round(flightState.fuel),
    fuelBonus,
    hullLeft: Math.round(flightState.hull),
    hullBonus,
    landingGrade: flightState.landingGrade,
    landingBonus,
    totalScore,
    grade,
  };
}

export function gradeSortie(totalScore, sortieId = 1) {
  const target = sortieId === 2 ? 2200 : sortieId === 4 ? 2500 : 2700;
  const ratio = totalScore / target;
  if (ratio >= 1.12) return 'S';
  if (ratio >= 0.88) return 'A';
  if (ratio >= 0.65) return 'B';
  return 'C';
}

export function gradeCampaign(campaignTotalScore) {
  if (campaignTotalScore >= 11200) return 'S';
  if (campaignTotalScore >= 8600) return 'A';
  if (campaignTotalScore >= 6000) return 'B';
  return 'C';
}
