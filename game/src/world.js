// Deterministic coastal valley layout: coastline, sea, river, fields, roads, pines,
// villages, headland lighthouse, mountains, clouds, and sortie rings/beacons.

import { createRng, randRange, pick } from './random.js';
import { PALETTE, RUNWAY } from './config.js';

// Smooth coastline curve (land is East: x > coastX, sea is West: x < coastX).
export function getCoastlineX(y) {
  return (
    -2350 +
    Math.sin(y * 0.00055) * 420 +
    Math.cos(y * 0.0012 + 0.6) * 190 -
    // Promontory jutting West for the lighthouse around y = 5200
    Math.exp(-((y - 5200) * (y - 5200)) / (1100 * 1100)) * 780 +
    // Gentle bay near river mouth around y = 2400
    Math.exp(-((y - 2400) * (y - 2400)) / (950 * 950)) * 560
  );
}

// Winding valley river flowing from NE mountains to the sea bay at y ~ 2400.
export function getRiverPoints() {
  const pts = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = -7600 + t * 15800;
    let x;
    if (y < 2400) {
      // Lower valley river stays East of the runway
      x = 1850 + Math.sin(y * 0.00062 + 0.8) * 680 + Math.cos(y * 0.00135) * 240;
    } else if (y < 4200) {
      // Curves smoothly toward the river mouth bay? Actually keep main fork heading West
      const u = (y - 2400) / 1800;
      const base = 1850 + Math.sin(2400 * 0.00062 + 0.8) * 680 + Math.cos(2400 * 0.00135) * 240;
      x = base * (1 - u) + 1200 * u + Math.sin(y * 0.0011) * 320;
    } else {
      x = 1200 + (y - 4200) * 0.45 + Math.sin(y * 0.00085) * 520;
    }
    pts.push({ x, y, width: 170 + (1 - Math.abs(t - 0.52)) * 90 });
  }
  return pts;
}

// Tributary branch connecting the valley river West into the sea bay around y = 2400.
export function getEstuaryPoints() {
  const pts = [];
  const startX = 1850 + Math.sin(2400 * 0.00062 + 0.8) * 680 + Math.cos(2400 * 0.00135) * 240;
  const endX = getCoastlineX(2400) - 900;
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const x = startX + (endX - startX) * t;
    const y = 2400 + Math.sin(t * Math.PI * 2.1) * 260;
    pts.push({ x, y, width: 165 + t * 260 });
  }
  return pts;
}

function buildVillageHouses(rng, cx, cy, count, radius) {
  const houses = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + randRange(rng, -0.35, 0.35);
    const dist = randRange(rng, radius * 0.32, radius);
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle) * dist;
    const w = randRange(rng, 58, 92);
    const d = randRange(rng, 48, 76);
    const h = randRange(rng, 34, 54);
    const roof = rng() > 0.32 ? PALETTE.roofRed : PALETTE.roofSlate;
    const isTower = i === 0;
    houses.push({
      x,
      y,
      w: isTower ? 64 : w,
      d: isTower ? 64 : d,
      h: isTower ? 118 : h,
      roof,
      isTower,
      litPhase: randRange(rng, 0, Math.PI * 2),
      angle: randRange(rng, -0.3, 0.3),
    });
  }
  return houses;
}

