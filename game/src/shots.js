// Deterministic ?shot=cover|rings|landing|debrief scene staging through the real engine.

import { degToRad } from './random.js';
import { computeSortieDebrief } from './missions.js';

export function applyShotIfRequested(game, shotName, seed = 1) {
  if (!shotName) return false;

  if (shotName === 'cover') {
    game.stageShot({
      shotName: 'cover',
      seed,
      sortieIndex: 0,
      mode: 'title',
      campaignScore: 0,
      elapsed: 6.4,
      flightState: {
        x: 135,
        y: -1820,
        alt: 390,
        headingDeg: 353,
        pitchDeg: -4.2,
        bankDeg: 16,
        speedKt: 124,
        throttle: 0.78,
        verticalSpeedFpm: -160,
        fuel: 84,
        hull: 100,
        aileron: 0.55,
        elevator: -0.2,
        rudder: 0.35,
        propAngle: 0.7,
        gearDown: false,
      },
      missionSetup(mission) {
        // Make Ring 1 sit cleanly above the valley runway in the cover frame
        if (mission.targets[0]) {
          mission.targets[0].x = -20;
          mission.targets[0].y = -480;
          mission.targets[0].alt = 290;
          mission.targets[0].radius = 152;
        }
      },
    });
    return true;
  }

  if (shotName === 'rings') {
    let ringPos = { x: 1180, y: 4250, alt: 360, headingDeg: 350 };
    game.stageShot({
      shotName: 'rings',
      seed,
      sortieIndex: 0,
      mode: 'flying',
      campaignScore: 0,
      elapsed: 12.6,
      bannerText: 'SORTIE 1: RING RUN',
      bannerSub: 'Fly through Ring 3 ahead before time runs out!',
      popups: [{ text: '+400  RING 2!', color: '#ffd94f', age: 0.25, life: 1.6 }],
      missionSetup(mission) {
        // Mark rings 1 & 2 complete; lock Ring 3 framing for any seed
        mission.targets[0].done = true;
        mission.targets[1].done = true;
        mission.nextIndex = 2;
        mission.score = 800;
        mission.basePoints = 800;
        mission.timeElapsed = 28.4;
        mission.timeRemaining = 91.6;
        if (mission.targets[2]) {
          mission.targets[2].radius = 152;
          ringPos = {
            x: mission.targets[2].x,
            y: mission.targets[2].y,
            alt: mission.targets[2].alt,
            headingDeg: mission.targets[2].headingDeg,
          };
        }
      },
      flightState: {
        x: ringPos.x + 110,
        y: ringPos.y - 500,
        alt: ringPos.alt - 14,
        headingDeg: 344,
        pitchDeg: -1.5,
        bankDeg: 14,
        speedKt: 132,
        throttle: 0.84,
        verticalSpeedFpm: 120,
        fuel: 74,
        hull: 100,
        aileron: 0.45,
        elevator: 0.12,
        rudder: 0.3,
        propAngle: 1.35,
        windDirDeg: 275,
        windKt: 6,
      },
    });
    // Ensure plane aligns accurately with the seeded Ring 3 coordinates
    const staged = game.getState();
    const t3 = staged.mission.targets[2];
    if (t3) {
      const behind = positionBehindTarget(t3, 495, -18);
      staged.flight.x = behind.x + 42;
      staged.flight.y = behind.y;
      staged.flight.alt = behind.alt;
      staged.flight.headingDeg = (t3.headingDeg + 354) % 360;
    }
    return true;
  }

  if (shotName === 'landing') {
    game.stageShot({
      shotName: 'landing',
      seed,
      sortieIndex: 3,
      mode: 'flying',
      campaignScore: 7640,
      elapsed: 24.8,
      missionSetup(mission) {
        // Mark approach alignment gates complete so guidance locks on Runway 36
        for (const g of mission.targets) g.done = true;
        mission.nextIndex = mission.targets.length;
        mission.score = 800;
        mission.basePoints = 800;
        mission.timeElapsed = 51.2;
        mission.timeRemaining = 58.8;
      },
      flightState: {
        x: -14,
        y: -2140,
        alt: 108,
        headingDeg: 1.5,
        pitchDeg: -3.5,
        bankDeg: -2.5,
        speedKt: 74,
        throttle: 0.32,
        verticalSpeedFpm: -210,
        fuel: 18,
        lowFuel: true,
        hull: 92,
        gearDown: true,
        airBrake: true,
        aileron: -0.08,
        elevator: 0.18,
        rudder: -0.05,
        propAngle: 2.1,
        windDirDeg: 255,
        windKt: 10,
        gustKt: 5,
        gustActive: true,
      },
    });
    return true;
  }

  if (shotName === 'debrief') {
    game.stageShot({
      shotName: 'debrief',
      seed,
      sortieIndex: 0,
      mode: 'debrief',
      campaignScore: 0,
      elapsed: 19.2,
      flightState: {
        x: -420,
        y: 1200,
        alt: 410,
        headingDeg: 332,
        pitchDeg: 2.5,
        bankDeg: -10,
        speedKt: 112,
        throttle: 0.62,
        verticalSpeedFpm: 90,
        fuel: 68,
        hull: 100,
        propAngle: 0.4,
      },
      missionSetup(mission) {
        for (const t of mission.targets) t.done = true;
        mission.nextIndex = mission.targets.length;
        mission.score = 2400;
        mission.basePoints = 2400;
        mission.bonusPoints = 250;
        mission.timeElapsed = 64.5;
        mission.timeRemaining = 55.5;
        const fakeState = {
          fuel: 68,
          hull: 100,
          landed: false,
          landingGrade: '',
        };
        mission.complete = true;
        mission.debrief = computeSortieDebrief(mission, fakeState);
      },
      debrief: {
        sortieId: 1,
        title: 'Valley Ring Run',
        code: 'RING RUN',
        basePoints: 2400,
        bonusPoints: 250,
        timeElapsed: 64.5,
        parTimeSec: 90,
        timeBonus: 306,
        fuelLeft: 68,
        fuelBonus: 408,
        hullLeft: 100,
        hullBonus: 500,
        landingGrade: '',
        landingBonus: 0,
        totalScore: 3864,
        grade: 'S',
      },
    });
    return true;
  }

  return false;
}

// Helper exported for tests or alternative shot placement along ring headings
export function positionBehindTarget(target, distFt = 500, altOffset = -15) {
  const rad = degToRad(target.headingDeg || 0);
  return {
    x: target.x - Math.sin(rad) * distFt,
    y: target.y - Math.cos(rad) * distFt,
    alt: (target.alt || 300) + altOffset,
  };
}
