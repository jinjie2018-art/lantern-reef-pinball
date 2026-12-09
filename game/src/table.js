// Lantern Reef Pinball — the table itself: geometry, features and scoring.
//
// Logical canvas is 480 x 800. The playfield runs from x=30 to x=420, with
// the plunger lane between x=420 and x=450. Everything scoring lives here as
// data; main.js runs the physics against it and render.js draws it.

import { segment } from './physics.js';

export const VIEW_W = 480;
export const VIEW_H = 800;
export const GRAVITY = 1450; // px / s^2

// The top of the table is a circular arc centred here; the launched ball
// rides it around the orbit and drops into the rollover lanes.
export const ARC = { cx: 240, cy: 292, r: 210 };

function arcSegments() {
  const segs = [];
  const steps = 26;
  let prev = null;
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (Math.PI * i) / steps; // 180..360 degrees, upper half
    const p = [ARC.cx + ARC.r * Math.cos(a), ARC.cy + ARC.r * Math.sin(a)];
    if (prev) segs.push(segment(prev[0], prev[1], p[0], p[1], 0.32));
    prev = p;
  }
  return segs;
}

// Lane divider tops follow the arc so the four REEF lanes are walled all
// the way up.
function arcY(x) {
  const dx = x - ARC.cx;
  return ARC.cy - Math.sqrt(Math.max(0, ARC.r * ARC.r - dx * dx));
}

export const LANE_X = [50, 110, 170, 230, 290, 350]; // lane boundaries
export const LANE_LETTERS = ['R', 'E', 'E', 'F'];
export const LANE_BOTTOM = 208;

function laneDividers() {
  const segs = [];
  for (let i = 1; i < LANE_X.length - 1; i++) {
    const x = LANE_X[i];
    segs.push(segment(x, arcY(x) + 6, x, LANE_BOTTOM, 0.3));
  }
  return segs;
}

// The conch ramp: a ball that slips into the gap in the left wall is lifted
// along this path and poured out at the top right, above the lanes.
export const RAMP_PATH = [
  [36, 430], [34, 356], [44, 262], [76, 182], [136, 132],
  [212, 112], [292, 118], [356, 152], [388, 204], [398, 258],
];
export const RAMP_ENTRANCE = { x: 44, yMin: 404, yMax: 456 };
export const RAMP_SCORE = 750;

export function buildTable() {
  const walls = [
    // Left wall, split for the ramp entrance gap (y 408..452).
    segment(30, 292, 30, 404, 0.35),
    segment(30, 456, 30, 612, 0.35),
    // Right wall of the playfield is the plunger-lane divider.
    segment(420, 246, 420, 612, 0.35),
    // Plunger lane: outer wall and floor.
    segment(450, 292, 450, 730, 0.3),
    segment(420, 730, 450, 730, 0.1),
    // Lower guides that feed the flippers.
    segment(30, 612, 138, 680, 0.3),
    segment(138, 680, 170, 706, 0.2),
    segment(420, 612, 312, 680, 0.3),
    segment(312, 680, 280, 706, 0.2),
    // Outlane pocket floors: a missed ball rolls to the centre drain.
    segment(30, 700, 138, 772, 0.25),
    segment(420, 700, 312, 772, 0.25),
    ...arcSegments(),
    ...laneDividers(),
  ];

  // One-way gate at the top of the plunger lane: the launched ball passes
  // up through it, a ball orbiting in the playfield cannot drop back in.
  const gate = segment(420, 246, 450, 220, 0.2, [-1, -0.35]);

  const bumpers = [
    { x: 138, y: 336, r: 27, name: 'jellyfish', hue: 318 },
    { x: 238, y: 288, r: 27, name: 'jellyfish', hue: 186 },
    { x: 322, y: 352, r: 27, name: 'jellyfish', hue: 262 },
  ];

  const pegs = [
    { x: 84, y: 452, r: 6 },
    { x: 238, y: 420, r: 6 },
    { x: 372, y: 292, r: 6 },
  ];

  // Slingshots: triangular kickers above each flipper guide. `face` is the
  // segment that scores and kicks; the other two sides are plain walls.
  const slings = [
    {
      pts: [[96, 552], [96, 604], [142, 604]],
      face: segment(96, 552, 142, 604, 0.9),
      sides: [segment(96, 552, 96, 604, 0.3), segment(96, 604, 142, 604, 0.3)],
    },
    {
      pts: [[354, 552], [354, 604], [308, 604]],
      face: segment(354, 552, 308, 604, 0.9),
      sides: [segment(354, 552, 354, 604, 0.3), segment(354, 604, 308, 604, 0.3)],
    },
  ];

  // Coral drop targets on the right bank: hit one and it sinks.
  const targets = [0, 1, 2].map((i) => ({
    seg: segment(382, 396 + i * 52, 408, 408 + i * 52, 0.65),
    down: false,
    index: i,
  }));

  // Starfish rollover buttons scattered over the reef floor (sensors: they
  // light when the ball rolls over them, they do not collide).
  const stars = [
    { x: 108, y: 486, r: 10, lit: false },
    { x: 186, y: 516, r: 10, lit: false },
    { x: 268, y: 486, r: 10, lit: false },
    { x: 336, y: 540, r: 10, lit: false },
    { x: 150, y: 596, r: 10, lit: false },
  ];

  return {
    walls,
    gate,
    bumpers,
    pegs,
    slings,
    targets,
    stars,
    flippers: { leftPivot: [170, 706], rightPivot: [280, 706], length: 50 },
    plunger: { x: 435, restY: 718, floorY: 730 },
    drain: { y: 786, xMin: 120, xMax: 330 },
  };
}

export const SCORES = {
  bumper: 100,
  sling: 50,
  lane: 250,
  target: 250,
  targetBank: 5000,
  ramp: RAMP_SCORE,
  inlane: 150,
  star: 50,
  starSet: 2000,
  skillShot: 1000,
  orbit: 300,
};
