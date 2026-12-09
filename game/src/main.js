// Lantern Reef Pinball — game flow: serves, launches, scoring, modes.
//
// Modes: title -> serve (pearl waiting in the plunger lane) -> play ->
// drain -> next serve or game over. A fixed-step simulation with substeps
// keeps the pearl honest at speed, and every score runs through one helper
// so the multiplier and Pearl Fever apply everywhere at once.

import { Ball, Flipper, hitSegment, hitCircle, clamp } from './physics.js';
import {
  buildTable, SCORES, GRAVITY, LANE_X, LANE_BOTTOM, RAMP_PATH, RAMP_ENTRANCE,
} from './table.js';
import { ReefAudio } from './audio.js';
import { Renderer } from './render.js';

const canvas = document.getElementById('table');
const renderer = new Renderer(canvas);
const audio = new ReefAudio();
const table = buildTable();

const ball = new Ball();
const flippers = {
  left: new Flipper(...table.flippers.leftPivot, table.flippers.length, 0.55, -0.5, 1),
  right: new Flipper(...table.flippers.rightPivot, table.flippers.length, 0.55, -0.5, -1),
};

// --- Ramp path, measured once so the pearl can ride it at a steady pace.
const rampSegLens = [];
let rampTotal = 0;
for (let i = 1; i < RAMP_PATH.length; i++) {
  const d = Math.hypot(RAMP_PATH[i][0] - RAMP_PATH[i - 1][0], RAMP_PATH[i][1] - RAMP_PATH[i - 1][1]);
  rampSegLens.push(d);
  rampTotal += d;
}
function rampPoint(dist) {
  let d = clamp(dist, 0, rampTotal);
  for (let i = 0; i < rampSegLens.length; i++) {
    if (d <= rampSegLens[i]) {
      const t = rampSegLens[i] === 0 ? 0 : d / rampSegLens[i];
      const [ax, ay] = RAMP_PATH[i];
      const [bx, by] = RAMP_PATH[i + 1];
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    }
    d -= rampSegLens[i];
  }
  return RAMP_PATH[RAMP_PATH.length - 1];
}

// --- Game state.
const state = {
  mode: 'title', // title | serve | play | over
  paused: false,
  time: 0,
  score: 0,
  highScore: 0,
  ballNumber: 1,
  multiplier: 1,
  lanes: [false, false, false, false],
  skillLane: 1,
  skillShotOpen: false,
  charge: 0,
  charging: false,
  chargeDir: 1,
  launchAt: -99,
  orbitArmed: false,
  rampHits: 0,
  fever: 0,
  banner: null,
  laneCooldown: 0,
  guideCooldown: 0,
  rng: 7,
};

try {
  state.highScore = Number(localStorage.getItem('lantern-reef-high') || 0) || 0;
} catch {
  state.highScore = 0;
}

function nextRandom() {
  state.rng = (state.rng * 1664525 + 1013904223) >>> 0;
  return state.rng / 4294967296;
}

function showBanner(text, sub = '', color = '#fef08a', ttl = 1.8) {
  state.banner = { text, sub, color, age: 0, ttl };
}

function addScore(base) {
  const feverBoost = state.fever > 0 ? 2 : 1;
  state.score += base * state.multiplier * feverBoost;
}

function resetBallFeatures() {
  state.lanes = [false, false, false, false];
  state.multiplier = 1;
  for (const target of table.targets) target.down = false;
  state.skillLane = Math.floor(nextRandom() * 4);
}

function serve() {
  resetBallFeatures();
  ball.place(table.plunger.x, table.plunger.restY);
  state.mode = 'serve';
  state.charge = 0;
  state.charging = false;
  state.skillShotOpen = false;
  state.orbitArmed = false;
}

function startGame() {
  state.score = 0;
  state.ballNumber = 1;
  state.rampHits = 0;
  state.fever = 0;
  for (const star of table.stars) star.lit = false;
  audio.start();
  serve();
  showBanner('LANTERN REEF', 'light the lanes, ride the ramp', '#5eead4');
}

function launch() {
  const power = state.charge;
  ball.vy = -(1120 + 680 * power);
  ball.vx = 0;
  state.mode = 'play';
  state.launchAt = state.time;
  state.orbitArmed = true;
  state.skillShotOpen = true;
  audio.launch(power);
}

