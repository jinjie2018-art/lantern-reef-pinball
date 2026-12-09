// Lantern Reef Pinball — canvas rendering.
//
// A deep-sea table: navy water, shafts of light, a sandy floor, coral and
// anemones around the edges, and every insert lit like a bioluminescent
// creature. All decoration is generated from a fixed seed, so the table
// looks the same on every load (and in every screenshot).

import { VIEW_W, VIEW_H, LANE_X, LANE_LETTERS, LANE_BOTTOM, RAMP_PATH } from './table.js';
import { BALL_R } from './physics.js';

// Small deterministic random source for the reef decoration.
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Pre-grown coral branches: arrays of [x, y] points along each branch.
function growCorals() {
  const rand = lcg(20261208);
  const corals = [];
  const bases = [
    [44, 640, -0.5], [64, 700, -0.9], [392, 660, 0.6], [404, 716, 0.9],
    [52, 210, -0.4], [398, 470, 0.5], [70, 520, -0.7],
  ];
  for (const [bx, by, lean] of bases) {
    const branches = [];
    const count = 3 + (rand() * 3 | 0);
    for (let b = 0; b < count; b++) {
      const pts = [[bx, by]];
      let x = bx;
      let y = by;
      let dir = -Math.PI / 2 + lean + (rand() - 0.5) * 0.9;
      const steps = 4 + (rand() * 4 | 0);
      for (let i = 0; i < steps; i++) {
        const stepLen = 9 + rand() * 10;
        x += Math.cos(dir) * stepLen;
        y += Math.sin(dir) * stepLen;
        dir += (rand() - 0.5) * 0.7;
        pts.push([x, y]);
      }
      branches.push(pts);
    }
    corals.push(branches);
  }
  return corals;
}

