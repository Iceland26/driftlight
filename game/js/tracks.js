// tracks.js — the three DRIFTLIGHT circuits as data.
//
// Each circuit is a closed loop of hand-placed control points (fed to
// spline.js), a road half-width, a par lap time and its scenery seed. The
// shapes are invented for this game: a lightning bolt, a harbour ring and
// a serpent — no real circuit's layout is used anywhere.

export const TRACKS = [
  {
    id: 'volt-coil',
    name: 'VOLT COIL',
    tagline: 'The lightning bolt. Braking-heavy, drift-hungry.',
    halfWidth: 58,
    parLap: 21,
    seed: 1207,
    water: null,
    points: [
      [1000, 1425], [1750, 1400], [2060, 1240], [2150, 940],
      [1960, 700], [2150, 450], [1900, 250], [1500, 300],
      [1720, 560], [1210, 615], [1490, 885], [1030, 935],
      [800, 690], [585, 745], [540, 905], [665, 1035],
      [430, 1140], [290, 1245], [300, 1400],
    ],
  },
  {
    id: 'harbour-ring',
    name: 'HARBOUR RING',
    tagline: 'Wide and fast around the inlet. Slipstream country.',
    halfWidth: 62,
    parLap: 19,
    seed: 924,
    water: { x: 2780, y: 830, rx: 620, ry: 560 },
    points: [
      [400, 1300], [1100, 1450], [1900, 1400], [2350, 1100],
      [2400, 700], [2100, 380], [1600, 300], [1500, 590],
      [1150, 330], [650, 380], [350, 700], [300, 1000],
    ],
  },
  {
    id: 'serpent-pass',
    name: 'SERPENT PASS',
    tagline: 'A snake of S-curves. Grip cars shine, nerves fray.',
    halfWidth: 48,
    parLap: 20,
    seed: 517,
    water: null,
    points: [
      [300, 400], [700, 300], [1010, 520], [900, 820],
      [1200, 1050], [1600, 950], [1750, 1200], [1500, 1450],
      [1050, 1380], [800, 1560], [450, 1400], [250, 1100],
      [420, 800], [280, 600],
    ],
  },
];

/** Championship points for finishing positions 1..8. */
export const GP_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

/** A tiny deterministic RNG (mulberry32) so scenery is stable per track. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