export function createWorld(seed = 1) {
  const rng = createRng(seed);
  const river = getRiverPoints();
  const estuary = getEstuaryPoints();

  // Named villages for scenic landmarks & Sortie 2 mail drops
  const villages = [
    {
      id: 'oakhaven',
      name: 'OAKHAVEN',
      x: 1180 + randRange(rng, -110, 110),
      y: 950 + randRange(rng, -140, 140),
      dropRadius: 210,
      houses: [],
    },
    {
      id: 'millbrook',
      name: 'MILLBROOK',
      x: 1050 + randRange(rng, -150, 150),
      y: 3950 + randRange(rng, -160, 160),
      dropRadius: 210,
      houses: [],
    },
    {
      id: 'cliffside',
      name: 'CLIFFSIDE',
      x: -1450 + randRange(rng, -110, 110),
      y: 2650 + randRange(rng, -160, 160),
      dropRadius: 210,
      houses: [],
    },
  ];
  for (const v of villages) {
    v.houses = buildVillageHouses(rng, v.x, v.y, 11, 340);
  }

  // Headland lighthouse on the western promontory
  const lighthouse = {
    x: getCoastlineX(5200) + 170,
    y: 5200,
    height: 300,
    baseRadius: 56,
    name: 'SOLSTICE POINT',
    keeperX: getCoastlineX(5200) + 330,
    keeperY: 5110,
  };

  // Offshore headland beacon towers for Sortie 3
  const beacons = [
    {
      id: 'beacon-west',
      name: 'WEST REEF',
      x: getCoastlineX(6800) - 950,
      y: 6800,
      alt: 230,
      radius: 145,
    },
    {
      id: 'beacon-north',
      name: 'NORTH COVE',
      x: getCoastlineX(7600) + 1350,
      y: 7850,
      alt: 240,
      radius: 145,
    },
  ];

  // Coastline polyline (sampled for crisp rendering)
  const coast = [];
  for (let y = -11000; y <= 13000; y += 340) {
    coast.push({ x: getCoastlineX(y), y });
  }

  // Patchwork agricultural fields covering the valley (skipping runway apron & sea)
  const fields = [];
  for (let gx = -2600; gx <= 6600; gx += 760) {
    for (let gy = -6600; gy <= 9800; gy += 840) {
      const x = gx + randRange(rng, -90, 90);
      const y = gy + randRange(rng, -110, 110);
      // Skip if mostly in the sea
      if (x < getCoastlineX(y) + 180) continue;
      // Keep clean apron immediately around the runway
      if (Math.abs(x - RUNWAY.x) < 420 && y > RUNWAY.thresholdY - 400 && y < RUNWAY.farEndY + 400) continue;
      const w = randRange(rng, 520, 740);
      const h = randRange(rng, 580, 800);
      const color = pick(rng, PALETTE.fieldPalette);
      const stripeAngle = rng() > 0.5 ? 0 : 1;
      fields.push({ x, y, w, h, color, stripeAngle });
    }
  }

  // Country roads connecting home runway, villages, and lighthouse
  const roads = [
    [
      { x: 180, y: -1550 },
      { x: 640, y: -700 },
      { x: villages[0].x, y: villages[0].y },
      { x: 1280, y: 2150 },
      { x: villages[1].x, y: villages[1].y },
      { x: -160, y: 4700 },
      { x: lighthouse.x + 120, y: lighthouse.y },
    ],
    [
      { x: -240, y: -100 },
      { x: -920, y: 800 },
      { x: villages[2].x, y: villages[2].y },
      { x: -1350, y: 4100 },
      { x: lighthouse.x + 120, y: lighthouse.y },
    ],
  ];

  // Pine forests (clusters along hills, flanking runway at safe distance, coastal bluffs)
  const pines = [];
  for (let i = 0; i < 230; i++) {
    const x = randRange(rng, -2400, 5800);
    const y = randRange(rng, -5600, 9600);
    if (x < getCoastlineX(y) + 230) continue;
    // Keep runway and immediate approach clear
    if (Math.abs(x - RUNWAY.x) < 470 && y > RUNWAY.thresholdY - 900 && y < RUNWAY.farEndY + 700) continue;
    // Keep village centers clear
    let nearVillage = false;
    for (const v of villages) {
      if (Math.hypot(x - v.x, y - v.y) < 370) {
        nearVillage = true;
        break;
      }
    }
    if (nearVillage) continue;
    const scale = randRange(rng, 0.72, 1.48);
    pines.push({
      x,
      y,
      h: 95 * scale,
      r: 42 * scale,
      shade: rng(),
    });
  }
  // Extra scenic pine ridges framing the runway sides (makes landing shot pop!)
  for (let y = -1900; y <= 1900; y += 260) {
    pines.push({ x: -560 + randRange(rng, -110, 60), y: y + randRange(rng, -60, 60), h: randRange(rng, 92, 138), r: randRange(rng, 38, 56), shade: rng() });
    pines.push({ x: 560 + randRange(rng, -60, 110), y: y + randRange(rng, -60, 60), h: randRange(rng, 92, 138), r: randRange(rng, 38, 56), shade: rng() });
  }

  // Distant mountain silhouette profile wrapping 360° around the valley
  const mountains = [];
  for (let deg = 0; deg < 360; deg += 4) {
    // Lower profile over the open western sea (azimuth 215° to 335°)
    const seaDist = Math.min(Math.abs(deg - 275), 360 - Math.abs(deg - 275));
    const seaMask = seaDist < 52 ? 0.0 : seaDist < 76 ? (seaDist - 52) / 24 : 1.0;
    const peakFar = (0.36 + 0.34 * Math.abs(Math.sin(deg * 0.08 + seed * 0.7)) + randRange(rng, 0, 0.25)) * seaMask;
    const peakMid = (0.22 + 0.26 * Math.abs(Math.cos(deg * 0.13 + seed * 1.1)) + randRange(rng, 0, 0.18)) * seaMask;
    mountains.push({
      deg,
      far: peakFar,
      mid: peakMid,
      snow: peakFar > 0.52,
    });
  }

  // Layered drifting clouds (azimuth 0..360, elevation 0.08..0.38)
  const clouds = [];
  for (let i = 0; i < 24; i++) {
    clouds.push({
      deg: randRange(rng, 0, 360),
      elev: randRange(rng, 0.09, 0.34),
      width: randRange(rng, 140, 340),
      height: randRange(rng, 34, 72),
      speed: randRange(rng, 0.22, 0.65),
      layer: i % 2,
      puffs: Math.floor(randRange(rng, 3, 6)),
      seedOffset: randRange(rng, 0, 100),
    });
  }

  // Sortie 1: 6 numbered sky rings arranged in a graceful golden-hour valley loop
  const jitter = () => randRange(rng, -90, 90);
  const sortie1Rings = [
    { index: 1, x: jitter() * 0.3, y: 1200, alt: 320, headingDeg: 0, radius: 145 },
    { index: 2, x: 520 + jitter(), y: 2700, alt: 410, headingDeg: 24, radius: 138 },
    { index: 3, x: 1180 + jitter(), y: 4250, alt: 360, headingDeg: 350, radius: 134 },
    { index: 4, x: 180 + jitter(), y: 5450, alt: 460, headingDeg: 268, radius: 132 },
    { index: 5, x: -1350 + jitter(), y: 4650, alt: 340, headingDeg: 188, radius: 128 },
    { index: 6, x: -950 + jitter(), y: 2700, alt: 280, headingDeg: 158, radius: 124 },
  ];

  // Sortie 3: Lighthouse circuit (3 low-altitude checkpoint gates)
  const sortie3Gates = [
    { index: 1, name: 'LIGHTHOUSE PASS', x: lighthouse.x - 420, y: lighthouse.y - 120, alt: 260, headingDeg: 352, radius: 142 },
    { index: 2, name: 'WEST REEF', x: beacons[0].x + 120, y: beacons[0].y, alt: 220, headingDeg: 48, radius: 134 },
    { index: 3, name: 'NORTH COVE', x: beacons[1].x, y: beacons[1].y - 150, alt: 240, headingDeg: 152, radius: 130 },
  ];

  // Sortie 4: Home Landing approach alignment rings (optional score boosters before touchdown)
  const sortie4Gates = [
    { index: 1, name: 'FINAL GATE 1', x: 0, y: -4200, alt: 340, headingDeg: 0, radius: 155 },
    { index: 2, name: 'FINAL GATE 2', x: 0, y: -2750, alt: 195, headingDeg: 0, radius: 140 },
  ];

  return {
    seed,
    coast,
    river,
    estuary,
    fields,
    roads,
    pines,
    villages,
    lighthouse,
    beacons,
    mountains,
    clouds,
    runway: { ...RUNWAY },
    sortie1Rings,
    sortie3Gates,
    sortie4Gates,
  };
}