const CORALS = growCorals();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw(view) {
    const { ctx } = this;
    const t = view.time;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    this.drawCabinet(ctx);
    this.drawPlayfield(ctx, t);
    this.drawLanes(ctx, view);
    this.drawRampTrack(ctx);
    this.drawWalls(ctx, view.table);
    this.drawStars(ctx, view.table, t);
    this.drawTargets(ctx, view.table, t);
    this.drawSlings(ctx, view.table, t);
    this.drawBumpers(ctx, view.table, t);
    this.drawPlunger(ctx, view);
    this.drawFlippers(ctx, view);
    if (view.ball.active) this.drawBall(ctx, view.ball, t);
    this.drawHud(ctx, view);
    if (view.banner) this.drawBanner(ctx, view.banner, t);
    if (view.mode === 'title') this.drawTitle(ctx, t);
    if (view.mode === 'over') this.drawGameOver(ctx, view, t);
    if (view.mode === 'paused') this.drawPaused(ctx);
  }

  drawCabinet(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#123a5e');
    g.addColorStop(0.5, '#0a2340');
    g.addColorStop(1, '#061527');
    ctx.fillStyle = g;
    roundRect(ctx, 4, 4, VIEW_W - 8, VIEW_H - 8, 26);
    ctx.fill();
    ctx.strokeStyle = '#2ee6a8';
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawPlayfield(ctx, t) {
    const g = ctx.createLinearGradient(0, 80, 0, VIEW_H - 20);
    g.addColorStop(0, '#0d3b5c');
    g.addColorStop(0.55, '#082842');
    g.addColorStop(1, '#0a1f33');
    ctx.fillStyle = g;
    roundRect(ctx, 18, 66, 444, 716, 20);
    ctx.fill();
    // Shafts of light from the surface.
    ctx.save();
    ctx.globalAlpha = 0.05 + 0.015 * Math.sin(t * 0.4);
    ctx.fillStyle = '#bfefff';
    for (const [x, w] of [[90, 46], [210, 64], [330, 40]]) {
      ctx.beginPath();
      ctx.moveTo(x, 70);
      ctx.lineTo(x + w, 70);
      ctx.lineTo(x + w + 70, 500);
      ctx.lineTo(x + 40, 500);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Sandy floor.
    const sand = ctx.createLinearGradient(0, 730, 0, 782);
    sand.addColorStop(0, 'rgba(214, 186, 130, 0)');
    sand.addColorStop(1, 'rgba(214, 186, 130, 0.35)');
    ctx.fillStyle = sand;
    ctx.fillRect(24, 726, 432, 56);
    // Rising bubbles.
    ctx.fillStyle = 'rgba(190, 240, 255, 0.35)';
    for (let i = 0; i < 14; i++) {
      const bx = 40 + ((i * 67) % 380);
      const by = 760 - ((t * (12 + (i % 5) * 5) + i * 130) % 640);
      const br = 1.6 + (i % 3);
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    // Coral silhouettes.
    ctx.lineCap = 'round';
    for (const branches of CORALS) {
      for (const pts of branches) {
        ctx.strokeStyle = 'rgba(255, 111, 145, 0.5)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y);
        ctx.stroke();
        const [ex, ey] = pts[pts.length - 1];
        ctx.fillStyle = 'rgba(255, 170, 190, 0.8)';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawLanes(ctx, view) {
    const { table } = view;
    for (let i = 0; i < 4; i++) {
      const x0 = LANE_X[i] + 5;
      const x1 = LANE_X[i + 1] - 5;
      const cx = (x0 + x1) / 2;
      const lit = view.lanes[i];
      const isTarget = view.skillLane === i && view.mode === 'serve';
      const blink = isTarget && Math.sin(view.time * 7) > -0.2;
      ctx.save();
      ctx.fillStyle = lit ? 'rgba(46, 230, 168, 0.85)' : 'rgba(24, 84, 110, 0.75)';
      if (blink && !lit) ctx.fillStyle = 'rgba(255, 209, 102, 0.9)';
      roundRect(ctx, x0, 168, x1 - x0, 34, 8);
      ctx.fill();
      if (lit || blink) {
        ctx.shadowColor = lit ? '#2ee6a8' : '#ffd166';
        ctx.shadowBlur = 16;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = lit || blink ? '#04263a' : '#9fd8e8';
      ctx.font = '700 21px "Avenir Next", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(LANE_LETTERS[i], cx, 186);
      ctx.restore();
    }
    void table;
  }

  drawRampTrack(ctx) {
    // The conch ramp rides above the playfield on two rails and a bed of
    // translucent shell.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
    ctx.lineWidth = 17;
    ctx.shadowColor = 'rgba(94, 234, 212, 0.55)';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    RAMP_PATH.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Shell-pink chevrons point the way up the ramp.
    ctx.fillStyle = 'rgba(253, 224, 255, 0.85)';
    for (let i = 1; i < RAMP_PATH.length - 1; i += 2) {
      const [x, y] = RAMP_PATH[i];
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(153, 246, 228, 0.85)';
    ctx.lineWidth = 2.4;
    for (const off of [-8, 8]) {
      ctx.beginPath();
      RAMP_PATH.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y + off) : ctx.lineTo(x, y + off)));
      ctx.stroke();
    }
    // Entrance sign.
    ctx.fillStyle = '#5eead4';
    ctx.font = '700 11px "Avenir Next", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CONCH RAMP', 40, 396);
    ctx.restore();
  }

  drawWalls(ctx, table) {
    ctx.save();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(56, 189, 248, 0.7)';
    ctx.shadowBlur = 5;
    const drawSeg = (s) => {
      ctx.beginPath();
      ctx.moveTo(s.ax, s.ay);
      ctx.lineTo(s.bx, s.by);
      ctx.stroke();
    };
    for (const s of table.walls) drawSeg(s);
    drawSeg(table.gate);
    for (const p of table.pegs) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
    }
    ctx.restore();
  }

  drawStars(ctx, table, t) {
    for (const star of table.stars) {
      ctx.save();
      ctx.translate(star.x, star.y);
      ctx.rotate(t * 0.3 + star.x);
      ctx.fillStyle = star.lit ? '#ffb703' : 'rgba(255, 183, 3, 0.4)';
      if (star.lit) {
        ctx.shadowColor = '#ffb703';
        ctx.shadowBlur = 12;
      }
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? star.r : star.r * 0.45;
        const a = (i / 10) * Math.PI * 2;
        ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawTargets(ctx, table, t) {
    for (const target of table.targets) {
      const { seg } = target;
      ctx.save();
      if (target.down) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 4;
      } else {
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 9;
        ctx.shadowColor = '#fb7185';
        ctx.shadowBlur = 8 + 3 * Math.sin(t * 3 + target.index);
      }
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(seg.ax, seg.ay);
      ctx.lineTo(seg.bx, seg.by);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawSlings(ctx, table, t) {
    for (const sling of table.slings) {
      ctx.save();
      ctx.beginPath();
      sling.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 552, 0, 604);
      g.addColorStop(0, '#f59e0b');
      g.addColorStop(1, '#b45309');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 220, 150, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      if (sling.flash > 0) {
        ctx.globalAlpha = Math.min(1, sling.flash * 3);
        ctx.fillStyle = '#fde68a';
        ctx.fill();
      }
      ctx.restore();
    }
    void t;
  }

  drawBumpers(ctx, table, t) {
    for (const b of table.bumpers) {
      ctx.save();
      // Tentacles: wavy lines hanging from the dome, swaying with time.
      ctx.strokeStyle = `hsla(${b.hue}, 90%, 72%, 0.75)`;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const tx = b.x + i * 9;
        ctx.beginPath();
        ctx.moveTo(tx, b.y + b.r * 0.55);
        for (let s = 1; s <= 3; s++) {
          ctx.lineTo(tx + Math.sin(t * 3 + i * 1.3 + s * 1.1) * 4, b.y + b.r * 0.55 + s * 9);
        }
        ctx.stroke();
      }
      // Dome.
      const flash = b.flash > 0 ? b.flash : 0;
      const g = ctx.createRadialGradient(b.x - 8, b.y - 10, 4, b.x, b.y, b.r + 6);
      g.addColorStop(0, `hsla(${b.hue}, 100%, ${78 + flash * 20}%, 1)`);
      g.addColorStop(0.7, `hsla(${b.hue}, 92%, ${58 + flash * 22}%, 1)`);
      g.addColorStop(1, `hsla(${b.hue}, 90%, 40%, 1)`);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.shadowColor = `hsl(${b.hue}, 95%, 65%)`;
      ctx.shadowBlur = 14 + flash * 30;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Eyes: two sleepy dots that make the jellyfish a character.
      ctx.fillStyle = 'rgba(4, 30, 46, 0.85)';
      for (const ex of [-8, 8]) {
        ctx.beginPath();
        ctx.arc(b.x + ex, b.y - 4, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawPlunger(ctx, view) {
    const { table } = view;
    const p = table.plunger;
    ctx.save();
    // Lane shading.
    ctx.fillStyle = 'rgba(2, 12, 24, 0.45)';
    ctx.fillRect(423, 250, 24, 478);
    // Spring: compressed as the player charges the shot.
    const charge = view.mode === 'serve' ? view.charge : 0;
    const coils = 6;
    const topY = 742;
    const bottomY = 772;
    const springTop = topY + charge * 16;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= coils * 2; i++) {
      const y = springTop + ((bottomY - springTop) * i) / (coils * 2);
      const x = p.x + (i % 2 === 0 ? -7 : 7);
      ctx[i === 0 ? 'moveTo' : 'lineTo'](x, y);
    }
    ctx.stroke();
    // Charge meter on the cabinet edge.
    if (view.mode === 'serve') {
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      roundRect(ctx, 458, 560, 8, 170, 4);
      ctx.fill();
      const cg = ctx.createLinearGradient(0, 730, 0, 560);
      cg.addColorStop(0, '#2ee6a8');
      cg.addColorStop(0.75, '#ffd166');
      cg.addColorStop(1, '#ef476f');
      ctx.fillStyle = cg;
      const h = 170 * charge;
      roundRect(ctx, 458, 730 - h, 8, h, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  drawFlippers(ctx, view) {
    for (const f of [view.flippers.left, view.flippers.right]) {
      const [tx, ty] = f.tip();
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 13;
      ctx.shadowColor = 'rgba(255, 209, 102, 0.65)';
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.moveTo(f.px, f.py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff3d6';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(f.px, f.py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(f.px, f.py, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#e07a2f';
      ctx.fill();
      ctx.restore();
    }
  }

  drawBall(ctx, ball, t) {
    // Trail.
    ctx.save();
    ball.trail.forEach((p, i) => {
      ctx.globalAlpha = (i / ball.trail.length) * 0.25;
      ctx.beginPath();
      ctx.arc(p[0], p[1], BALL_R * (0.4 + 0.5 * (i / ball.trail.length)), 0, Math.PI * 2);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    const r = ball.onRamp ? BALL_R + 2.5 : BALL_R;
    // Shadow.
    ctx.beginPath();
    ctx.ellipse(ball.x + 4, ball.y + r + 5, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    const g = ctx.createRadialGradient(ball.x - 4, ball.y - 5, 2, ball.x, ball.y, r + 2);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#fde9f3');
    g.addColorStop(0.8, '#f9a8d4');
    g.addColorStop(1, '#db2777');
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(249, 168, 212, 0.8)';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
    void t;
  }

  drawHud(ctx, view) {
    ctx.save();
    // Score panel.
    ctx.fillStyle = 'rgba(2, 10, 20, 0.72)';
    roundRect(ctx, 18, 12, 444, 48, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(126, 211, 252, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef9c3';
    ctx.font = '700 30px "Avenir Next", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(view.score).padStart(8, '0'), 30, 37);
    ctx.font = '600 12px "Avenir Next", sans-serif';
    ctx.fillStyle = '#7dd3fc';
    ctx.textAlign = 'right';
    ctx.fillText(`HI ${String(view.highScore).padStart(8, '0')}`, 452, 26);
    ctx.fillStyle = view.multiplier > 1 ? '#ffd166' : '#7dd3fc';
    ctx.font = '700 15px "Avenir Next", sans-serif';
    ctx.fillText(`x${view.multiplier}  BALL ${Math.min(view.ballNumber, 3)}/3`, 452, 46);
    // Pearl Fever meter.
    if (view.fever > 0) {
      ctx.fillStyle = 'rgba(239, 71, 111, 0.25)';
      roundRect(ctx, 118, 64, 244, 7, 3);
      ctx.fill();
      ctx.fillStyle = '#ef476f';
      roundRect(ctx, 118, 64, 244 * Math.min(1, view.fever / 25), 7, 3);
      ctx.fill();
    }
    // Ball-save light above the drain.
    if (view.ballSave) {
      ctx.fillStyle = Math.sin(view.time * 8) > -0.3 ? '#2ee6a8' : 'rgba(46,230,168,0.35)';
      ctx.font = '700 12px "Avenir Next", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BALL SAVE', 225, 762);
    }
    ctx.restore();
  }

  drawBanner(ctx, banner, t) {
    ctx.save();
    const scale = 1 + 0.06 * Math.sin(Math.min(1, banner.age / 0.25) * Math.PI);
    ctx.translate(225, 470);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.min(1, banner.age * 6, (banner.ttl - banner.age) * 2 + 0.4);
    ctx.font = '800 34px "Avenir Next", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = banner.color;
    ctx.shadowBlur = 22;
    ctx.fillStyle = banner.color;
    ctx.fillText(banner.text, 0, 0);
    if (banner.sub) {
      ctx.font = '600 16px "Avenir Next", sans-serif';
      ctx.shadowBlur = 8;
      ctx.fillText(banner.sub, 0, 32);
    }
    ctx.restore();
    void t;
  }

  drawTitle(ctx, t) {
    ctx.save();
    ctx.fillStyle = 'rgba(2, 8, 18, 0.45)';
    ctx.fillRect(18, 66, 444, 716);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5eead4';
    ctx.font = '700 17px "Avenir Next", sans-serif';
    ctx.fillText('W E L C O M E   T O   T H E', 240, 150);
    ctx.font = '800 52px "Avenir Next", sans-serif';
    ctx.shadowColor = '#2ee6a8';
    ctx.shadowBlur = 26 + 8 * Math.sin(t * 2);
    ctx.fillStyle = '#ccfbf1';
    ctx.fillText('LANTERN', 240, 208);
    ctx.fillText('REEF', 240, 262);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 25px "Avenir Next", sans-serif';
    ctx.fillText('P I N B A L L', 240, 306);
    ctx.fillStyle = '#e2f3ff';
    ctx.font = '500 16.5px "Avenir Next", sans-serif';
    const lines = [
      'Light the R E E F lanes to raise your multiplier.',
      'Ride the Conch Ramp. Wake the jellyfish.',
      'Sink all three coral targets for the Pearl Bonus.',
      'Three pearls per game. Chase the glow.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 240, 356 + i * 27));
    ctx.font = '700 19px "Avenir Next", sans-serif';
    ctx.fillStyle = Math.sin(t * 4) > -0.2 ? '#fef08a' : 'rgba(254, 240, 138, 0.4)';
    ctx.fillText('PRESS ENTER OR CLICK TO PLAY', 240, 520);
    ctx.font = '500 14px "Avenir Next", sans-serif';
    ctx.fillStyle = '#9fd8e8';
    ctx.fillText('Z / Left  and  / / Right  flippers - hold SPACE to charge the plunger', 240, 556);
    ctx.fillText('M mute - P pause', 240, 580);
    ctx.restore();
  }

  drawGameOver(ctx, view, t) {
    ctx.save();
    ctx.fillStyle = 'rgba(2, 8, 18, 0.62)';
    ctx.fillRect(18, 66, 444, 716);
    ctx.textAlign = 'center';
    ctx.font = '800 44px "Avenir Next", sans-serif';
    ctx.shadowColor = '#ef476f';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#ffe4e6';
    ctx.fillText('GAME OVER', 240, 250);
    ctx.shadowBlur = 0;
    ctx.font = '600 18px "Avenir Next", sans-serif';
    ctx.fillStyle = '#9fd8e8';
    ctx.fillText('THE TIDE GOES OUT...', 240, 292);
    ctx.font = '800 40px "Avenir Next", sans-serif';
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(String(view.score).padStart(8, '0'), 240, 356);
    ctx.font = '600 17px "Avenir Next", sans-serif';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`HIGH SCORE  ${String(view.highScore).padStart(8, '0')}`, 240, 398);
    if (view.score >= view.highScore && view.score > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '700 18px "Avenir Next", sans-serif';
      ctx.fillText('NEW HIGH SCORE!', 240, 434);
    }
    ctx.font = '700 18px "Avenir Next", sans-serif';
    ctx.fillStyle = Math.sin(t * 4) > -0.2 ? '#fef08a' : 'rgba(254, 240, 138, 0.4)';
    ctx.fillText('PRESS ENTER TO PLAY AGAIN', 240, 520);
    ctx.restore();
  }

  drawPaused(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(2, 8, 18, 0.55)';
    ctx.fillRect(18, 66, 444, 716);
    ctx.font = '800 36px "Avenir Next", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2f3ff';
    ctx.fillText('PAUSED', 240, 420);
    ctx.restore();
  }
}
