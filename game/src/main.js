// Entry point: HiDPI canvas scaling, URL seed & shot parsing, rAF loop, and __gameReady signal.

import { HEIGHT, WIDTH } from './config.js';
import { createGame } from './game.js';
import { applyShotIfRequested } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = window.innerWidth || WIDTH;
  const vh = window.innerHeight || HEIGHT;

  // Logical 1280x720 coordinate space scaled cleanly to cover/fit viewport without distortion
  canvas.width = Math.round(WIDTH * dpr);
  canvas.height = Math.round(HEIGHT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const scale = Math.min(vw / WIDTH, vh / HEIGHT);
  const cssW = Math.round(WIDTH * scale);
  const cssH = Math.round(HEIGHT * scale);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.style.left = `${Math.round((vw - cssW) * 0.5)}px`;
  canvas.style.top = `${Math.round((vh - cssH) * 0.5)}px`;
  canvas.style.right = 'auto';
  canvas.style.bottom = 'auto';
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

const params = new URLSearchParams(window.location.search);
const rawSeed = Number(params.get('seed'));
const seed = Number.isFinite(rawSeed) && rawSeed > 0 ? Math.floor(rawSeed) : 1;
const shotName = params.get('shot') || '';

const game = createGame(canvas, seed, statusEl);
const isShot = applyShotIfRequested(game, shotName, seed);

// Expose subtle debug hook for shot verification without interfering with gameplay
window.__solsticePost = {
  seed,
  shot: shotName || null,
  getState: () => game.getState(),
};

let lastTs = performance.now();
let firstFrameRendered = false;

function frame(ts) {
  const dt = Math.max(0, Math.min(0.05, (ts - lastTs) / 1000));
  lastTs = ts;

  game.update(dt);
  game.render();

  if (!firstFrameRendered) {
    firstFrameRendered = true;
    window.__gameReady = true;
    if (isShot) {
      // Stop drifting after first deterministic frame; still keep prop/water crisp
      canvas.dataset.shotReady = shotName;
    }
  }

  requestAnimationFrame(frame);
}

// Render first frame synchronously so headless capture sees content immediately
game.render();
firstFrameRendered = true;
window.__gameReady = true;
if (isShot) canvas.dataset.shotReady = shotName;

requestAnimationFrame(frame);
