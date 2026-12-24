// The world behind the game: a walk through Boston that scrolls as your score grows.
// Distances are in smoots, and one point is one smoot. Landmarks are not to scale.
import { TIERS } from './rules.js';

const INK = '#1d2433';
const CREAM = '#f8eed8';
const BRICK = '#b5452f';
const STEPS = [10, 25, 45, 70, 100];
const RAMP = 9;

const LANDMARKS = [
  [8, 'City Hall Plaza', cityHall], [78, 'State House', stateHouse], [150, 'Public Garden', garden],
  [222, 'Copley', copley], [296, 'The Pru', pru], [368, 'Symphony', symphony],
  [440, 'Huntington Ave', campus], [520, 'Fenway', ballpark], [604, 'Mission Hill', tripleDeckers],
  [690, 'Zakim Bridge', zakim],
];
export const STOPS = LANDMARKS.map(([at, name]) => ({ at, name }));
const SKIES = [
  [0, '#7cc4e8', '#fdf0cf'], [250, '#5aa9e0', '#ffe3b0'], [430, '#e8735a', '#ffd08a'],
  [560, '#3d3a78', '#e58a7a'], [700, '#141a3c', '#39407c'],
];

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => {
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(lerp(n(a, i), n(b, i), t))).join()})`;
};

// Safari before 16 has no roundRect.
if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function roundRect(x, y, w, h, r) {
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}

export function createScene(canvas) {
  const c = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0; let H = 0; let S = 7; let ground = 0;
  let base = 0;             // where the slide currently stands
  let signBase = 0;         // signs stay put until the next prompt, so you can see what you cleared
  let home = true;
  let cam = 0;
  let ramp = 1;             // 0 hidden, 1 fully raised
  let lit = 0;              // how many tier signs have been passed
  let signs = 0;            // sign visibility
  let shake = 0; let glow = 0;
  let truck = null;
  let perched = true;       // standing on top of the slide, so a resize must move the cop too
  let round = 0;            // goes up on reset, which abandons any launch still in the air
  let action = null;
  const cop = { x: -RAMP, y: 0, spin: 0, squash: 0, hat: 0 };
  const bits = [];
  let last = performance.now();

  const rampHeight = () => Math.min(105, H * 0.17);
  const top = () => { cop.x = base - RAMP; cop.y = rampHeight() * ramp; };

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = Math.max(6.5, Math.min(11, W / 60));
    if (perched && !action) top();
    ground = H - (home ? Math.min(250, H * 0.42) : H < 520 ? 142 : 178);
  }
  // Resizing clears the canvas, so redraw at once instead of showing a blank frame.
  new ResizeObserver(() => { resize(); draw(performance.now() / 1000); }).observe(canvas);
  resize();

  const sx = (smoot) => W * 0.36 + (smoot - cam) * S;

  function burst(x, y, n, colors, power = 1) {
    if (reduced.matches) return;
    for (let i = 0; i < n; i++) {
      bits.push({ x, y, vx: (Math.random() - 0.5) * 26 * power, vy: (90 + Math.random() * 220) * power, life: 1, size: 3 + Math.random() * 5, color: colors[i % colors.length] });
    }
  }
  // Runs step(0..1) over the given seconds. A new action finishes the previous one.
  function run(seconds, step) {
    action?.finish();
    return new Promise((resolve) => {
      const start = performance.now();
      const me = {
        tick(now) {
          const t = Math.min(1, (now - start) / (seconds * 1000));
          step(t);
          if (t === 1) me.finish();
        },
        finish() { if (action === me) action = null; step(1); resolve(); },
      };
      action = me;
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);   // first, so one bad frame can't stop the game
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    action?.tick(now);
    const target = Math.max(base - 4, cop.x);
    cam += (target - cam) * (reduced.matches ? 1 : Math.min(1, dt * 7));
    shake = Math.max(0, shake - dt * 2.4);
    glow = Math.max(0, glow - dt * 0.45);
    cop.squash = Math.max(0, cop.squash - dt * 6);
    cop.hat += ((cop.y > 34 && signs === 1 && action ? 1 : 0) - cop.hat) * Math.min(1, dt * 9);
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= 420 * dt; b.life -= dt * 0.6;
      if (b.life <= 0 || b.y < 0) bits.splice(i, 1);
    }
    draw(now / 1000);
  }

  function draw(now) {
    const time = reduced.matches ? 0 : now;
    c.save();
    if (shake && !reduced.matches) c.translate(Math.sin(time * 70) * shake * 9, Math.cos(time * 83) * shake * 6);
    sky(time);
    skyline();
    for (const [at, name, art] of LANDMARKS) {
      const x = W / 2 + (at - cam) * S * 0.62;
      if (x < -260 || x > W + 260) continue;
      c.save(); c.translate(x, ground); c.lineWidth = 3; c.strokeStyle = INK; c.lineJoin = 'round';
      art(c);
      c.restore();
    }
    street();
    for (const [at, name] of LANDMARKS) label(W / 2 + (at - cam) * S * 0.62, name);
    if (signs > 0) STEPS.forEach((p, i) => tierSign(sx(signBase + p), TIERS[i + 1], i < lit));
    if (ramp > 0) slide();
    if (truck) storrow();
    officer(sx(cop.x), ground - cop.y, time);
    for (const b of bits) {
      c.globalAlpha = Math.min(1, b.life * 2); c.fillStyle = b.color;
      c.fillRect(sx(b.x), ground - b.y, b.size, b.size);
    }
    c.globalAlpha = 1;
    c.restore();
    if (glow > 0 && !reduced.matches) {   // slow blue and red wash, kept well under flashing limits
      const side = (Math.sin(time * 5) + 1) / 2;
      const g = c.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, `rgba(228,64,95,${0.42 * glow * side})`);
      g.addColorStop(1, `rgba(56,120,255,${0.42 * glow * (1 - side)})`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
  }

  function sky(time) {
    let i = SKIES.findIndex(([at]) => at > cam);
    if (i < 1) i = cam <= 0 ? 1 : SKIES.length - 1;
    const [a, b] = [SKIES[i - 1], SKIES[i]];
    const t = Math.max(0, Math.min(1, (cam - a[0]) / (b[0] - a[0])));
    const g = c.createLinearGradient(0, 0, 0, ground);
    g.addColorStop(0, mix(a[1], b[1], t)); g.addColorStop(1, mix(a[2], b[2], t));
    c.fillStyle = g; c.fillRect(-20, -20, W + 40, H + 40);
    const night = Math.max(0, Math.min(1, (cam - 480) / 150));
    c.fillStyle = '#fff';
    for (let k = 0; k < 34 && night; k++) {
      c.globalAlpha = night * (0.5 + 0.4 * Math.sin(time * 1.3 + k));
      c.fillRect((k * 137) % W, (k * 71) % (ground * 0.6), 2, 2);
    }
    c.globalAlpha = 1;
    const sun = Math.max(0, Math.min(1, cam / 560));
    c.fillStyle = night > 0.6 ? '#f4efdc' : '#ffd25e';
    c.beginPath(); c.arc(W * 0.8, night > 0.6 ? ground * 0.3 : lerp(ground * 0.34, ground * 1.05, sun), 30, 0, 7); c.fill();
    c.fillStyle = `rgba(255,255,255,${0.75 - night * 0.6})`;
    for (let k = 0; k < 5; k++) {
      const x = ((k * 190 + time * 6 - cam * 1.2) % (W + 220) + W + 220) % (W + 220) - 110;
      const y = 60 + (k * 53) % (ground * 0.42);
      c.beginPath(); c.roundRect(x, y, 90, 18, 9); c.roundRect(x + 18, y - 13, 46, 24, 12); c.fill();
    }
  }
  function skyline() {
    c.fillStyle = 'rgba(29,36,51,0.17)';
    for (let k = -1; k < W / 46 + 2; k++) {
      const off = cam * S * 0.2;
      const n = k + Math.floor(off / 46);
      const h = 50 + (((n * 7919) % 97) + 97) % 97;
      c.fillRect(k * 46 - (off % 46), ground - h, 40, h);
    }
  }
  function label(x, name) {
    c.font = '600 14px Barlow, sans-serif'; c.textAlign = 'center';
    const w = c.measureText(name).width + 18;
    c.fillStyle = INK; c.beginPath(); c.roundRect(x - w / 2, ground + 14, w, 23, 4); c.fill();
    c.fillStyle = CREAM; c.fillText(name, x, ground + 30);
  }
  function street() {
    c.fillStyle = INK; c.fillRect(-20, ground, W + 40, 4);
    c.fillStyle = '#d9c9a8'; c.fillRect(-20, ground + 4, W + 40, 38);
    c.fillStyle = BRICK; c.fillRect(-20, ground + 40, W + 40, H);
    c.fillStyle = '#c9583f';
    const off = (cam * S) % 44;
    for (let r = 0; r < 12; r++) {
      for (let x = -66; x < W + 66; x += 44) c.fillRect(x - off + (r % 2) * 22, ground + 42 + r * 15, 40, 11);
    }
  }
  function tierSign(x, tier, on) {
    if (x < -80 || x > W + 80) return;
    const h = 108;
    c.globalAlpha = signs;
    c.fillStyle = INK; c.fillRect(x - 2, ground - h, 4, h);
    c.fillStyle = on ? tier.color : '#e9e2d0'; c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.roundRect(x - 37, ground - h - 34, 74, 62, 6); c.fill(); c.stroke();
    c.textAlign = 'center'; c.fillStyle = INK;
    c.font = '400 20px Bowlby, sans-serif'; c.fillText(tier.points, x, ground - h - 11);
    const words = tier.name.split(' ');
    const last = words.pop();
    c.font = '800 13px Barlow, sans-serif';
    c.fillText(words.join(' '), x, ground - h + 6, 68); c.fillText(last, x, ground - h + 20, 68);
    c.globalAlpha = 1;
  }
  function slide() {
    const h = rampHeight() * ramp;
    const x0 = sx(base - RAMP); const x1 = sx(base);
    c.strokeStyle = INK; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0 - 8, ground); c.lineTo(x0 - 4, ground - h); c.moveTo(x0 + 12, ground); c.lineTo(x0 + 8, ground - h * 0.92); c.stroke();
    c.lineWidth = 3;
    for (let y = 16; y < h; y += 16) { c.beginPath(); c.moveTo(x0 - 6, ground - y); c.lineTo(x0 + 10, ground - y); c.stroke(); }
    for (const [w, col] of [[17, INK], [11, '#dfe6ea'], [4, '#fff']]) {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(x0, ground - h);
      c.bezierCurveTo(lerp(x0, x1, 0.45), ground - h * 0.85, lerp(x0, x1, 0.5), ground - 6, x1, ground - 8); c.stroke();
    }
  }
  function storrow() {
    const bx = Math.min(sx(base) + 140, W - 98); const y = ground - 78;
    const drop = Math.min(1, truck.t * 4);
    c.save(); c.translate(0, (1 - drop) * -H);
    c.fillStyle = '#8f8574'; c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.rect(bx, y - 34, 96, 34); c.rect(bx + 66, y, 24, 78); c.fill(); c.stroke();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.rect(bx + 6, y - 28, 84, 21); c.fill(); c.stroke();
    c.fillStyle = INK; c.font = '800 13px Barlow, sans-serif'; c.textAlign = 'center'; c.fillText('CARS ONLY', bx + 48, y - 13);
    c.restore();
    c.strokeStyle = INK; c.lineWidth = 3;
    const p = Math.min(1, Math.max(0, (truck.t - 0.2) / 0.4));
    const x = lerp(-190, bx - 118, p * p);
    c.fillStyle = CREAM; c.beginPath(); c.rect(x, ground - 88, 92, 70); c.fill(); c.stroke();
    c.fillStyle = '#ef7d4f'; c.fillRect(x + 2, ground - 58, 88, 14);
    c.beginPath(); c.rect(x + 92, ground - 58, 34, 40); c.fill(); c.stroke();
    if (p === 1) { c.beginPath(); c.moveTo(x + 92, ground - 88); c.quadraticCurveTo(x + 60, ground - 150, x + 24, ground - 118); c.lineWidth = 6; c.stroke(); }
    c.fillStyle = INK;
    for (const w of [22, 104]) { c.beginPath(); c.arc(x + w, ground - 14, 13, 0, 7); c.fill(); }
  }
  function officer(x, y, time) {
    const flying = action && cop.y > 10;
    const flail = flying && !reduced.matches ? Math.sin(time * 26) : 0;
    c.save(); c.translate(x, y - 27); c.rotate(cop.spin);
    const idle = action || reduced.matches ? 0 : Math.sin(time * 3) * 0.02;
    c.scale(1.1 + cop.squash * 0.25, 1.1 - cop.squash * 0.3 + idle);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const limb = (x1, y1, x2, y2, col, w) => {
      for (const [stroke, width] of [[INK, w + 4], [col, w]]) {
        c.strokeStyle = stroke; c.lineWidth = width;
        c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
      }
    };
    const NAVY = '#2b4a86'; const SKIN = '#e2ab85';
    const kick = flying ? 8 + flail * 5 : 0;
    limb(-5, 8, -7 - kick, 21 - kick * 0.4, '#22355f', 7);
    limb(5, 8, 7 + kick, 21 - kick * 0.4, '#22355f', 7);
    c.fillStyle = INK;
    c.beginPath(); c.ellipse(-5 - kick, 23 - kick * 0.4, 7, 4, 0, 0, 7); c.ellipse(10 + kick, 23 - kick * 0.4, 7, 4, 0, 0, 7); c.fill();
    const wave = flying ? -16 + flail * 7 : 6;
    limb(-10, -8, -20, wave, NAVY, 6); limb(10, -8, 20, flying ? -16 - flail * 7 : 6, NAVY, 6);
    c.fillStyle = SKIN; c.strokeStyle = INK; c.lineWidth = 2.5;
    for (const [hx, hy] of [[-21, wave], [21, flying ? -16 - flail * 7 : 6]]) { c.beginPath(); c.arc(hx, hy, 4, 0, 7); c.fill(); c.stroke(); }
    c.fillStyle = NAVY; c.beginPath(); c.roundRect(-13, -14, 26, 26, 8); c.fill(); c.stroke();
    c.fillStyle = INK; c.fillRect(-12, 5, 24, 5);
    c.fillStyle = '#ffd23f'; c.fillRect(-3, 5, 6, 5);
    c.beginPath(); c.arc(6, -5, 3.5, 0, 7); c.fill(); c.lineWidth = 1.5; c.stroke();
    c.lineWidth = 2.5; c.fillStyle = SKIN; c.beginPath(); c.arc(0, -24, 11, 0, 7); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(1, -25, 1.8, 0, 7); c.arc(7, -25, 1.8, 0, 7); c.fill();
    if (flying) { c.beginPath(); c.ellipse(4, -18, 2.6, 3.6, 0, 0, 7); c.fill(); }
    else { c.lineWidth = 3.5; c.strokeStyle = '#5b3a29'; c.beginPath(); c.moveTo(0, -20); c.quadraticCurveTo(4, -22, 8, -20); c.stroke(); }
    // The hat lifts off in the air and lands a beat late.
    c.save(); c.translate(0, -31 - cop.hat * 20); c.rotate(cop.hat * -0.5);
    c.strokeStyle = INK; c.lineWidth = 2.5; c.fillStyle = NAVY;
    c.beginPath(); c.moveTo(-11, 0); c.lineTo(-15, -8); c.quadraticCurveTo(0, -17, 15, -8); c.lineTo(11, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.roundRect(-10, -2, 25, 4, 2); c.fill();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(2, -7, 2.6, 0, 7); c.fill();
    c.restore(); c.restore();
  }

  requestAnimationFrame(frame);

  return {
    // Pixels the page covers at the top and bottom, so the action stays in the clear space between.
    frame({ top: _top = 0, bottom: _bottom = 0 } = {}) {},
    // Back to the title screen view.
    idle() { this.reset(); home = true; resize(); },
    reset() { round += 1; action?.finish(); perched = true; home = false; resize(); base = 0; signBase = 0; cam = -4; ramp = 1; signs = 0; lit = 0; truck = null; glow = 0; bits.length = 0; cop.spin = 0; top(); },
    // Raise the slide where the officer stands and hop up to the top.
    ready() {
      truck = null; lit = 0; signs = 0; signBase = base; perched = true;
      if (cop.x === base - RAMP) { top(); return Promise.resolve(); }
      const from = cop.x;
      return run(reduced.matches ? 0.01 : 0.55, (t) => {
        ramp = Math.min(1, t * 1.6); signs = 0;
        cop.x = lerp(from, base - RAMP, t);
        cop.y = lerp(0, rampHeight() * ramp, t) + Math.sin(t * Math.PI) * 60;
        cop.spin = 0;
      });
    },
    // Slide down, then bounce from sign to sign until the answer's tier.
    async launch(points, { onSlide, onBounce, onLand }) {
      const quick = reduced.matches;
      const mine = round;
      onSlide?.();
      lit = 0; perched = false;
      if (quick) {   // no flight: straight to the last sign, with one note
        lit = STEPS.indexOf(points) + 1; signs = 1;
        cop.x = base + points; cop.y = 0; cop.spin = 0;
        onBounce?.(lit - 1); onLand?.();
        base += points; ramp = 0;
        return;
      }
      await run(0.5, (t) => {
        const e = t * t;
        signs = t; cop.x = base - RAMP + RAMP * e;
        cop.y = rampHeight() * (1 - e) ** 2 + 6; cop.spin = 0.45 * Math.sin(t * Math.PI);
      });
      if (mine !== round) return;
      let from = 0;
      for (let i = 0; i < STEPS.length && STEPS[i] <= points; i++) {
        const to = STEPS[i]; const start = from; const gap = to - from;
        await run(0.34 + gap * 0.011, (t) => {
          cop.x = base + lerp(start, to, t);
          cop.y = Math.sin(t * Math.PI) * (26 + gap * 3.6);
          cop.spin = i > 1 ? t * Math.PI * 2 : 0;
        });
        if (mine !== round) return;
        cop.spin = 0; cop.squash = 1; lit = i + 1;
        burst(cop.x, 4, 7, ['#d9c9a8', '#fff']);
        onBounce?.(i);
        from = to;
        await run(0.13, () => {});
        if (mine !== round) return;
      }
      onLand?.();
      base += points; ramp = 0;
      if (points === 100) {
        shake = 1; glow = 1;
        burst(cop.x, 30, 90, ['#e4405f', '#4d9de0', '#f2b134', '#3fae6b', '#fff'], 1.7);
      }
    },
    async storrow(onCrash) {
      truck = { t: 0 };
      let hit = false;
      await run(reduced.matches ? 0.01 : 1.15, (t) => {
        truck.t = t;
        if (t >= 0.6 && !hit) { hit = true; shake = 0.9; burst(base + 84 / S, 88, 26, [CREAM, '#ef7d4f', '#8f8574']); onCrash?.(); }
      });
    },
  };
}

// Landmarks: drawn from the ground line up, centred on x = 0.
function box(c, x, y, w, h, fill) { c.fillStyle = fill; c.beginPath(); c.rect(x, -y - h, w, h); c.fill(); c.stroke(); }
function windows(c, x, y, cols, rows, dx, dy, w, h, fill) {
  c.fillStyle = fill;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) c.fillRect(x + i * dx, -y - j * dy - h, w, h);
}
function cityHall(c) {
  for (const x of [-80, -46, -10, 26, 62]) box(c, x, 0, 16, 60, '#b9b1a1');
  box(c, -100, 60, 200, 26, '#cfc7b6'); box(c, -108, 86, 216, 44, '#c4bbaa');
  windows(c, -100, 92, 13, 2, 16, 18, 9, 13, INK);
}
function stateHouse(c) {
  box(c, -95, 0, 190, 62, BRICK); windows(c, -84, 12, 11, 2, 17, 26, 8, 15, CREAM);
  box(c, -36, 0, 72, 76, CREAM);
  for (let i = 0; i < 5; i++) box(c, -32 + i * 14, 26, 6, 44, '#fff');
  c.fillStyle = '#e9b72f'; c.beginPath(); c.arc(0, -76, 34, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
  box(c, -5, 108, 10, 16, '#e9b72f');
}
function garden(c) {
  for (const x of [-90, 84]) {
    box(c, x - 5, 0, 10, 52, '#6b4a36'); c.fillStyle = '#4f9a5d';
    c.beginPath(); c.arc(x, -76, 38, 0, 7); c.fill(); c.stroke();
  }
  c.fillStyle = '#5aa9c9'; c.beginPath(); c.ellipse(0, -4, 74, 12, 0, 0, 7); c.fill(); c.stroke();
  box(c, -44, 10, 72, 12, '#1f7a4d');
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-38, -30, 19, 13, 0, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-50, -36); c.quadraticCurveTo(-70, -58, -52, -66); c.lineWidth = 9; c.stroke(); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke();
}
function copley(c) {
  box(c, 0, 0, 62, 235, '#8cc4de'); windows(c, 6, 6, 5, 15, 11, 15, 8, 11, '#b9e0ef');
  box(c, -84, 0, 74, 54, '#a8704f'); box(c, -64, 54, 34, 34, '#a8704f');
  c.fillStyle = BRICK; c.beginPath(); c.moveTo(-70, -88); c.lineTo(-47, -122); c.lineTo(-24, -88); c.closePath(); c.fill(); c.stroke();
}
function pru(c) {
  box(c, -34, 0, 68, 215, '#7f8f99'); windows(c, -28, 8, 6, 13, 10, 15, 6, 10, '#f4e3a8');
  box(c, -34, 215, 68, 16, INK); box(c, -3, 231, 6, 44, INK); box(c, -92, 0, 50, 70, '#c8b99b');
}
function symphony(c) {
  box(c, -88, 0, 176, 84, BRICK); box(c, -58, 0, 116, 60, CREAM);
  for (let i = 0; i < 6; i++) box(c, -53 + i * 20, 0, 7, 54, '#fff');
  c.fillStyle = CREAM; c.beginPath(); c.moveTo(-66, -62); c.lineTo(0, -98); c.lineTo(66, -62); c.closePath(); c.fill(); c.stroke();
}
function campus(c) {
  box(c, -100, 0, 128, 78, '#d8cbb0'); windows(c, -90, 10, 8, 3, 15, 23, 8, 15, INK);
  box(c, 34, 0, 66, 128, '#9fb7bf'); windows(c, 40, 8, 4, 8, 14, 15, 10, 10, '#e2eef0');
  box(c, -52, 0, 28, 38, BRICK);
}
function ballpark(c) {
  for (const x of [-96, 90]) { box(c, x, 0, 6, 170, INK); box(c, x - 20, 150, 46, 26, '#f8f3dc'); }
  box(c, -88, 0, 176, 92, '#2c6b4a'); box(c, -58, 14, 116, 34, '#1f4e37');
  windows(c, -50, 20, 9, 2, 12, 13, 8, 8, CREAM);
}
function tripleDeckers(c) {
  [['#e3b34d', -98], ['#7fa8b8', -30], ['#c96a52', 38]].forEach(([col, x]) => {
    box(c, x, 0, 58, 108, col); box(c, x - 4, 108, 66, 9, CREAM);
    for (let i = 0; i < 3; i++) { box(c, x + 4, 6 + i * 34, 28, 20, CREAM); windows(c, x + 40, 9 + i * 34, 1, 1, 0, 0, 11, 17, INK); }
  });
}
function zakim(c) {
  c.lineWidth = 1.5;
  for (let i = 1; i < 9; i++) { c.beginPath(); c.moveTo(0, -205 + i * 9); c.lineTo(-i * 17, -34); c.moveTo(0, -205 + i * 9); c.lineTo(i * 17, -34); c.stroke(); }
  c.lineWidth = 3; box(c, -160, 24, 320, 11, '#c9c2b2');
  c.fillStyle = CREAM; c.beginPath(); c.moveTo(-28, 0); c.lineTo(-5, -170); c.lineTo(0, -240); c.lineTo(5, -170); c.lineTo(28, 0); c.lineTo(16, 0); c.lineTo(0, -140); c.lineTo(-16, 0); c.closePath(); c.fill(); c.stroke();
}
