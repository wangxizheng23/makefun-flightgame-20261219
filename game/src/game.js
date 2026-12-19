// Main state machine tying together flight physics, sorties, rendering, audio, input, and UI.

import { BEST_SCORE_KEY, CENTER_Y, FLIGHT, FOV, RUNWAY, SORTIE_COUNT } from './config.js';
import { applyHullDamage, checkRingPass, createFlightState, stepFlight } from './flight.js';
import {
  computeSortieDebrief,
  createMissionProgress,
  getSortie,
  gradeCampaign,
  spawnMailParcel,
  stepParcels,
} from './missions.js';
import { createWorld } from './world.js';
import { drawSeaGlitterOverlay, renderSky } from './render-sky.js';
import { makeCamera, renderSpeedLines, renderTerrain } from './render-terrain.js';
import { renderPlane, renderPlaneShadow } from './render-plane.js';
import { renderHud } from './hud.js';
import {
  renderBriefingScreen,
  renderCrashScreen,
  renderDebriefScreen,
  renderPauseScreen,
  renderTitleScreen,
  renderVictoryScreen,
} from './screens.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';

function loadBestScore() {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    const prev = loadBestScore();
    if (score > prev) {
      window.localStorage.setItem(BEST_SCORE_KEY, String(Math.round(score)));
      return Math.round(score);
    }
    return prev;
  } catch {
    return Math.round(score);
  }
}

