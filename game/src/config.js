// Sunfall Skies — static world data: archipelago, balloons, mission routes.
// Plain data shared by world.js (meshes) and flight.js (collision).
// Units are metres; north is -Z, east +X, sea at y = 0, sun sets WNW.

export const WORLD = {
  seaRadius: 9500,          // ocean disc; fog swallows its rim
  fogNear: 900,
  fogFar: 7200,
  sunAzimuthDeg: 283,       // compass bearing of the sun (west-northwest)
  ceiling: 950,             // soft altitude cap, metres
  bounds: 3400,             // gentle turn-back warning past this radius
};

/** kind: 'runway' | 'volcano' | 'isle'. h is summit height above the sea. */
export const ISLANDS = [
  { name: 'Home Field',  x: 0,     z: 0,     r: 470, h: 30,  kind: 'runway' },
  { name: 'Ember Peak',  x: -1050, z: -1250, r: 580, h: 315, kind: 'volcano' },
  { name: 'Gull Rock',   x: 850,   z: -650,  r: 340, h: 118, kind: 'isle' },
  { name: 'Palm Cay',    x: 1520,  z: 260,   r: 430, h: 148, kind: 'isle' },
  { name: 'Turtleback',  x: 720,   z: 1080,  r: 310, h: 88,  kind: 'isle' },
  { name: 'Fern Hollow', x: -680,  z: 880,   r: 390, h: 132, kind: 'isle' },
  { name: 'Low Shoal',   x: -1580, z: 180,   r: 300, h: 74,  kind: 'isle' },
  { name: 'Northwatch',  x: -360,  z: -1780, r: 370, h: 142, kind: 'isle' },
  { name: 'Sister Isle', x: 980,   z: -1680, r: 310, h: 96,  kind: 'isle' },
  { name: 'Crown Isle',  x: 1950,  z: -920,  r: 390, h: 172, kind: 'isle' },
  { name: 'Westreach',   x: -1980, z: -820,  r: 430, h: 122, kind: 'isle' },
  { name: 'Southmere',   x: 260,   z: 1780,  r: 350, h: 108, kind: 'isle' },
  { name: 'Brine Cay',   x: -1280, z: 1480,  r: 290, h: 72,  kind: 'isle' },
  { name: 'Far Lantern', x: 1780,  z: 1180,  r: 330, h: 102, kind: 'isle' },
];

/** The home runway: a north-south strip on the plateau of Home Field. */
export const RUNWAY = {
  x: 0, z: 0, length: 380, width: 30, plateau: 7,
  headingDeg: 0,            // take off toward the north
  startZ: 155,              // spawn near the south threshold
};

/** Hot-air balloons drifting over the sound; buzz one for a bonus. */
export const BALLOONS = [
  { x: -420, y: 210, z: -620, hue: 0.02 },
  { x: 520,  y: 260, z: -980, hue: 0.55 },
  { x: -820, y: 300, z: -420, hue: 0.78 },
  { x: 1080, y: 190, z: 420,  hue: 0.36 },
  { x: -260, y: 170, z: 640,  hue: 0.12 },
  { x: 240,  y: 330, z: -1480, hue: 0.65 },
];

// Ring routes: [x, y, z] per ring, threaded in order, last points home.
export const MISSIONS = [
  {
    id: 'dawn-patrol',
    name: 'Dawn Patrol',
    tag: 'Route 1 · Gentle',
    blurb: 'A morning circuit of the eastern isles. Big rings, kind light, coffee still warm.',
    sunDeg: 15, ringRadius: 30, timeLimit: 300, par: 210,
    rings: [
      [0, 120, -620], [430, 150, -760], [820, 175, -560], [1120, 150, -120],
      [1250, 170, 330], [900, 140, 720], [430, 125, 640], [60, 110, 380],
    ],
  },
  {
    id: 'volcano-run',
    name: 'Volcano Run',
    tag: 'Route 2 · Spicy',
    blurb: 'Thread the smoke of Ember Peak and surf its ash slopes. Mind the crater thermals.',
    sunDeg: 9, ringRadius: 26, timeLimit: 360, par: 260,
    rings: [
      [-160, 150, -640], [-520, 210, -880], [-860, 300, -1030], [-1240, 360, -1180],
      [-1330, 330, -1520], [-1010, 380, -1700], [-640, 300, -1560], [-470, 230, -1150],
      [-300, 170, -720], [-60, 120, -430],
    ],
  },
  {
    id: 'grand-tour',
    name: 'Sunfall Grand Tour',
    tag: 'Route 3 · Golden hour',
    blurb: 'Twelve low rings west into the last of the light, home down the glitter path.',
    sunDeg: 4.2, ringRadius: 23, timeLimit: 420, par: 320,
    rings: [
      [-240, 95, -420], [-700, 80, -300], [-1180, 70, -260], [-1620, 85, -480],
      [-1900, 120, -850], [-1720, 150, -1280], [-1280, 130, -1620], [-760, 105, -1700],
      [-330, 90, -1420], [-120, 80, -980], [-40, 75, -560], [0, 85, -260],
    ],
  },
];

/** Aircraft performance, shared by physics, HUD tapes and the panel gauges. */
export const PLANE = {
  maxSpeed: 96,        // m/s, ~346 km/h in a shallow dive
  cruiseSpeed: 62,
  stallSpeed: 25,
  rotateSpeed: 31,     // lift-off
  maxThrottle: 1,
  fuelMinutes: 14,     // at full throttle; missions are far shorter
  ringScore: 300,
  centreBonus: 250,    // threading the middle third
  nearMissScore: 150,
  maxCombo: 5,
};
