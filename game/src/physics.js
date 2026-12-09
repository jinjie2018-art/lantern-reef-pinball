// Lantern Reef Pinball — tiny 2D physics for one pearl ball.
//
// The world is made of line segments (walls, guides, flippers) and circles
// (pegs, bumpers). The ball is a circle. Every step is sub-stepped so a fast
// ball cannot tunnel through a flipper, and every collision resolves the
// position first and the velocity second, which keeps the table stable.

export const BALL_R = 11;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function len(x, y) {
  return Math.hypot(x, y);
}

// Reflect velocity (vx, vy) around the unit normal (nx, ny) with restitution e.
export function reflect(vx, vy, nx, ny, e) {
  const dot = vx * nx + vy * ny;
  if (dot >= 0) return [vx, vy];
  return [vx - (1 + e) * dot * nx, vy - (1 + e) * dot * ny];
}

// Closest point on segment ab to point p; returns [x, y, t].
export function closestOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const denom = abx * abx + aby * aby;
  let t = denom === 0 ? 0 : ((px - ax) * abx + (py - ay) * aby) / denom;
  t = clamp(t, 0, 1);
  return [ax + abx * t, ay + aby * t, t];
}

export class Ball {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.active = false;
    this.onRamp = false;
    this.rampT = 0;
    this.trail = [];
  }

  place(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.active = true;
    this.onRamp = false;
    this.rampT = 0;
    this.trail.length = 0;
  }

  speed() {
    return len(this.vx, this.vy);
  }
}

// A static segment. `bounce` is restitution; `oneWay` segments only collide
// when the ball approaches from the side the normal (nx, ny) points to.
export function segment(ax, ay, bx, by, bounce = 0.35, oneWay = null) {
  const dx = bx - ax;
  const dy = by - ay;
  const l = Math.hypot(dx, dy) || 1;
  return { ax, ay, bx, by, bounce, nx: -dy / l, ny: dx / l, oneWay };
}

// Collide the ball with a segment. Returns true when a hit happened, and the
// segment's surface velocity at the contact point can be passed in for
// moving parts such as flippers.
export function hitSegment(ball, seg, surfVx = 0, surfVy = 0) {
  const [cx, cy] = closestOnSegment(ball.x, ball.y, seg.ax, seg.ay, seg.bx, seg.by);
  let dx = ball.x - cx;
  let dy = ball.y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= BALL_R || d === 0 && false) return false;
  if (d === 0) {
    dx = seg.nx;
    dy = seg.ny;
  } else {
    dx /= d;
    dy /= d;
  }
  if (seg.oneWay) {
    // Only stop a ball coming against the declared normal side.
    const side = (ball.x - seg.ax) * seg.oneWay[0] + (ball.y - seg.ay) * seg.oneWay[1];
    if (side < 0) return false;
  }
  // Push the ball out along the contact normal.
  ball.x = cx + dx * BALL_R;
  ball.y = cy + dy * BALL_R;
  // Velocity relative to the surface, reflected, then the surface's own
  // motion is added back (this is what lets a flipper throw the ball).
  const rvx = ball.vx - surfVx;
  const rvy = ball.vy - surfVy;
  const dot = rvx * dx + rvy * dy;
  if (dot < 0) {
    const [nvx, nvy] = reflect(rvx, rvy, dx, dy, seg.bounce);
    ball.vx = nvx + surfVx;
    ball.vy = nvy + surfVy;
  }
  return true;
}

// Collide the ball with a static circle of radius r at (cx, cy).
// Returns the approach speed when a hit happened, otherwise 0.
export function hitCircle(ball, cx, cy, r) {
  let dx = ball.x - cx;
  let dy = ball.y - cy;
  const rr = BALL_R + r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return 0;
  const d = Math.sqrt(d2) || 0.001;
  dx /= d;
  dy /= d;
  ball.x = cx + dx * rr;
  ball.y = cy + dy * rr;
  const dot = ball.vx * dx + ball.vy * dy;
  if (dot >= 0) return 0;
  const approach = -dot;
  const [nvx, nvy] = reflect(ball.vx, ball.vy, dx, dy, 0.55);
  ball.vx = nvx;
  ball.vy = nvy;
  return approach;
}

// A flipper: a segment swinging around a pivot. `rest` and `up` are angles
// in radians (canvas coords, y down). The flipper sweeps toward `up` while
// pressed and falls back to `rest` when released.
export class Flipper {
  constructor(px, py, length, rest, up, dir) {
    this.px = px;
    this.py = py;
    this.length = length;
    this.rest = rest;
    this.up = up;
    this.dir = dir; // +1 for the left flipper (tip points right), -1 for right
    this.angle = rest;
    this.pressed = false;
    this.angVel = 0;
  }

  tip() {
    return [
      this.px + Math.cos(this.angle) * this.length * this.dir,
      this.py + Math.sin(this.angle) * this.length,
    ];
  }

  update(dt) {
    const target = this.pressed ? this.up : this.rest;
    const speed = this.pressed ? 26 : 15; // rad/s toward the target
    const before = this.angle;
    if (this.angle < target) this.angle = Math.min(target, this.angle + speed * dt);
    else if (this.angle > target) this.angle = Math.max(target, this.angle - speed * dt);
    this.angVel = dt > 0 ? (this.angle - before) / dt : 0;
  }

  // Collide with the ball, adding the tip's swing velocity at the contact.
  collide(ball) {
    const [tx, ty] = this.tip();
    const seg = { ax: this.px, ay: this.py, bx: tx, by: ty, bounce: 0.25, oneWay: null };
    // Surface velocity of the point on the flipper nearest the ball.
    const [cx, cy] = closestOnSegment(ball.x, ball.y, this.px, this.py, tx, ty);
    const rx = cx - this.px;
    const ry = cy - this.py;
    // v = omega x r, with omega along -z for canvas coords scaled by dir.
    const svx = -this.angVel * ry * this.dir;
    const svy = this.angVel * rx * this.dir;
    const hit = hitSegment(ball, seg, svx, svy);
    if (hit && this.angVel < -2) {
      // A rising flipper adds a firm upward shove so shots feel punchy.
      ball.vy -= 130;
    }
    return hit;
  }
}