function endBall() {
  const litLanes = state.lanes.filter(Boolean).length;
  const downTargets = table.targets.filter((t) => t.down).length;
  const bonus = (litLanes * 250 + downTargets * 250) * state.multiplier;
  if (bonus > 0) state.score += bonus;
  if (state.ballNumber >= 3) {
    state.mode = 'over';
    if (state.score > state.highScore) {
      state.highScore = state.score;
      try {
        localStorage.setItem('lantern-reef-high', String(state.highScore));
      } catch { /* private mode: the tide forgets */ }
    }
    audio.gameOver();
  } else {
    state.ballNumber += 1;
    serve();
  }
}

function drain() {
  ball.active = false;
  const sinceLaunch = state.time - state.launchAt;
  if (sinceLaunch < 6) {
    // Ball save: the reef gives the pearl back.
    showBanner('BALL SAVED', 'the reef returns your pearl', '#2ee6a8');
    audio.saved();
    serve();
    return;
  }
  audio.drain();
  showBanner('DRAINED', '', '#fda4af', 1.2);
  endBall();
}

function lightLane(i, ballY) {
  if (state.skillShotOpen) {
    state.skillShotOpen = false;
    if (i === state.skillLane) {
      addScore(SCORES.skillShot);
      showBanner('SKILL SHOT', `+${SCORES.skillShot * state.multiplier}`, '#ffd166');
      audio.fever();
    }
  }
  if (!state.lanes[i]) {
    state.lanes[i] = true;
    addScore(SCORES.lane);
    audio.lane();
    if (state.lanes.every(Boolean)) {
      state.multiplier = Math.min(5, state.multiplier + 1);
      state.lanes = [false, false, false, false];
      showBanner('REEF LIT', `multiplier x${state.multiplier}`, '#2ee6a8');
    }
  }
  void ballY;
}

function startRamp() {
  ball.onRamp = true;
  ball.rampT = 0;
  state.rampHits += 1;
  addScore(SCORES.ramp);
  audio.ramp();
  if (state.rampHits >= 3 && state.fever <= 0) {
    state.fever = 25;
    state.rampHits = 0;
    showBanner('PEARL FEVER', 'double scoring for 25 seconds', '#ef476f', 2.4);
    audio.fever();
  } else {
    showBanner('CONCH RAMP', `+${SCORES.ramp * state.multiplier}`, '#5eead4', 1.4);
  }
}

