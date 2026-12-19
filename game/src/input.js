// Keyboard and mouse input controller mapped to logical 1280x720 canvas coordinates.

import { HEIGHT, WIDTH } from './config.js';
import { clamp } from './random.js';

export function createInput(canvas, callbacks = {}) {
  const keys = new Set();
  const DRAG_THRESHOLD_PX = 8;
  let pointerDown = false;
  let pointerStart = null;
  let mouseSteerActive = false;
  let mouseBank = 0;
  let mousePitch = 0;

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: WIDTH * 0.5, y: HEIGHT * 0.5 };
    return {
      x: ((clientX - rect.left) / rect.width) * WIDTH,
      y: ((clientY - rect.top) / rect.height) * HEIGHT,
    };
  }

  function onKeyDown(e) {
    const code = e.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (code === 'Enter') callbacks.onConfirm?.();
      else if (code === 'KeyP' || code === 'Escape') callbacks.onPause?.();
      else if (code === 'KeyM') callbacks.onMute?.();
      else if (code === 'KeyR') callbacks.onRestart?.();
      else if (code === 'KeyB') callbacks.onDrop?.();
      else if (code === 'KeyG') callbacks.onGear?.();
    }
    keys.add(code);
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onBlur() {
    keys.clear();
    pointerDown = false;
    pointerStart = null;
    mouseSteerActive = false;
    mouseBank = 0;
    mousePitch = 0;
  }

  function onPointerDown(e) {
    const pt = toLogical(e.clientX, e.clientY);
    const handledUi = callbacks.onClick?.(pt.x, pt.y);
    if (handledUi) return;

    // Outside UI buttons: clicking triggers mail drop in Sortie 2; steering requires drag movement
    if (e.button === 0) {
      callbacks.onCanvasAction?.();
      pointerDown = true;
      pointerStart = pt;
      mouseSteerActive = false;
    }
  }

  function onPointerMove(e) {
    if (!pointerDown) return;
    const pt = toLogical(e.clientX, e.clientY);
    if (!mouseSteerActive) {
      if (!pointerStart) return;
      if (Math.hypot(pt.x - pointerStart.x, pt.y - pointerStart.y) < DRAG_THRESHOLD_PX) return;
      mouseSteerActive = true;
    }
    updateMouseSteer(pt);
  }

  function onPointerUp() {
    pointerDown = false;
    pointerStart = null;
    mouseSteerActive = false;
    mouseBank = 0;
    mousePitch = 0;
  }

  function updateMouseSteer(pt) {
    const nx = (pt.x - WIDTH * 0.5) / (WIDTH * 0.4);
    const ny = (pt.y - HEIGHT * 0.45) / (HEIGHT * 0.4);
    mouseBank = clamp(nx, -1, 1);
    mousePitch = clamp(-ny, -1, 1);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  function readControls() {
    let bank = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) bank -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) bank += 1;
    if (bank === 0 && mouseSteerActive) bank = mouseBank;

    let pitch = 0;
    // W / ArrowUp pitches nose UP (+1), S / ArrowDown pitches nose DOWN (-1)
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
    if (pitch === 0 && mouseSteerActive) pitch = mousePitch;

    let throttle = 0;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal') || keys.has('NumpadAdd')) {
      throttle += 1;
    }
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus') || keys.has('NumpadSubtract')) {
      throttle -= 1;
    }

    return {
      bank: clamp(bank, -1, 1),
      pitch: clamp(pitch, -1, 1),
      throttle: clamp(throttle, -1, 1),
      brake: keys.has('Space'),
    };
  }

  function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
  }

  return { readControls, destroy };
}
