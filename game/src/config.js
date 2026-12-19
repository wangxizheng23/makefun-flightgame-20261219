// Central configuration for Solstice Post: Coastal Airmail.
// Canvas geometry, golden-hour palette, camera projection, and flight tuning.

export const WIDTH = 1280;
export const HEIGHT = 720;
export const CENTER_X = WIDTH * 0.5;
export const CENTER_Y = HEIGHT * 0.45;

export const FOV = 760;
export const CAM_BACK_FT = 60;
export const CAM_UP_FT = 16;
export const CAM_PITCH_BIAS = -0.075; // Slightly down so terrain & runway fill lower frame
export const CAM_PITCH_FOLLOW = 0.62;
export const CAM_ROLL_FOLLOW = 0.42;

export const FT_PER_KNOT_SEC = 1.68781;
export const GRAVITY_FT_S2 = 32.174;
export const WORLD_RADIUS_FT = 11500;
export const MAX_ALT_FT = 2800;

export const RUNWAY = {
  x: 0,
  y: 0,
  headingDeg: 0, // North (+Y)
  lengthFt: 3200, // y from -1600 to +1600
  widthFt: 280,   // Generous coastal strip, reads clearly from afar
  headingTolDeg: 22,
  maxSinkFpm: 560, // Gentle landing below ~380 fpm, hard up to 560 fpm, crash above
  gentleSinkFpm: 310,
  minLandKt: 50,
  idealMinKt: 62,
  idealMaxKt: 88,
  maxLandKt: 108,
  glideSlopeDeg: 4.5,
  thresholdY: -1600,
  farEndY: 1600,
};

export const FLIGHT = {
  minSpeedKt: 38,
  stallSpeedKt: 56,
  stallRecoverKt: 66,
  cruiseSpeedKt: 118,
  maxSpeedKt: 168,
  overspeedKt: 152,
  maxBankDeg: 58,
  maxPitchDeg: 28,
  minPitchDeg: -26,
  bankRateDegS: 92,
  bankReturnDegS: 54,
  pitchRateDegS: 44,
  pitchReturnDegS: 20,
  throttleRateS: 0.65,
  turnFactor: 1.05,        // Realistic coordinated turn scaling
  climbDragKtS: 0.56,      // Speed bleed per unit sin(pitch) per sec (scaled)
  diveAccelKtS: 0.72,
  thrustAccelKtS: 26,      // Full throttle acceleration impulse
  dragQuad: 0.00108,       // Parasitic drag factor
  airBrakeDrag: 34,        // Extra deceleration when holding Space
  fuelBurnBase: 0.0028,    // Idle burn (% per sec * 100 handled in units of 0..100)
  fuelBurnFull: 0.62,      // Full throttle burn per second (100% lasts ~160s)
  fuelIdleBurn: 0.08,
  ringClipDamage: 18,
  hardLandingDamage: 32,
  scrapeDamage: 16,
};

export const PALETTE = {
  // Golden-hour coastal sky (warm amber horizon vs crisp indigo zenith)
  skyZenith: '#1e2a54',
  skyMid: '#4c4f86',
  skyRose: '#c86a6e',
  skyAmber: '#f29f4d',
  skyHorizon: '#ffd98e',
  sunCore: '#fff9df',
  sunGlow: '#ffbc57',
  sunHalo: '#ff7d40',

  // Sea and coast
  seaDeep: '#123d5b',
  seaMid: '#1d6280',
  seaShallow: '#38919e',
  seaGlitter: '#ffe49e',
  foam: '#fff2d6',
  sand: '#d9b57e',
  cliff: '#6b5344',

  // Valley patchwork terrain
  grassBase: '#3f6e3a',
  fieldPalette: [
    '#51853b', // bright pasture green
    '#799c41', // sunlit meadow
    '#c89b3c', // golden wheat
    '#b57c32', // harvested ochre
    '#38693d', // deep clover
    '#8fa64a', // olive hill
    '#d9b04a', // warm barley
    '#4c7a44', // orchard green
  ],
  riverDeep: '#1d6d8e',
  riverEdge: '#4fa3b8',
  road: '#b99b6d',
  roadEdge: '#7b6344',

  // Forests & landmarks
  pineDark: '#1b3d2c',
  pineMid: '#265336',
  pineLit: '#3f7640',
  mountainFar: '#3d446e',
  mountainMid: '#5a557a',
  mountainRidge: '#8a6c70',
  snowLit: '#ffe7c4',
  snowShade: '#b8c4de',

  // Villages & lighthouse
  wallCream: '#f0dfbe',
  wallShade: '#b89f7e',
  roofRed: '#a84231',
  roofSlate: '#4a5468',
  windowGlow: '#ffcf56',
  lighthouseRed: '#d93829',
  lighthouseWhite: '#fbf4e6',
  beamGlow: 'rgba(255, 232, 145, 0.34)',

  // Runway
  asphalt: '#2b303a',
  asphaltEdge: '#484f5c',
  runwayWhite: '#f6f2e8',
  runwayAmber: '#ffb84d',
  runwayGreen: '#4ce88f',
  runwayRed: '#ff4e50',

  // Target rings & beacons
  ringGold: '#ffcf48',
  ringHot: '#fff6c2',
  ringGlow: '#ff7b29',
  ringDone: '#4be8a8',
  beaconCyan: '#4cf0ff',
  dropZone: '#ff6e40',

  // Aircraft livery (Solstice Post SP-07)
  planeCream: '#fbf1dc',
  planeShade: '#c9b79c',
  planeStripe: '#d63e2e',
  planeStripeLit: '#ff6944',
  planeNavy: '#1e3556',
  planeGold: '#ffbe3d',
  canopyTop: '#a8e6ff',
  canopyDark: '#234264',
  navRed: '#ff3434',
  navGreen: '#31ff77',
  strobeWhite: '#ffffff',

  // Cockpit HUD
  hudBg: 'rgba(12, 18, 34, 0.80)',
  hudBgStrong: 'rgba(10, 15, 28, 0.90)',
  hudBorder: 'rgba(255, 207, 94, 0.58)',
  hudCyan: '#5cf0ff',
  hudAmber: '#ffca4f',
  hudWhite: '#fff8e8',
  hudGreen: '#4ef09a',
  hudRed: '#ff4c4c',
  hudMuted: '#9db1c9',
};

export const FONT_FAMILY = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const MONO_FAMILY = '"Consolas", "Menlo", "Courier New", monospace';

export const BEST_SCORE_KEY = 'solstice_post_best_score_v1';

export const SORTIE_COUNT = 4;

export const SUN = {
  azimuthDeg: 312, // West-Northwest over the glittering sea
  elevDeg: 11.5,   // Dramatic low golden-hour elevation
};