function stepPhysics(dt) {
  // Flippers always track their keys, even between balls.
  flippers.left.update(dt);
  flippers.right.update(dt);
  if (!ball.active || state.mode !== 'play') return;

  if (ball.onRamp) {
    ball.rampT += (dt * 380) / rampTotal;
    const [x, y] = rampPoint(ball.rampT * rampTotal);
    ball.x = x;
    ball.y = y;
    if (ball.rampT >= 1) {
      ball.onRamp = false;
      ball.vx = 150;
      ball.vy = 240;
    }
    return;
  }

  const prevY = ball.y;
  const prevX = ball.x;
  ball.vy += GRAVITY * dt;
  ball.vx *= 0.999;
  ball.vy *= 0.999;
  const maxV = 1750;
  const sp = ball.speed();
  if (sp > maxV) {
    ball.vx = (ball.vx / sp) * maxV;
    ball.vy = (ball.vy / sp) * maxV;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Orbit: a launched pearl that sweeps past the gate into the playfield.
  if (state.orbitArmed && prevX >= 415 && ball.x < 415 && ball.y < 250) {
    state.orbitArmed = false;
    addScore(SCORES.orbit);
  }

  // Walls, gate, slingshot bodies and drop targets.
  for (const seg of table.walls) hitSegment(ball, seg);
  hitSegment(ball, table.gate);
  for (const sling of table.slings) {
    for (const side of sling.sides) hitSegment(ball, side);
    if (hitSegment(ball, sling.face)) {
      ball.vx += (ball.x < 240 ? 190 : -190);
      ball.vy -= 160;
      sling.flash = 0.3;
      addScore(SCORES.sling);
      audio.sling();
    }
  }
  for (const target of table.targets) {
    if (target.down) continue;
    if (hitSegment(ball, target.seg)) {
      target.down = true;
      ball.vx = -Math.abs(ball.vx) - 90;
      addScore(SCORES.target);
      audio.target();
      if (table.targets.every((t) => t.down)) {
        addScore(SCORES.targetBank);
        showBanner('PEARL BONUS', `+${SCORES.targetBank * state.multiplier}`, '#fb7185', 2.2);
        audio.fever();
        setTimeout(() => table.targets.forEach((t) => (t.down = false)), 4000);
      }
    }
  }

  // Pegs are quiet; bumpers are the loud neighbours.
  for (const peg of table.pegs) hitCircle(ball, peg.x, peg.y, peg.r);
  for (const bumper of table.bumpers) {
    const approach = hitCircle(ball, bumper.x, bumper.y, bumper.r);
    if (approach > 40) {
      const push = 260;
      const dx = ball.x - bumper.x;
      const dy = ball.y - bumper.y;
      const d = Math.hypot(dx, dy) || 1;
      ball.vx += (dx / d) * push;
      ball.vy += (dy / d) * push;
      bumper.flash = 0.35;
      addScore(SCORES.bumper);
      audio.bumper(bumper.hue);
    }
  }

  flippers.left.collide(ball);
  flippers.right.collide(ball);

  // REEF lane sensors: the pearl crossing the lane line on its way down.
  if (state.laneCooldown > 0) state.laneCooldown -= dt;
  if (prevY < LANE_BOTTOM && ball.y >= LANE_BOTTOM && ball.vy > 0 && state.laneCooldown <= 0) {
    for (let i = 0; i < 4; i++) {
      if (ball.x >= LANE_X[i] && ball.x < LANE_X[i + 1]) {
        lightLane(i, ball.y);
        state.laneCooldown = 0.4;
      }
    }
  }

  // Guide (inlane) sensors on the way to a flipper.
  if (state.guideCooldown > 0) state.guideCooldown -= dt;
  if (prevY < 664 && ball.y >= 664 && ball.vy > 0 && state.guideCooldown <= 0) {
    if (ball.x < 150 || (ball.x > 300 && ball.x < 415)) {
      addScore(SCORES.inlane);
      state.guideCooldown = 0.6;
    }
  }

  // Starfish rollovers.
  for (const star of table.stars) {
    if (star.lit) continue;
    const d = Math.hypot(ball.x - star.x, ball.y - star.y);
    if (d < star.r + 9) {
      star.lit = true;
      addScore(SCORES.star);
      audio.star();
      if (table.stars.every((s) => s.lit)) {
        addScore(SCORES.starSet);
        showBanner('STARFISH SET', `+${SCORES.starSet * state.multiplier}`, '#ffb703', 2);
        table.stars.forEach((s) => (s.lit = false));
      }
    }
  }

  // The ramp mouth, in the gap in the left wall.
  if (ball.x < RAMP_ENTRANCE.x && ball.y > RAMP_ENTRANCE.yMin && ball.y < RAMP_ENTRANCE.yMax && ball.vx < 60) {
    startRamp();
    return;
  }

  if (ball.y > 796) drain();
}

// --- Input.
const KEYMAP = {
  left: ['ArrowLeft', 'KeyZ'],
  right: ['ArrowRight', 'Slash'],
  plunge: ['ArrowDown', 'Space'],
};
const held = new Set();

function refreshFlippers() {
  flippers.left.pressed = KEYMAP.left.some((k) => held.has(k)) || pointer.left;
  flippers.right.pressed = KEYMAP.right.some((k) => held.has(k)) || pointer.right;
  if (flippers.left.pressed || flippers.right.pressed) {
    // one soft click per fresh press is handled in the keydown path
  }
}

const pointer = { left: false, right: false, plunge: false };

function setCharging(on) {
  if (state.mode !== 'serve') return;
  if (on && !state.charging) {
    state.charging = true;
  } else if (!on && state.charging) {
    state.charging = false;
    launch();
  }
}

window.addEventListener('keydown', (ev) => {
  audio.unlock();
  if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'Space'].includes(ev.code)) ev.preventDefault();
  if (ev.repeat) return;
  held.add(ev.code);
  if (KEYMAP.left.includes(ev.code) || KEYMAP.right.includes(ev.code)) audio.flipper();
  if (KEYMAP.plunge.includes(ev.code)) setCharging(true);
  if (ev.code === 'Enter') {
    if (state.mode === 'title' || state.mode === 'over') startGame();
  }
  if (ev.code === 'KeyM') audio.muted = !audio.muted;
  if (ev.code === 'KeyP' && (state.mode === 'play' || state.mode === 'serve')) state.paused = !state.paused;
  refreshFlippers();
});
window.addEventListener('keyup', (ev) => {
  held.delete(ev.code);
  if (KEYMAP.plunge.includes(ev.code)) setCharging(false);
  refreshFlippers();
});

function canvasPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  return [
    ((ev.clientX - rect.left) / rect.width) * 480,
    ((ev.clientY - rect.top) / rect.height) * 800,
  ];
}
canvas.addEventListener('pointerdown', (ev) => {
  audio.unlock();
  if (state.mode === 'title' || state.mode === 'over') {
    startGame();
    return;
  }
  const [x, y] = canvasPoint(ev);
  if (x > 415 && y > 400) {
    pointer.plunge = true;
    setCharging(true);
  } else if (x < 240) {
    pointer.left = true;
    audio.flipper();
  } else {
    pointer.right = true;
    audio.flipper();
  }
  refreshFlippers();
});
window.addEventListener('pointerup', () => {
  pointer.left = false;
  pointer.right = false;
  if (pointer.plunge) {
    pointer.plunge = false;
    setCharging(false);
  }
  refreshFlippers();
});

// --- Screenshot staging: ?shot=start|play|ramp|end renders a real frame of
// the game in a staged state, the same trick the kit's own starter uses.
function stageShot(kind) {
  state.highScore = Math.max(state.highScore, 48320);
  if (kind === 'start') {
    state.mode = 'title';
    ball.place(table.plunger.x, table.plunger.restY);
  } else if (kind === 'play') {
    state.mode = 'play';
    state.score = 12450;
    state.ballNumber = 2;
    state.multiplier = 3;
    state.lanes = [true, true, false, true];
    table.stars[0].lit = true;
    table.stars[1].lit = true;
    table.stars[3].lit = true;
    table.targets[1].down = true;
    ball.place(196, 268);
    ball.trail = [[150, 210], [168, 232], [184, 250], [196, 268]];
    table.bumpers[1].flash = 0.9;
    showBanner('JELLYFISH!', '+300', '#7dd3fc', 999);
  } else if (kind === 'ramp') {
    state.mode = 'play';
    state.score = 27800;
    state.ballNumber = 2;
    state.multiplier = 4;
    state.lanes = [true, true, true, true];
    state.fever = 18;
    table.stars.forEach((s) => (s.lit = true));
    table.targets[0].down = true;
    table.targets[2].down = true;
    ball.place(...rampPoint(rampTotal * 0.55));
    ball.onRamp = true;
    ball.trail = [[120, 150], [170, 122], [225, 112], [280, 116]];
    showBanner('CONCH RAMP', '+3000', '#5eead4', 999);
  } else if (kind === 'end') {
    state.mode = 'over';
    state.score = 48320;
    state.ballNumber = 3;
    ball.active = false;
  }
}

// --- Main loop: fixed-step physics, one render per frame.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(shot);
} else {
  ball.place(table.plunger.x, table.plunger.restY);
}

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 240;

function frame(now) {
  const dtMs = Math.min(50, now - last);
  last = now;
  const dt = dtMs / 1000;
  if (!state.paused) state.time += dt;
  if (state.banner) {
    state.banner.age += dt;
    if (state.banner.age > state.banner.ttl) state.banner = null;
  }
  for (const b of table.bumpers) if (b.flash > 0) b.flash = Math.max(0, b.flash - dt);
  for (const s of table.slings) if (s.flash > 0) s.flash = Math.max(0, s.flash - dt);
  if (state.fever > 0 && state.mode === 'play' && !shot) state.fever = Math.max(0, state.fever - dt);
  if (state.charging) {
    state.charge += state.chargeDir * dt * 1.15;
    if (state.charge >= 1) {
      state.charge = 1;
      state.chargeDir = -1;
    } else if (state.charge <= 0) {
      state.charge = 0;
      state.chargeDir = 1;
    }
  }
  if (!shot && !state.paused) {
    accumulator += dt;
    while (accumulator >= STEP) {
      stepPhysics(STEP);
      accumulator -= STEP;
      if (state.mode !== 'play' && state.mode !== 'serve') break;
    }
    // Keep a short trail for the renderer's motion smear.
    if (ball.active && state.mode === 'play') {
      ball.trail.push([ball.x, ball.y]);
      if (ball.trail.length > 7) ball.trail.shift();
    } else if (ball.trail.length) {
      ball.trail.shift();
    }
  }
  renderer.draw({
    mode: state.paused ? 'paused' : state.mode,
    time: state.time,
    table,
    ball,
    flippers,
    score: state.score,
    highScore: state.highScore,
    ballNumber: state.ballNumber,
    multiplier: state.multiplier,
    lanes: state.lanes,
    skillLane: state.skillLane,
    charge: state.charge,
    fever: state.fever,
    ballSave: state.mode === 'play' && state.time - state.launchAt < 6,
    banner: state.banner,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