export function createGame(canvas, seed = 1, statusEl = null) {
  const ctx = canvas.getContext('2d');
  const audio = createAudio();

  let world = createWorld(seed);
  let mode = 'title'; // 'title' | 'briefing' | 'flying' | 'paused' | 'debrief' | 'victory' | 'crashed'
  let sortieIndex = 0;
  let flight = createFlightState({ x: 80, y: -1550, alt: 410, headingDeg: 356, bankDeg: 18, pitchDeg: -3, speedKt: 118, throttle: 0.72, fuel: 82 });
  let mission = createMissionProgress(0, world);
  let sortieHistory = [];
  let campaignScore = 0;
  let bestScore = loadBestScore();
  let popups = [];
  let uiButtons = [];
  let elapsed = 0;
  let bannerTimer = 0;
  let bannerText = '';
  let bannerSub = '';
  let shotMode = null; // null | 'cover' | 'rings' | 'landing' | 'debrief'
  let lagPitch = 0;
  let lagRoll = 0;
  let lastLandingNotified = false;

  function announce(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function addPopup(text, color = '#ffca4f', life = 1.6) {
    popups.push({ text, color, age: 0, life });
    if (popups.length > 5) popups.shift();
  }

  function showBanner(text, sub = '', duration = 3.2) {
    bannerText = text;
    bannerSub = sub;
    bannerTimer = duration;
  }

  function resetToSortie(index, showBrief = true) {
    sortieIndex = Math.max(0, Math.min(SORTIE_COUNT - 1, index));
    mission = createMissionProgress(sortieIndex, world);
    const s = mission.def.start;
    flight = createFlightState({
      x: s.x,
      y: s.y,
      alt: s.alt,
      headingDeg: s.headingDeg,
      speedKt: s.speedKt,
      throttle: s.throttle,
      fuel: s.fuel,
      windDirDeg: mission.def.wind.dirDeg,
      windKt: mission.def.wind.baseKt,
    });
    popups = [];
    lastLandingNotified = false;
    lagPitch = 0;
    lagRoll = 0;
    mode = showBrief ? 'briefing' : 'flying';
    if (!showBrief) {
      showBanner(`SORTIE ${mission.def.id}: ${mission.def.code}`, mission.def.brief, 3.6);
    }
    announce(`${mission.def.title} — ${mode === 'briefing' ? 'press Enter to launch' : 'airborne'}`);
  }

  function restartCampaign() {
    world = createWorld(seed);
    sortieHistory = [];
    campaignScore = 0;
    shotMode = null;
    resetToSortie(0, true);
  }

  function completeCurrentSortie() {
    if (mission.complete) return;
    mission.complete = true;
    const debrief = computeSortieDebrief(mission, flight);
    mission.debrief = debrief;
    sortieHistory = sortieHistory.filter((h) => h.sortieId !== debrief.sortieId);
    sortieHistory.push(debrief);
    campaignScore = sortieHistory.reduce((sum, h) => sum + h.totalScore, 0);
    if (sortieIndex >= SORTIE_COUNT - 1) {
      bestScore = saveBestScore(campaignScore);
    }
    mode = 'debrief';
    audio.playRingChime(true);
    announce(`Sortie ${debrief.sortieId} complete! Grade ${debrief.grade}, score ${debrief.totalScore}.`);
  }

  function failCurrentSortie(reason) {
    if (mode === 'crashed') return;
    mission.failed = true;
    mission.failReason = reason;
    flight.crashed = true;
    flight.crashReason = reason;
    mode = 'crashed';
    audio.playCrash();
    announce(`Sortie failed: ${reason}. Press R to retry.`);
  }

  function dropParcel() {
    if (mode !== 'flying' || shotMode) return;
    if (mission.def.id !== 2 || mission.parcelsLeft <= 0) return;
    const parcel = spawnMailParcel(flight, mission.def.wind);
    mission.activeParcels.push(parcel);
    mission.parcelsLeft -= 1;
    flight.hatchOpen = 1.0;
    audio.playDropWhistle();
    addPopup('PARCEL AWAY!', '#5cf0ff', 1.1);
  }

  function handleAction(id) {
    audio.unlock();
    audio.playClick();
    if (id === 'start') {
      shotMode = null;
      restartCampaign();
    } else if (id === 'fly') {
      shotMode = null;
      mode = 'flying';
      showBanner(`SORTIE ${mission.def.id}: ${mission.def.code}`, mission.def.brief, 3.6);
      announce(`Launched Sortie ${mission.def.id}: ${mission.def.title}`);
    } else if (id === 'resume') {
      mode = 'flying';
      announce('Resumed flight');
    } else if (id === 'retry') {
      shotMode = null;
      resetToSortie(sortieIndex, false);
    } else if (id === 'restart') {
      shotMode = null;
      restartCampaign();
    } else if (id === 'next') {
      shotMode = null;
      if (sortieIndex < SORTIE_COUNT - 1) {
        resetToSortie(sortieIndex + 1, true);
      } else {
        bestScore = saveBestScore(campaignScore);
        mode = 'victory';
        announce(`Campaign complete! Total score ${campaignScore}, grade ${gradeCampaign(campaignScore)}.`);
      }
    }
  }

  const input = createInput(canvas, {
    onConfirm() {
      if (mode === 'title') handleAction('start');
      else if (mode === 'briefing') handleAction('fly');
      else if (mode === 'paused') handleAction('resume');
      else if (mode === 'debrief') handleAction('next');
      else if (mode === 'victory') handleAction('restart');
      else if (mode === 'crashed') handleAction('retry');
    },
    onPause() {
      if (shotMode) return;
      if (mode === 'flying') {
        mode = 'paused';
        announce('Paused');
      } else if (mode === 'paused') {
        mode = 'flying';
        announce('Resumed');
      }
    },
    onMute() {
      const m = audio.toggleMute();
      addPopup(m ? 'AUDIO MUTED' : 'AUDIO ON', '#5cf0ff', 1.0);
    },
    onRestart() {
      if (shotMode) return;
      if (mode === 'flying' || mode === 'paused' || mode === 'crashed') {
        resetToSortie(sortieIndex, false);
      } else if (mode === 'victory' || mode === 'debrief') {
        restartCampaign();
      }
    },
    onDrop() {
      dropParcel();
    },
    onGear() {
      if (mode === 'flying') {
        flight.gearDown = !flight.gearDown;
        addPopup(flight.gearDown ? 'GEAR DOWN' : 'GEAR UP', '#4ef09a', 1.0);
      }
    },
    onClick(lx, ly) {
      audio.unlock();
      for (const b of uiButtons) {
        if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
          handleAction(b.id);
          return true;
        }
      }
      return false;
    },
    onCanvasAction() {
      if (mode === 'flying' && mission.def.id === 2) {
        dropParcel();
      }
    },
  });

  function update(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    elapsed += dt;

    // In shot mode, freeze simulation state completely so screenshots match staged frames!
    if (shotMode) {
      audio.update(flight, false, dt);
      return;
    }

    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].age += dt;
      if (popups[i].age >= popups[i].life) popups.splice(i, 1);
    }

    // Gentle autopilot flyover on Title screen so the valley feels alive before Start
    if (mode === 'title') {
      flight.propAngle = (flight.propAngle + dt * 38) % (Math.PI * 2);
      flight.bankDeg = 16 + Math.sin(elapsed * 0.48) * 9;
      audio.update(flight, false, dt);
      return;
    }

    if (mode !== 'flying') {
      flight.propAngle = (flight.propAngle + dt * 14) % (Math.PI * 2);
      audio.update(flight, false, dt);
      return;
    }

    const controls = input.readControls();
    const prevPos = { x: flight.x, y: flight.y, alt: flight.alt };
    const prevSpeedKt = flight.speedKt;
    stepFlight(flight, controls, dt, RUNWAY, mission.def.wind);

    // Camera lag follows pitch & bank smoothly so camera never fights pilot
    lagPitch += (controls.pitch * 0.024 - lagPitch) * Math.min(1, dt * 4);
    lagRoll += (controls.bank * 0.032 - lagRoll) * Math.min(1, dt * 4);

    // Update sortie timer
    mission.timeElapsed += dt;
    mission.timeRemaining -= dt;
    if (mission.timeRemaining <= 0 && (!flight.landed || mission.def.id !== 4)) {
      mission.timeRemaining = 0;
      failCurrentSortie('TIME EXPIRED');
      return;
    }

    // Handle flight crash
    if (flight.crashed) {
      failCurrentSortie(flight.crashReason || 'TERRAIN IMPACT');
      return;
    }

    // Allow takeoff roll on Sorties 1-3 if landed before objectives complete
    if (mission.def.id !== 4 && flight.onGround && flight.landed) {
      if (!lastLandingNotified) {
        lastLandingNotified = true;
        audio.playTouchdown(flight.touchdownSinkFpm <= RUNWAY.gentleSinkFpm);
        if (!flight.engineOut) {
          addPopup('LANDED — THROTTLE UP TO TAKE OFF', '#ffca4f', 2.2);
        }
      }
      if (flight.engineOut && flight.speedKt < 2) {
        failCurrentSortie('OUT OF FUEL');
        return;
      }
      if (!flight.engineOut && flight.throttle >= 0.65 && !controls.brake) {
        const netAccel = flight.throttle * FLIGHT.thrustAccelKtS - FLIGHT.dragQuad * prevSpeedKt * prevSpeedKt;
        flight.speedKt = Math.min(FLIGHT.maxSpeedKt, Math.max(0, prevSpeedKt + netAccel * dt));
        flight.pitchDeg += (controls.pitch * 4 - flight.pitchDeg) * Math.min(1, dt * 6);
        if (flight.speedKt >= FLIGHT.stallRecoverKt) {
          flight.onGround = false;
          flight.landed = false;
          flight.stall = false;
          flight.alt = 18;
          flight.pitchDeg = Math.max(flight.pitchDeg, 8);
          flight.verticalSpeedFpm = 280;
          flight.gearDown = false;
          flight.landingGrade = '';
          lastLandingNotified = false;
          addPopup('AIRBORNE!', '#4ef09a', 1.2);
        }
      }
    }

    // Sortie 1 & 3 ring/gate pass checks (and optional approach gates on Sortie 4)
    if (mission.def.id === 1 || mission.def.id === 3 || mission.def.id === 4) {
      const target = mission.targets[mission.nextIndex];
      if (target && !target.done) {
        const res = checkRingPass(prevPos, flight, target);
        if (res === 'pass' || res === 'clip') {
          target.done = true;
          mission.nextIndex += 1;
          if (res === 'clip') {
            target.clipped = true;
            mission.ringsClipped += 1;
            applyHullDamage(flight, FLIGHT.ringClipDamage, 'AIRFRAME DESTROYED');
            addPopup(`RING CLIP! +220`, '#ffaa44', 1.5);
            mission.score += 220;
            mission.basePoints += 220;
            audio.playRingChime(false);
          } else {
            const pts = mission.def.id === 3 ? 520 : 400;
            mission.score += pts;
            mission.basePoints += pts;
            let extra = '';
            if (mission.def.lowCeilingFt && flight.alt <= mission.def.lowCeilingFt) {
              mission.score += 250;
              mission.bonusPoints += 250;
              target.lowBonus = true;
              extra = ' · LOW ALT +250!';
            }
            addPopup(`+${pts} ${target.name || `RING ${target.index}`}${extra}`, '#ffd94f', 1.5);
            audio.playRingChime(true);
          }

          if (flight.crashed) {
            failCurrentSortie(flight.crashReason || 'RING COLLISION');
            return;
          }

          if ((mission.def.id === 1 || mission.def.id === 3) && mission.nextIndex >= mission.targets.length) {
            completeCurrentSortie();
            return;
          }
        } else if (mission.def.id === 4 && flight.y > target.y + 80) {
          target.missed = true;
          mission.nextIndex += 1;
        }
      }
    }

    // Sortie 2 falling mail parcel physics & delivery checks
    if (mission.def.id === 2) {
      const events = stepParcels(mission, dt);
      for (const ev of events) {
        audio.playDeliveryFanfare(ev.points);
        if (ev.points > 0) {
          addPopup(`+${ev.points} ${ev.label} (${ev.villageName})`, '#4ef09a', 1.8);
        } else {
          addPopup(`MISS (${Math.round(ev.dist)} FT)`, '#ff6e5a', 1.4);
        }
      }
      const allDone = mission.targets.every((t) => t.done);
      if (allDone) {
        completeCurrentSortie();
        return;
      }
      if (mission.parcelsLeft === 0 && mission.activeParcels.length === 0 && !allDone) {
        failCurrentSortie('OUT OF MAIL PARCELS');
        return;
      }
    }

    // Sortie 4 successful runway landing completes the sortie!
    if (mission.def.id === 4 && flight.landed && !lastLandingNotified) {
      lastLandingNotified = true;
      audio.playTouchdown(flight.touchdownSinkFpm <= RUNWAY.gentleSinkFpm);
      addPopup(`TOUCHDOWN GRADE ${flight.landingGrade}!`, '#ffd94f', 2.0);
      completeCurrentSortie();
      return;
    }

    audio.update(flight, true, dt);
  }

  function render() {
    const shakeAmp = flight.shake * 10;
    const shakeX = shakeAmp > 0.1 ? Math.sin(elapsed * 73) * shakeAmp : 0;
    const shakeY = shakeAmp > 0.1 ? Math.cos(elapsed * 61) * shakeAmp : 0;

    const cam = makeCamera(flight, {
      pitch: lagPitch,
      roll: lagRoll,
      shakeX,
      shakeY,
    });

    // 1. Sky, sun, drifting clouds, mountains
    renderSky(ctx, cam, world, elapsed);
    const horizonY = CENTER_Y + Math.tan(cam.pitch) * FOV;
    drawSeaGlitterOverlay(ctx, cam, horizonY, elapsed);

    // 2. Pseudo-3D coastal valley, sea, river, fields, roads, runway, lighthouse, villages, rings
    renderTerrain(ctx, cam, world, mission, flight, elapsed);

    // 3. Speed lines & wind particles scaling with airspeed
    if (mode === 'flying' || shotMode === 'rings' || shotMode === 'cover') {
      renderSpeedLines(ctx, flight.speedKt, elapsed, flight.gustActive);
    }

    // 4. Plane ground shadow when low + hero mail plane
    renderPlaneShadow(ctx, cam, flight);
    renderPlane(ctx, flight, elapsed, { x: shakeX * 0.45, y: shakeY * 0.45 });

    // 5. Lit aviation HUD & bottom instrument cluster
    const bannerAlpha = bannerTimer > 0.8 ? 1 : bannerTimer / 0.8;
    const hudOpts = {
      bannerText: mode === 'flying' && bannerTimer > 0 ? bannerText : '',
      bannerSub: bannerSub,
      bannerAlpha,
      forceApproach: shotMode === 'landing',
      hideApproach: mode !== 'flying' && shotMode !== 'landing',
      hidePointer: mode !== 'flying' && !shotMode,
      hideHints: Boolean(shotMode),
    };
    renderHud(ctx, cam, flight, mission, campaignScore, popups, elapsed, hudOpts);

    // 6. State-specific overlays
    uiButtons = [];
    if (mode === 'title') {
      uiButtons = renderTitleScreen(ctx, bestScore, shotMode === 'cover');
    } else if (mode === 'briefing') {
      uiButtons = renderBriefingScreen(ctx, mission.def, bestScore);
    } else if (mode === 'paused') {
      uiButtons = renderPauseScreen(ctx, audio.isMuted());
    } else if (mode === 'debrief' && mission.debrief) {
      uiButtons = renderDebriefScreen(
        ctx,
        mission.debrief,
        sortieIndex >= SORTIE_COUNT - 1,
        campaignScore,
        bestScore
      );
    } else if (mode === 'victory') {
      uiButtons = renderVictoryScreen(
        ctx,
        campaignScore,
        bestScore,
        gradeCampaign(campaignScore),
        sortieHistory
      );
    } else if (mode === 'crashed') {
      uiButtons = renderCrashScreen(ctx, mission.failReason || flight.crashReason, mission.score, campaignScore);
    }
  }

  // API used by shots.js to deterministically stage the 4 judged contact-sheet screenshots
  function stageShot(config) {
    shotMode = config.shotName;
    world = createWorld(config.seed ?? seed);
    mission = createMissionProgress(config.sortieIndex ?? 0, world);
    if (config.missionSetup) config.missionSetup(mission, world);
    flight = createFlightState(config.flightState);
    mode = config.mode || 'flying';
    campaignScore = config.campaignScore || 0;
    popups = config.popups || [];
    bannerText = config.bannerText || '';
    bannerSub = config.bannerSub || '';
    bannerTimer = config.bannerText ? 99 : 0;
    elapsed = config.elapsed ?? 4.2;
    if (config.debrief) {
      mission.complete = true;
      mission.debrief = config.debrief;
      campaignScore = config.campaignScore ?? config.debrief.totalScore;
    }
    lagPitch = 0;
    lagRoll = 0;
  }

  function destroy() {
    input.destroy();
  }

  return {
    update,
    render,
    stageShot,
    destroy,
    getState: () => ({ mode, sortieIndex, flight, mission, campaignScore }),
    getSortie,
  };
}
