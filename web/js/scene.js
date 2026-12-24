// The world behind the game: a walk through Boston that scrolls as your score grows.
// Distances are in smoots, and one point is one smoot. Landmarks are not to scale.
// Heights and drawings are in units; the view decides how many pixels a unit takes,
// so the whole scene grows and shrinks with the space the page leaves clear.
import { TIERS } from './rules.js';

const INK = '#1d2433';
const CREAM = '#f8eed8';
const BRICK = '#b5452f';
const GOLD = '#ffd23f';
const STONE = '#c9c2b2';
const STEPS = [10, 25, 45, 70, 100];
const RAMP = 9;
const PARALLAX = 0.62;
const COP = 88;             // height of the officer, hat included
const CONFETTI = ['#e4405f', '#4d9de0', '#f2b134', '#3fae6b', '#fff'];

const LANDMARKS = [
  [0, 'City Hall Plaza', cityHall], [78, 'State House', stateHouse], [150, 'Public Garden', garden],
  [222, 'Copley', copley], [296, 'The Pru', pru], [368, 'Symphony', symphony],
  [440, 'Huntington Ave', campus], [520, 'Fenway', ballpark], [604, 'Mission Hill', tripleDeckers],
  [690, 'Zakim Bridge', zakim],
];
export const STOPS = LANDMARKS.map(([at, name]) => ({ at, name }));
const SKIES = [
  [0, '#7cc4e8', '#fdf0cf'], [250, '#5aa9e0', '#ffe3b0'], [430, '#e8735a', '#ffd08a'],
  [560, '#3d3a78', '#e58a7a'], [700, '#141a3c', '#39407c'],
];

// Joints, measured from the chest: left elbow, left hand, right elbow, right hand, left foot, right foot.
// `front` draws the arms over the face.
const POSES = {
  stand: { at: [-19, -1, -18, 9, 19, -1, 18, 9, -7, 21, 7, 21], eyes: 'dot', mouth: 'flat' },
  sit: { at: [-19, -17, -23, -28, 19, -17, 24, -28, 13, 13, 20, 15], eyes: 'wide', mouth: 'grin' },
  fly: { at: [-17, -12, -24, -18, 17, -12, 24, -18, -14, 18, 14, 18], eyes: 'wide', mouth: 'o' },
  soar: { at: [-17, -18, -23, -31, 17, -18, 24, -31, -14, 18, 14, 18], eyes: 'happy', mouth: 'grin' },
  // 10: rubs the back of his neck and can't look at you.
  sheepish: { at: [-24, -14, -13, -23, 17, 0, 13, 10, -5, 21, 5, 21], eyes: 'away', mouth: 'wobble', blush: 1, sweat: 1, hat: 0.2 },
  // 25: an iced coffee, obviously.
  coffee: { at: [-20, 0, -12, 7, 20, 0, 24, -9, -7, 21, 7, 21], eyes: 'dot', mouth: 'smile', cup: 1 },
  // 45
  thumb: { at: [-21, 0, -12, 7, 23, 0, 27, -15, -8, 21, 8, 21], eyes: 'wink', mouth: 'smile', thumb: 1 },
  // 70
  fist: { at: [-21, 0, -12, 7, 20, -17, 20, -36, -10, 21, 10, 21], eyes: 'happy', mouth: 'grin' },
  // 100
  legend: { at: [-21, -19, -24, -38, 21, -19, 24, -38, -11, 21, 11, 21], eyes: 'happy', mouth: 'grin', blush: 1 },
  // A missed prompt: watches the truck come, then can't believe it.
  watch: { at: [-19, -1, -18, 9, 21, -9, 14, -34, -7, 21, 7, 21], eyes: 'wide', mouth: 'flat', front: 1 },
  shock: { at: [-23, -13, -13, -25, 23, -13, 13, -25, -8, 21, 8, 21], eyes: 'wide', mouth: 'o', front: 1, sweat: 1 },
};
const LANDED = ['sheepish', 'coffee', 'thumb', 'fist', 'legend'];

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const channels = {};
const rgb = (hex) => (channels[hex] ??= [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
const mix = (a, b, t) => `rgb(${rgb(a).map((v, i) => Math.round(lerp(v, rgb(b)[i], t))).join()})`;
// The chute, as a curve from the platform (t = 0) to the pavement (t = 1). x runs 0..1.
const bezier = (a, b, d, e, t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * d + t ** 3 * e;
const chuteX = (t) => bezier(0, 0.42, 0.5, 1, t);
const chuteY = (h, t) => bezier(h, h * 0.9, 5, 8, t);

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
  const born = performance.now();
  let W = 0; let H = 0;
  let cover = null;         // pixels the page covers, once it has told us
  // What is drawn now, easing toward `goal`. unit: px per unit. art: the same for landmarks.
  // smoot: px per smoot. ground: y of the pavement. roof: y of the top of the clear band.
  let view = null; let goal = null;
  let base = 0;             // where the slide will next stand
  let slideAt = 0;          // where it stands now
  let signBase = 0;         // signs stay put until the next prompt, so you can see what you cleared
  let home = true;
  let cam = -4;
  let ramp = 1;             // 0 hidden, 1 fully raised
  let lit = 0;              // how many tier signs have been passed
  let signs = 0;            // sign visibility
  let shake = 0; let glow = 0;
  let truck = null;
  let perched = true;       // standing on top of the slide, so a resize must move the cop too
  let round = 0;            // goes up on reset, which abandons any launch still in the air
  let action = null;
  let mood = 'stand'; let moodAt = 0;
  let waves = 0;            // confetti still to come after a 100
  let clock = 0;            // seconds, for anything that keeps moving
  const joints = [...POSES.stand.at];
  const kicked = STEPS.map(() => 0);      // how hard each sign is still wobbling
  // aside: 1 once the cop has skidded clear of the sign he landed at
  const cop = { x: -RAMP, y: 0, spin: 0, squash: 0, hat: 0, aside: 0 };
  const bits = [];
  let last = performance.now();

  const rampHeight = () => view.ramp;
  const top = () => { cop.x = base - RAMP; cop.y = rampHeight() * ramp; cop.aside = 0; };
  const feel = (name) => { mood = name; moodAt = clock; };
  // Signs stop shrinking where their lettering would drop under 12px.
  const signScale = (v = view) => Math.max(v.unit, 0.93);

  // Fit the action into the band the page leaves clear.
  function plan() {
    const short = H < 520;
    const t = cover ? cover.top : home ? H * 0.34 : Math.min(230, H * 0.28);
    const b = cover ? cover.bottom : home ? Math.min(210, H * 0.34) : short ? H * 0.25 : 130;
    const clear = Math.max(44, H - t - b);
    const roomy = clamp((clear - 70) / 130);        // a very short band gets a lower slide and no labels
    const below = lerp(5, 44, roomy);
    const need = below + lerp(140, 212, roomy);
    const unit = clamp(Math.min(clear / need, W / 300), 0.2, 3.4);
    const spare = clear - need * unit;
    return {
      unit,
      art: Math.min(unit * 1.4, (clear - below * unit) / 218, (W * 0.88) / 220),
      smoot: Math.max(7 * Math.max(unit, 0.93), Math.min(unit * 11, W / 80)),
      ramp: lerp(48, 104, roomy),
      below,
      ground: H - b - below * unit - Math.min(spare * 0.2, 70),
      roof: H - b - clear,
    };
  }
  function settle(snap) {
    goal = plan();
    if (snap || !view || reduced.matches) view = { ...goal };
    if (perched && !action) top();
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const turned = r.width !== W;
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    settle(turned);
    view.ground = Math.min(view.ground, H - 4);     // a keyboard just opened: start from the new edge
  }
  // Resizing clears the canvas, so redraw at once instead of showing a blank frame.
  new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
  resize();

  const sx = (smoot) => W * 0.36 + (smoot - cam) * view.smoot;
  const copX = () => sx(cop.x) + cop.aside * (37 * signScale() + 30 * view.unit);
  // Highest the cop's feet can go with his hat still in the clear band.
  const ceiling = () => clamp((goal.ground - goal.roof) / goal.unit - COP - 14, 24, 230);

  // Pieces are placed in smoots and units, so they stay with the scene when it rescales.
  function burst(x, y, n, colors, power = 1) {
    if (reduced.matches) return;
    for (let i = 0; i < n; i++) {
      bits.push({ x, y, vx: (Math.random() - 0.5) * 26 * power, vy: (90 + Math.random() * 220) * power, life: 1, size: 3 + Math.random() * 5, turn: Math.random() * 6, color: colors[i % colors.length] });
    }
  }
  // Runs step(0..1) over the given seconds. A new action finishes the previous one.
  function run(seconds, step) {
    action?.finish();
    return new Promise((resolve) => {
      const start = performance.now();
      const me = {
        tick(now) {
          const t = clamp((now - start) / (seconds * 1000));
          step(t);
          if (t === 1) me.finish();
        },
        finish() { if (action === me) action = null; step(1); resolve(); },
      };
      action = me;
    });
  }

  function loop(now) {
    requestAnimationFrame(loop);   // first, so one bad frame can't stop the game
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock = now / 1000;
    const still = reduced.matches;
    for (const k in view) view[k] = still ? goal[k] : Math.abs(goal[k] - view[k]) < 0.001 ? goal[k] : lerp(view[k], goal[k], 1 - Math.exp(-dt * 8));
    if (perched && !action) top();
    action?.tick(now);
    cam += (Math.max(base - 4, cop.x) - cam) * (still ? 1 : Math.min(1, dt * 7));
    shake = Math.max(0, shake - dt * 2.4);
    glow = Math.max(0, glow - dt * 0.45);
    cop.squash = Math.max(0, cop.squash - dt * 6);
    const airborne = mood === 'fly' || mood === 'soar';
    cop.hat += ((airborne && cop.y > 34 ? 1 : 0) - cop.hat) * Math.min(1, dt * 9);
    for (let i = 0; i < kicked.length; i++) kicked[i] = Math.max(0, kicked[i] - dt * 1.5);
    POSES[mood].at.forEach((v, i) => { joints[i] = still ? v : lerp(joints[i], v, Math.min(1, dt * 17)); });
    if (truck?.leaving !== undefined && (truck.leaving += dt * 3) >= 1) truck = null;
    if (waves && clock - moodAt > (3 - waves) * 0.5) {   // later confetti falls in from above
      waves -= 1;
      const wide = (0.42 * W) / view.smoot; const high = (view.ground - view.roof) / view.unit;
      for (let k = 0; k < 40; k++) burst(cop.x + (Math.random() - 0.4) * 2 * wide, high * (0.75 + Math.random() * 0.4), 1, [CONFETTI[k % 5]], 0.2);
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy = Math.max(-150, b.vy - 420 * dt); b.life -= dt * 0.5; b.turn += dt * 7;
      if (b.life <= 0 || b.y < 0) bits.splice(i, 1);
    }
    draw();
  }

  function draw() {
    const time = reduced.matches ? 0 : clock;
    const night = clamp((cam - 480) / 150);
    const { unit, ground, art } = view;
    c.save();
    if (shake && !reduced.matches) c.translate(Math.sin(time * 60) * shake * 7, Math.cos(time * 71) * shake * 5);
    sky(time, night);
    skyline();
    const stops = LANDMARKS.map(([at, name, paint]) => [W / 2 + (at - cam) * view.smoot * PARALLAX, name, paint]);
    for (const [x, , paint] of stops) {
      if (x < -130 * art || x > W + 130 * art) continue;
      c.save(); c.translate(x, ground); c.scale(art, art);
      c.lineWidth = 3; c.strokeStyle = INK; c.lineJoin = 'round';
      paint(c, time, night);
      c.restore();
    }
    if (mood === 'legend') rays(time);
    street();
    // Name plates only where the pavement has room for readable type.
    if (view.below * unit > 26) for (const [x, name] of stops) if (x > -120 && x < W + 120) label(x, name);
    if (signs > 0) STEPS.forEach((p, i) => tierSign(sx(signBase + p), TIERS[i + 1], i, time));
    if (truck) storrow();
    if (ramp > 0) slide();
    officer(time);
    for (const b of bits) {
      c.globalAlpha = Math.min(1, b.life * 2); c.fillStyle = b.color;
      const w = b.size * unit; const h = w * (0.35 + 0.65 * Math.abs(Math.cos(b.turn)));
      c.fillRect(sx(b.x), ground - b.y * unit, w, h);
    }
    c.globalAlpha = 1;
    c.restore();
    if (glow > 0 && !reduced.matches) {   // slow blue and red wash, kept well under flashing limits
      const side = (Math.sin(time * 5) + 1) / 2;
      const g = c.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, `rgba(228,64,95,${0.4 * glow * side})`);
      g.addColorStop(1, `rgba(56,120,255,${0.4 * glow * (1 - side)})`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
  }

  function sky(time, night) {
    const { unit, ground, roof } = view;
    let i = SKIES.findIndex(([at]) => at > cam);
    if (i < 1) i = cam <= 0 ? 1 : SKIES.length - 1;
    const [a, b] = [SKIES[i - 1], SKIES[i]];
    const t = clamp((cam - a[0]) / (b[0] - a[0]));
    const g = c.createLinearGradient(0, 0, 0, ground);
    g.addColorStop(0, mix(a[1], b[1], t)); g.addColorStop(1, mix(a[2], b[2], t));
    c.fillStyle = g; c.fillRect(-20, -20, W + 40, H + 40);
    c.fillStyle = '#fff';
    const dot = clamp(unit * 1.6, 1.5, 4);
    for (let k = 0; k < 40 && night; k++) {
      c.globalAlpha = night * (0.55 + 0.3 * Math.sin(time * 1.3 + k));
      c.fillRect((k * 137.5) % W, (k * 71) % (ground * 0.7), dot, dot);
    }
    c.globalAlpha = 1;
    // Sun and moon keep to the clear band too.
    const tall = ground - roof; const size = clamp(tall * 0.075, 9, 34);
    const moon = night > 0.6;
    c.fillStyle = moon ? '#f4efdc' : '#ffd25e';
    c.beginPath(); c.arc(W * 0.86, moon ? roof + tall * 0.16 : roof + tall * lerp(0.16, 1.15, clamp(cam / 560)), size, 0, 7); c.fill();
    c.fillStyle = `rgba(255,255,255,${0.75 - night * 0.6})`;
    const u = clamp(unit, 0.5, 1.8); const span = W + 240 * u;
    c.beginPath();
    for (let k = 0; k < 5; k++) {
      const x = ((((k * 0.23 * span + time * 5 - cam * 1.2) % span) + span) % span) - 120 * u;
      const y = roof + 16 * u + ((k * 0.37) % 1) * tall * 0.42;
      c.roundRect(x, y, 90 * u, 18 * u, 9 * u); c.roundRect(x + 18 * u, y - 13 * u, 46 * u, 24 * u, 12 * u);
    }
    c.fill();
  }
  function skyline() {
    const { unit, ground, smoot } = view;
    c.fillStyle = 'rgba(29,36,51,0.17)';
    const step = 46 * unit; const off = cam * smoot * 0.2;
    c.beginPath();
    for (let k = -1; k < W / step + 2; k++) {
      const n = k + Math.floor(off / step);
      const h = (40 + ((((n * 7919) % 83) + 83) % 83)) * unit;
      c.rect(k * step - (off - Math.floor(off / step) * step), ground - h, 40 * unit, h);
    }
    c.fill();
  }
  // Cut-paper sunburst behind a 100.
  function rays(time) {
    const grow = reduced.matches ? 1 : 1 - (1 - clamp((clock - moodAt) / 0.45)) ** 3;
    const { unit, ground } = view;
    const r = Math.min(210 * unit, ground - view.roof - 45 * unit) * grow;
    c.save(); c.beginPath(); c.rect(0, 0, W, ground); c.clip();
    c.translate(copX(), ground - 50 * unit); c.rotate(time * 0.12);
    c.fillStyle = 'rgba(255,210,63,0.62)';
    c.beginPath();
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      const far = r * (k % 2 ? 0.8 : 1);
      c.moveTo(0, 0); c.lineTo(Math.cos(a - 0.11) * far, Math.sin(a - 0.11) * far); c.lineTo(Math.cos(a + 0.11) * far, Math.sin(a + 0.11) * far); c.closePath();
    }
    c.fill();
    c.restore();
  }
  function label(x, name) {
    const s = clamp(view.unit, 0.86, 1.5);
    const y = view.ground + Math.max(6, (view.below * view.unit - 23 * s) / 2);
    c.font = `600 ${14 * s}px Barlow, sans-serif`; c.textAlign = 'center';
    const w = c.measureText(name).width + 18 * s;
    c.fillStyle = INK; c.beginPath(); c.roundRect(x - w / 2, y, w, 23 * s, 4 * s); c.fill();
    c.fillStyle = CREAM; c.fillText(name, x, y + 16.4 * s);
  }
  function street() {
    const { ground, unit, smoot, below } = view;
    const curb = ground + (below - 3) * unit;
    c.fillStyle = '#d9c9a8'; c.fillRect(-20, ground, W + 40, curb - ground);
    c.fillStyle = INK; c.fillRect(-20, ground, W + 40, Math.max(2, 4 * unit));
    c.fillStyle = BRICK; c.fillRect(-20, curb, W + 40, H + 20 - curb);
    c.fillStyle = '#c9583f';
    const w = 44 * clamp(unit, 0.6, 2); const h = w * 0.34;
    const off = (((cam * smoot) % w) + w) % w;
    c.beginPath();
    for (let r = 0; curb + r * h < H; r++) {
      for (let x = -w; x < W + w * 1.5; x += w) c.rect(x - off + (r % 2) * w * 0.5, curb + w * 0.05 + r * h, w * 0.91, h * 0.74);
    }
    c.fill();
  }
  function tierSign(x, tier, i, time) {
    const { unit, ground, roof } = view;
    const s = signScale();
    if (x < -60 * s || x > W + 60 * s) return;
    const on = i < lit;
    const clearance = (COP + 4) * unit;     // the panel hangs above a standing cop
    const small = clearance + 66 * s > ground - roof;
    const h = small ? 25 : 62; const w = small ? 46 : 74;
    c.save();
    c.globalAlpha = signs;
    c.translate(x, ground);
    if (!reduced.matches) c.rotate(Math.sin(time * 17) * 0.1 * kicked[i] ** 2);
    c.fillStyle = INK; c.fillRect(-2.5 * unit, -clearance, 5 * unit, clearance);
    c.translate(0, -clearance - h * s); c.scale(s, s);
    c.fillStyle = on ? tier.color : '#e9e2d0'; c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.roundRect(-w / 2, 0, w, h, 6); c.fill(); c.stroke();
    c.textAlign = 'center'; c.fillStyle = INK;
    c.font = `400 ${small ? 16 : 20}px Bowlby, sans-serif`; c.fillText(tier.points, 0, small ? 18.5 : 23);
    if (!small) {
      const words = tier.name.split(' ');
      const tail = words.pop();
      c.font = '800 13px Barlow, sans-serif';
      c.fillText(words.join(' '), 0, 39, 68); c.fillText(tail, 0, 53, 68);
    }
    c.restore();
  }
  function slide() {
    const { unit, ground } = view;
    const h = rampHeight() * ramp;
    const x0 = sx(slideAt - RAMP); const run = (RAMP * view.smoot) / unit;
    if (x0 + run * unit < -20 || x0 > W + 60) return;
    c.save(); c.translate(x0, ground); c.scale(unit, unit);
    c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = INK;
    // Ladder and platform
    c.lineWidth = 5;
    c.beginPath(); c.moveTo(-26, 0); c.lineTo(-20, -h); c.moveTo(4, 0); c.lineTo(0, -h); c.stroke();
    c.lineWidth = 3; c.beginPath();
    for (let y = 15; y < h - 4; y += 15) { c.moveTo(-26 + (6 * y) / h, -y); c.lineTo(4 - (4 * y) / h, -y); }
    c.stroke();
    // Steel chute with a raised lip, curling out at the bottom
    const trace = (lift) => {
      c.beginPath(); c.moveTo(0, -h - lift);
      c.bezierCurveTo(run * 0.42, -h * 0.9 - lift, run * 0.5, -5 - lift, run, -8 - lift);
    };
    for (const [lift, w, col] of [[0, 17, INK], [0, 11, '#c3ced6'], [2.5, 4.5, '#f3f7f9']]) { c.strokeStyle = col; c.lineWidth = w; trace(lift); c.stroke(); }
    c.strokeStyle = INK; c.lineWidth = 3; c.fillStyle = GOLD;
    c.beginPath(); c.roundRect(-28, -h, 32, 7, 2); c.fill(); c.stroke();
    c.restore();
  }
  function storrow() {
    const { unit, ground } = view;
    const out = truck.leaving ?? 0;
    const lettering = clamp(12 / unit, 15, 19);
    const bx = Math.min(sx(slideAt) + 130 * unit, W - 104 * unit);
    const drop = clamp(truck.t * 4) * (1 - out);
    c.save(); c.translate(0, ground); c.scale(unit, unit);
    c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = 3;
    const b = bx / unit;
    const p = clamp((truck.t - 0.2) / 0.4);
    const x = lerp(-190, b - 118, p * p) - out * out * 420;   // backs out in shame
    const hit = p === 1;
    const tip = hit && !reduced.matches ? -0.03 : 0;
    c.save(); c.translate(x, 0); c.rotate(tip);
    // Moving van
    c.fillStyle = CREAM; c.beginPath(); c.rect(0, -92, 92, 76); c.fill(); c.stroke();
    c.fillStyle = '#ef7d4f'; c.fillRect(1.5, -46, 89, 14);
    c.beginPath(); c.moveTo(92, -16); c.lineTo(92, -62); c.lineTo(114, -62); c.lineTo(127, -40); c.lineTo(127, -16); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#cfe6f0'; c.beginPath(); c.moveTo(99, -55); c.lineTo(111, -55); c.lineTo(119, -40); c.lineTo(99, -40); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = INK; c.font = `800 ${lettering}px Barlow, sans-serif`; c.textAlign = 'center'; c.fillText('MOVING DAY', 46, -58, 82);
    if (hit) {   // roof peeled back like a sardine tin
      c.fillStyle = '#6b7280'; c.beginPath(); c.moveTo(91, -92); c.lineTo(50, -92); c.lineTo(62, -84); c.lineTo(70, -92); c.lineTo(80, -83); c.closePath(); c.fill();
      c.lineWidth = 9; c.beginPath(); c.moveTo(48, -93); c.quadraticCurveTo(22, -104, 26, -126); c.quadraticCurveTo(32, -138, 42, -128); c.stroke();
      c.strokeStyle = CREAM; c.lineWidth = 4; c.stroke();
      c.strokeStyle = INK; c.lineWidth = 3;
    }
    for (const w of [22, 106]) {
      c.fillStyle = INK; c.beginPath(); c.arc(w, -13, 13, 0, 7); c.fill();
      c.fillStyle = STONE; c.beginPath(); c.arc(w, -13, 5, 0, 7); c.fill();
    }
    c.restore();
    // Low bridge
    c.translate(0, (1 - drop) * -H / unit);
    c.fillStyle = '#9a907e';
    c.beginPath(); c.rect(b + 68, -80, 24, 80); c.fill(); c.stroke();
    c.beginPath(); c.rect(b, -116, 98, 36); c.fill(); c.stroke();
    c.fillStyle = GOLD; c.beginPath(); c.rect(b + 7, -109, 84, 22); c.fill(); c.stroke();
    c.fillStyle = INK; c.font = `800 ${lettering}px Barlow, sans-serif`; c.textAlign = 'center'; c.fillText('CARS ONLY', b + 49, -92.5, 76);
    c.restore();
  }

  // Small hops after a good landing, dying away.
  function hop(since) {
    if (reduced.matches) return 0;
    const [height, beats] = { thumb: [7, 1], fist: [18, 2], legend: [30, 5] }[mood] ?? [0, 0];
    const t = since / 0.42;
    if (mood === 'shock') return t < 0.7 ? Math.sin((t / 0.7) * Math.PI) * 9 : 0;
    return t < beats ? Math.abs(Math.sin(t * Math.PI)) * height * (1 - t / (beats + 1)) : 0;
  }
  function officer(time) {
    const { unit, ground } = view;
    const pose = POSES[mood];
    const since = clock - moodAt;
    const airborne = mood === 'fly' || mood === 'soar';
    const flail = airborne && !reduced.matches ? Math.sin(time * 26) : 0;
    const cheer = mood === 'legend' && !reduced.matches ? Math.sin(time * 9) * 3 * clamp(3 - since) : 0;
    const calm = !action && !reduced.matches;
    const breathe = calm ? Math.sin(time * 2.2) * 0.012 : 0;
    const sink = mood === 'sit' ? 9 : 0;
    c.save(); c.translate(copX(), ground - (cop.y + hop(since) - sink) * unit); c.scale(unit, unit);
    c.translate(0, -27); c.rotate(cop.spin); c.translate(0, 27);
    c.scale(1.1 + cop.squash * 0.25, 1.1 - cop.squash * 0.3 + breathe);
    c.translate(0, -25);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const NAVY = '#2b4a86'; const SKIN = '#e2ab85';
    const [lex, ley, lhx, lhy, rex, rey, rhx, rhy, lfx, lfy, rfx, rfy] = joints;
    const limb = (x1, y1, mx, my, x2, y2, col, w) => {
      c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(mx, my, x2, y2);
      c.strokeStyle = INK; c.lineWidth = w + 4.5; c.stroke();
      c.strokeStyle = col; c.lineWidth = w; c.stroke();
    };
    const leg = (hip, x, y) => {
      limb(hip, 8, (hip + x) / 2, (8 + y) / 2, x, y, '#22355f', 7);
      c.fillStyle = INK; c.beginPath(); c.ellipse(x + 2, y + 2, 7.5, 4, 0, 0, 7); c.fill();
    };
    leg(-5, lfx - flail * 5, lfy); leg(5, rfx + flail * 5, rfy);
    const arms = () => {
      const hand = (x, y) => { c.fillStyle = SKIN; c.strokeStyle = INK; c.lineWidth = 2.3; c.beginPath(); c.arc(x, y, 4.6, 0, 7); c.fill(); c.stroke(); };
      limb(-10, -7, lex, ley, lhx, lhy + flail * 6 + cheer, NAVY, 6); hand(lhx, lhy + flail * 6 + cheer);
      const y = rhy - flail * 6 - cheer;
      limb(10, -7, rex, rey, rhx, y, NAVY, 6);
      if (pose.cup) {
        c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(rhx + 2, y - 13); c.lineTo(rhx + 5, y - 22); c.stroke();
        c.fillStyle = '#8a5a3a'; c.beginPath(); c.moveTo(rhx - 6, y - 12); c.lineTo(rhx + 7, y - 12); c.lineTo(rhx + 5, y + 6); c.lineTo(rhx - 4, y + 6); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = '#fff'; c.beginPath(); c.roundRect(rhx - 7.5, y - 15, 16, 4.5, 2); c.fill(); c.stroke();
        c.fillStyle = '#f6d9b8'; c.fillRect(rhx - 2.5, y - 8, 4, 4); c.fillRect(rhx + 1.5, y - 4, 3, 3);
      }
      if (pose.thumb) limb(rhx - 1, y - 2, rhx - 1, y - 7, rhx - 2, y - 11, SKIN, 4.4);
      hand(rhx, y);
    };
    if (!pose.front) arms();
    c.fillStyle = NAVY; c.strokeStyle = INK; c.lineWidth = 2.5;
    c.beginPath(); c.roundRect(-13, -14, 26, 26, 8); c.fill(); c.stroke();
    c.fillStyle = INK; c.fillRect(-12, 5, 24, 5);
    c.fillStyle = GOLD; c.fillRect(-3, 5, 6, 5);
    c.beginPath(); c.arc(6, -5, 3.5, 0, 7); c.fill(); c.lineWidth = 1.5; c.stroke();
    c.lineWidth = 2.5; c.fillStyle = SKIN; c.beginPath(); c.arc(0, -25, 13, 0, 7); c.fill(); c.stroke();
    face(pose, time, calm);
    // The hat lifts off in the air and lands a beat late.
    c.save(); c.translate(0, -34 - cop.hat * 14); c.rotate(cop.hat * -0.45 + (pose.hat ?? 0) * (1 - cop.hat));
    c.strokeStyle = INK; c.lineWidth = 2.5; c.fillStyle = NAVY;
    c.beginPath(); c.moveTo(-12, 0); c.lineTo(-17, -8); c.quadraticCurveTo(0, -18, 17, -8); c.lineTo(12, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.roundRect(-12, -2, 28, 4.5, 2); c.fill();
    c.fillStyle = GOLD; c.beginPath(); c.arc(2, -7.5, 2.8, 0, 7); c.fill();
    c.restore();
    if (pose.front) arms();
    if (pose.sweat) {
      c.fillStyle = '#bfe6fb'; c.strokeStyle = INK; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(20, -42); c.quadraticCurveTo(26, -32, 20, -31); c.quadraticCurveTo(14, -32, 20, -42); c.fill(); c.stroke();
    }
    c.restore();
  }
  function face(pose, time, calm) {
    let look = 0.8;                 // -1 left, 1 right
    let shut = false;
    if (mood === 'stand' && calm) {
      const beat = time % 11;       // now and then he checks behind him
      if (beat > 7 && beat < 8.6) look = -0.7;
      shut = time % 4.3 < 0.13;
    } else if (truck) look = clamp((sx(slideAt) - truckNose()) / -120, -1, 1);
    else if (pose.eyes === 'away') look = -0.9;
    const x = look * 3.6; const y = -25;
    c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = 2;
    if (pose.blush) { c.fillStyle = 'rgba(214,72,72,0.5)'; c.beginPath(); c.ellipse(x - 7, y + 5, 3.2, 2.2, 0, 0, 7); c.ellipse(x + 7, y + 5, 3.2, 2.2, 0, 0, 7); c.fill(); c.fillStyle = INK; }
    for (const side of [-1, 1]) {
      const ex = x + side * 4.3;
      c.beginPath();
      if (shut || (pose.eyes === 'wink' && side === 1)) { c.moveTo(ex - 2.4, y); c.lineTo(ex + 2.4, y); c.stroke(); }
      else if (pose.eyes === 'happy') { c.arc(ex, y + 1, 2.7, Math.PI, 0); c.stroke(); }
      else if (pose.eyes === 'wide') {
        c.fillStyle = '#fff'; c.lineWidth = 1.4; c.arc(ex, y - 0.5, 3.7, 0, 7); c.fill(); c.stroke();
        c.fillStyle = INK; c.beginPath(); c.arc(ex + look * 1.4, y - 0.2, 1.7, 0, 7); c.fill(); c.lineWidth = 2;
      } else c.arc(ex, y, 2, 0, 7), c.fill();
      if (pose.eyes === 'away') { c.lineWidth = 1.6; c.beginPath(); c.moveTo(ex - side * 2, y - 5.4); c.lineTo(ex + side * 2.4, y - 3.6); c.stroke(); c.lineWidth = 2; }
    }
    // Moustache, then whatever is going on under it
    c.strokeStyle = '#5b3a29'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x - 5.4, y + 3.8); c.quadraticCurveTo(x - 2.4, y + 6.6, x, y + 4.4); c.quadraticCurveTo(x + 2.4, y + 6.6, x + 5.4, y + 3.8); c.stroke();
    c.strokeStyle = INK; c.lineWidth = 1.9; c.beginPath();
    const my = y + 8.6;
    if (pose.mouth === 'smile') { c.arc(x, my - 2.4, 4, 0.35, Math.PI - 0.35); c.stroke(); }
    else if (pose.mouth === 'grin') { c.fillStyle = '#7c2430'; c.moveTo(x - 5, my - 1.4); c.lineTo(x + 5, my - 1.4); c.quadraticCurveTo(x + 3.6, my + 4, x, my + 4); c.quadraticCurveTo(x - 3.6, my + 4, x - 5, my - 1.4); c.fill(); c.stroke(); }
    else if (pose.mouth === 'o') { c.ellipse(x, my + 0.8, 2.4, 3, 0, 0, 7); c.fill(); }
    else if (pose.mouth === 'wobble') { c.moveTo(x - 3.6, my + 0.8); c.quadraticCurveTo(x - 1.8, my - 1.8, x, my + 0.4); c.quadraticCurveTo(x + 1.8, my + 2.4, x + 3.6, my); c.stroke(); }
    else { c.moveTo(x - 2.4, my); c.lineTo(x + 2.4, my); c.stroke(); }
  }
  const truckNose = () => {
    const stop = Math.min(sx(slideAt) + 130 * view.unit, W - 104 * view.unit);
    return lerp(-60 * view.unit, stop, clamp((truck.t - 0.2) / 0.4) ** 2);
  };

  requestAnimationFrame(loop);

  return {
    // Pixels the page covers at the top and bottom, so the action stays in the clear space between.
    frame({ top: above = 0, bottom: under = 0 } = {}) {
      const px = (v) => (Number.isFinite(v) ? Math.max(0, v) : 0);
      cover = { top: px(above), bottom: px(under) };
      settle(performance.now() - born < 600);   // nothing to ease from while the page is still opening
    },
    // Back to the title screen view.
    idle() { this.reset(); home = true; settle(); },
    reset(at = 0) {          // a resumed game starts from the distance already travelled
      round += 1; action?.finish();
      perched = true; home = false; base = at; slideAt = at; signBase = at; cam = at - 4; ramp = 1; signs = 0; lit = 0;
      truck = null; glow = 0; shake = 0; waves = 0; bits.length = 0; cop.spin = 0; cop.squash = 0; feel('stand');
      settle(); top();
    },
    // Raise the slide where the officer stands and hop up to the top.
    ready() {
      waves = 0; perched = true;
      if (truck) { if (reduced.matches) truck = null; else truck.leaving = 0; }
      feel('stand');
      if (cop.x === base - RAMP) { lit = 0; signs = 0; signBase = base; top(); return Promise.resolve(); }
      const from = cop.x; const aside = cop.aside;
      const lift = Math.min(60, Math.max(0, ceiling() - goal.ramp));
      return run(reduced.matches ? 0.01 : 0.65, (t) => {
        // The old slide and signs clear away first, then the new slide comes up.
        const up = clamp((t - 0.25) / 0.6);
        signs = clamp(1 - t * 4);
        if (up === 0) ramp = Math.min(ramp, 1 - t * 4); else { slideAt = base; ramp = up; }
        if (t === 1) { lit = 0; signBase = base; signs = 0; }
        const j = clamp((t - 0.2) / 0.8);
        cop.x = lerp(from, base - RAMP, j); cop.aside = aside * (1 - j);
        cop.y = rampHeight() * ramp * j + Math.sin(j * Math.PI) * lift;
        cop.spin = 0;
      });
    },
    // Slide down, then bounce from sign to sign until the answer's tier.
    async launch(points, { onSlide, onBounce, onLand }) {
      const quick = reduced.matches;
      const mine = round;
      const tier = STEPS.indexOf(points);
      onSlide?.();
      action?.finish();
      lit = 0; perched = false; signBase = base;
      if (quick) {   // no flight: straight to the last sign, with one note
        lit = tier + 1; signs = 1;
        cop.x = base + points; cop.y = 0; cop.spin = 0; cop.aside = 1; feel(LANDED[tier]);
        onBounce?.(lit - 1); onLand?.();
        base += points;
        return;
      }
      feel('sit');
      await run(0.5, (t) => {
        const e = t * t;
        signs = t; cop.x = base - RAMP + RAMP * chuteX(e);
        cop.y = chuteY(rampHeight(), e) + 4; cop.spin = 0.4 * Math.sin(t * Math.PI);
      });
      if (mine !== round) return;
      let from = 0;
      for (let i = 0; i <= tier; i++) {
        const to = STEPS[i]; const start = from; const gap = to - from;
        const height = ceiling() * lerp(0.46, 1, i / 4);
        feel(i > 2 ? 'soar' : 'fly');
        await run(0.34 + gap * 0.0105, (t) => {
          cop.x = base + lerp(start, to, t);
          cop.y = Math.sin(t * Math.PI) * height;
          cop.spin = i > 1 ? t * Math.PI * 2 : 0;
        });
        if (mine !== round) return;
        cop.spin = 0; cop.squash = 1; lit = i + 1; kicked[i] = 1;
        burst(cop.x, 4, 7, ['#d9c9a8', '#fff']);
        onBounce?.(i);
        from = to;
        if (i === tier) break;
        await run(0.11, () => {});
        if (mine !== round) return;
      }
      onLand?.();
      base += points;
      feel(LANDED[tier]);
      if (points === 45) burst(cop.x, 40, 14, [TIERS[3].color, '#fff', GOLD]);
      if (points === 70) burst(cop.x, 40, 44, CONFETTI, 1.25);
      if (points === 100) {
        shake = 1; glow = 1; waves = 2;
        burst(cop.x, 30, 90, CONFETTI, 1.7);
      }
      // Skid past the sign, so it can be read.
      await run(0.24, (t) => { cop.aside = 1 - (1 - t) ** 2; });
    },
    async storrow(onCrash) {
      action?.finish();
      truck = { t: 0 };
      feel('watch');
      let hit = false;
      await run(reduced.matches ? 0.01 : 1.15, (t) => {
        if (truck) truck.t = t;
        if (t >= 0.6 && !hit) {
          hit = true; shake = 0.9; feel('shock');
          burst(base + (100 * view.unit) / view.smoot, 88, 26, [CREAM, '#ef7d4f', '#9a907e']);
          onCrash?.();
        }
      });
    },
  };
}

// Landmarks: drawn from the ground line up, centred on x = 0, no taller than 215 or wider than 220.
function box(c, x, y, w, h, fill) { c.fillStyle = fill; c.beginPath(); c.rect(x, -y - h, w, h); c.fill(); c.stroke(); }
function shape(c, fill, ...pts) {
  c.fillStyle = fill; c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, -y) : c.moveTo(x, -y)));
  c.closePath(); c.fill(); c.stroke();
}
function windows(c, x, y, cols, rows, dx, dy, w, h, fill) {
  c.fillStyle = fill; c.beginPath();
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) c.rect(x + i * dx, -y - j * dy - h, w, h);
  c.fill();
}
const lamp = (day, night) => mix(day, '#ffdf85', night);     // windows warm up after dark

// Concrete, top-heavy, each upper floor stepping out over the last.
function cityHall(c) {
  box(c, -92, 0, 184, 22, BRICK);
  for (const x of [-84, -56, -20, 16, 44, 72]) box(c, x, 22, 12, 62, '#cfc7b6');
  c.fillStyle = INK; c.fillRect(-82, -80, 164, 6);
  for (const [x, y, w, h] of [[-44, 44, 22, 26], [-6, 36, 20, 36], [30, 50, 22, 24]]) { box(c, x, y, w, h, '#b9b1a1'); c.fillStyle = INK; c.fillRect(x + 5, -y - h + 6, w - 10, h - 11); }
  box(c, -92, 82, 184, 20, '#bdb5a4'); box(c, -100, 102, 200, 20, '#c9c1b0'); box(c, -108, 122, 216, 24, '#d6cebd');
  windows(c, -88, 86, 15, 1, 12, 0, 7, 12, INK); windows(c, -95, 106, 16, 1, 12, 0, 7, 12, INK); windows(c, -102, 127, 17, 1, 12, 0, 7, 14, INK);
}
function stateHouse(c, time, night) {
  box(c, -104, 0, 208, 66, BRICK); box(c, -108, 66, 216, 7, CREAM);
  windows(c, -96, 10, 4, 2, 14, 28, 8, 18, lamp('#f8eed8', night)); windows(c, 46, 10, 4, 2, 14, 28, 8, 18, lamp('#f8eed8', night));
  box(c, -42, 0, 84, 30, BRICK);
  c.fillStyle = INK; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-37 + i * 16, 0); c.lineTo(-37 + i * 16, -14); c.arc(-32 + i * 16, -16, 5, Math.PI, 0); c.lineTo(-27 + i * 16, 0); c.fill(); }
  box(c, -46, 30, 92, 50, '#7d3324');
  for (let i = 0; i < 7; i++) box(c, -44 + i * 13.8, 32, 5, 46, '#fff');
  box(c, -50, 78, 100, 9, CREAM);
  box(c, -40, 87, 80, 16, BRICK); shape(c, CREAM, [-34, 103], [0, 120], [34, 103]);
  box(c, -34, 103, 68, 10, CREAM);
  // The gold dome
  c.fillStyle = '#f0b92b'; c.beginPath(); c.moveTo(-36, -113); c.bezierCurveTo(-38, -172, 38, -172, 36, -113); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = '#a87412'; c.lineWidth = 2; c.beginPath();
  for (const k of [-0.55, 0, 0.55]) { c.moveTo(k * 36, -114); c.quadraticCurveTo(k * 34, -145, k * 10, -156); }
  c.stroke(); c.strokeStyle = INK; c.lineWidth = 3;
  box(c, -8, 156, 16, 15, CREAM); shape(c, '#f0b92b', [-10, 171], [0, 184], [10, 171]);
  c.beginPath(); c.moveTo(0, -184); c.lineTo(0, -194); c.stroke();
}
function garden(c, time) {
  // Footbridge over the lagoon, with its lamps
  c.fillStyle = '#8fae6a'; c.beginPath(); c.ellipse(0, 0, 112, 26, 0, Math.PI, 0); c.fill(); c.stroke();
  for (const x of [-52, 52]) { box(c, x - 7, 0, 14, 74, STONE); box(c, x - 10, 74, 20, 6, CREAM); c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(x, -87, 7, 0, 7); c.fill(); c.stroke(); }
  c.beginPath(); c.moveTo(-104, -66); c.quadraticCurveTo(-76, -46, -52, -78); c.quadraticCurveTo(0, -30, 52, -78); c.quadraticCurveTo(76, -46, 104, -66); c.stroke();
  box(c, -108, 34, 216, 7, '#6d8b97');
  c.lineWidth = 1.5; c.beginPath(); for (let x = -40; x <= 40; x += 10) { c.moveTo(x, -41); c.lineTo(x, -55 - (x * x) / 95); } c.stroke(); c.lineWidth = 3;
  // Weeping willow
  box(c, 84, 0, 11, 96, '#6b4a36');
  c.fillStyle = '#5da05f'; c.beginPath(); c.moveTo(48, -52); c.bezierCurveTo(44, -170, 134, -170, 130, -46);
  for (let i = 0; i < 5; i++) c.quadraticCurveTo(122 - i * 16.4, -84, 114 - i * 16.4 + (i === 4 ? -0.4 : 0), i % 2 ? -46 : -58);
  c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#5aa9c9'; c.beginPath(); c.ellipse(-6, -2, 104, 15, 0, 0, 7); c.fill(); c.stroke();
  // Swan boat: rows of benches, and a big white swan at the back hiding the driver
  c.save(); c.translate(Math.sin(time * 0.22) * 14 - 8, Math.sin(time * 1.1) * 1);
  box(c, -52, 6, 108, 9, '#1f7a4d');
  for (const [x, col] of [[-4, '#e4405f'], [16, '#4d9de0'], [36, '#f2b134']]) { c.fillStyle = col; c.beginPath(); c.roundRect(x - 6, -30, 12, 15, 4); c.fill(); c.stroke(); c.fillStyle = '#e2ab85'; c.beginPath(); c.arc(x, -34, 5.5, 0, 7); c.fill(); c.stroke(); }
  box(c, -14, 15, 68, 5, CREAM);
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-16, -14); c.quadraticCurveTo(-10, -40, -30, -42); c.quadraticCurveTo(-54, -58, -68, -48); c.quadraticCurveTo(-64, -16, -44, -14); c.closePath(); c.fill(); c.stroke();
  const neck = () => { c.beginPath(); c.moveTo(-26, -34); c.bezierCurveTo(-8, -48, -40, -62, -26, -76); c.stroke(); };
  c.lineCap = 'round'; c.lineWidth = 15; neck(); c.strokeStyle = '#fff'; c.lineWidth = 9; neck(); c.strokeStyle = INK; c.lineWidth = 3;
  c.beginPath(); c.arc(-23, -78, 8, 0, 7); c.fill(); c.stroke();
  shape(c, '#ef7d4f', [-16, 81], [-4, 74], [-17, 73]);
  c.fillStyle = INK; c.beginPath(); c.arc(-21, -80, 1.7, 0, 7); c.fill();
  c.beginPath(); c.moveTo(-60, -40); c.quadraticCurveTo(-48, -28, -34, -34); c.stroke();
  c.restore();
}
function copley(c, time, night) {
  // Glass slab, showing its sharp edge and the notch down the narrow side
  shape(c, '#5f9fc2', [82, 0], [82, 212], [100, 204], [100, 0]);
  shape(c, '#8cc4de', [14, 0], [14, 206], [82, 212], [82, 0]);
  shape(c, '#c4e5f1', [30, 0], [30, 206.6], [48, 208.2], [62, 0]);
  c.strokeStyle = 'rgba(29,36,51,0.35)'; c.lineWidth = 1.3; c.beginPath();
  for (let y = 12; y < 204; y += 12) { c.moveTo(15, -y); c.lineTo(81, -y); }
  for (let x = 25; x < 80; x += 11) { c.moveTo(x, 0); c.lineTo(x, -205); }
  c.stroke(); c.strokeStyle = INK; c.lineWidth = 3;
  c.beginPath(); c.moveTo(91, 0); c.lineTo(91, -207); c.stroke();
  if (night > 0) { c.globalAlpha = night; windows(c, 27, 14, 5, 9, 11, 24, 7, 8, '#ffdf85'); c.globalAlpha = 1; }
  // Romanesque church: squat central tower, red pyramid roof, corner turrets
  const SAND = '#c99a72'; const TRIM = '#8a4a35';
  box(c, -108, 0, 124, 46, SAND); shape(c, TRIM, [-110, 46], [-96, 66], [4, 66], [18, 46]);
  box(c, -78, 46, 64, 54, SAND); c.fillStyle = TRIM; c.fillRect(-76, -60, 60, 5); c.fillRect(-76, -96, 60, 5);
  shape(c, BRICK, [-80, 100], [-46, 146], [-12, 100]);
  for (const x of [-84, -20]) { box(c, x, 74, 12, 32, SAND); shape(c, BRICK, [x - 2, 106], [x + 6, 124], [x + 14, 106]); }
  c.beginPath(); c.moveTo(-46, -146); c.lineTo(-46, -160); c.moveTo(-51, -155); c.lineTo(-41, -155); c.stroke();
  c.fillStyle = lamp('#1d2433', night); c.beginPath();
  for (const x of [-66, -52, -38]) { c.moveTo(x, -66); c.lineTo(x, -80); c.arc(x + 5, -82, 5, Math.PI, 0); c.lineTo(x + 10, -66); }
  c.fill();
  shape(c, SAND, [-70, 0], [-70, 40], [-46, 62], [-22, 40], [-22, 0]);
  c.fillStyle = INK; c.beginPath(); for (const x of [-64, -51, -38]) { c.moveTo(x, 0); c.lineTo(x, -18); c.arc(x + 5, -18, 5, Math.PI, 0); c.lineTo(x + 10, 0); } c.fill();
  c.beginPath(); c.arc(-46, -40, 7, 0, 7); c.fillStyle = '#4d9de0'; c.fill(); c.stroke();
}
function pru(c, time, night) {
  // 111 Huntington next door, with its round crown
  box(c, 36, 0, 52, 128, '#b7a58c'); windows(c, 42, 8, 5, 10, 8.6, 11.6, 5, 7, lamp('#5d6b78', night));
  box(c, 42, 128, 40, 9, '#8fb4c4');
  c.beginPath(); c.arc(62, -137, 19, Math.PI, 0); c.fillStyle = 'rgba(200,226,236,0.8)'; c.fill(); c.stroke();
  c.lineWidth = 2; c.beginPath(); for (const x of [51, 62, 73]) { c.moveTo(x, -137); c.lineTo(x, -137 - Math.sqrt(361 - (x - 62) ** 2)); } c.stroke(); c.lineWidth = 3;
  // The Pru: a gridded slab with a dark observation deck and a crown on top
  box(c, -50, 0, 74, 158, '#8d9ca6');
  windows(c, -45, 8, 9, 12, 7.4, 12, 4.4, 8.5, lamp('#33475a', night));
  box(c, -50, 150, 74, 8, INK); box(c, -54, 158, 82, 14, '#a9b6be'); windows(c, -50, 161, 12, 1, 6.4, 0, 4, 8, lamp('#f4e3a8', night));
  box(c, -38, 172, 50, 9, '#8d9ca6');
  c.lineWidth = 4; c.beginPath(); c.moveTo(-13, -181); c.lineTo(-13, -212); c.stroke();
  c.lineWidth = 2.5; c.beginPath(); for (const [y, w] of [[188, 7], [196, 5], [204, 3]]) { c.moveTo(-13 - w, -y); c.lineTo(-13 + w, -y); } c.moveTo(-32, -181); c.lineTo(-32, -192); c.moveTo(5, -181); c.lineTo(5, -192); c.stroke(); c.lineWidth = 3;
  // Low shops
  box(c, -104, 0, 60, 34, '#c8b99b'); windows(c, -98, 6, 4, 1, 13, 0, 9, 18, lamp('#5d8ba0', night));
  box(c, 18, 0, 84, 22, '#d8cbb0'); windows(c, 24, 4, 6, 1, 13, 0, 9, 11, lamp('#5d8ba0', night));
}
function symphony(c, time, night) {
  // Tall gabled hall behind, with its half-moon window
  shape(c, BRICK, [-74, 0], [-74, 112], [0, 140], [74, 112], [74, 0]);
  c.lineWidth = 6; c.beginPath(); c.moveTo(-80, -110); c.lineTo(0, -141); c.lineTo(80, -110); c.stroke();
  c.strokeStyle = CREAM; c.lineWidth = 2.5; c.stroke(); c.strokeStyle = INK; c.lineWidth = 3;
  c.fillStyle = lamp('#f8eed8', night); c.beginPath(); c.arc(0, -98, 24, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(0, -98); c.lineTo(0, -122); c.moveTo(0, -98); c.lineTo(-17, -115); c.moveTo(0, -98); c.lineTo(17, -115); c.stroke();
  // Wings and portico
  box(c, -106, 0, 212, 62, '#a83e2a'); box(c, -109, 62, 218, 8, CREAM);
  windows(c, -98, 12, 2, 1, 18, 0, 10, 34, lamp('#f8eed8', night)); windows(c, 70, 12, 2, 1, 18, 0, 10, 34, lamp('#f8eed8', night));
  box(c, -58, 0, 116, 62, '#6e2a1e'); windows(c, -45, 0, 5, 1, 20, 0, 10, 30, lamp('#d9c9a8', night));
  for (let i = 0; i < 6; i++) { box(c, -55 + i * 20.4, 4, 8, 54, '#fff'); }
  box(c, -62, 0, 124, 5, CREAM); box(c, -62, 58, 124, 14, CREAM);
  c.fillStyle = INK; c.font = '800 9.5px Barlow, sans-serif'; c.textAlign = 'center'; c.fillText('SYMPHONY HALL', 0, -61.5);
  shape(c, CREAM, [-66, 72], [0, 94], [66, 72]);
}
// The quad's pale brick hall and the curved science building, with an E train out front.
function campus(c, time, night) {
  c.fillStyle = '#c08a5c'; c.beginPath(); c.moveTo(18, 0); c.lineTo(18, -112); c.bezierCurveTo(30, -146, 88, -146, 108, -120); c.lineTo(108, 0); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = lamp('#bfe0ec', night); c.beginPath(); for (let j = 0; j < 5; j++) c.rect(20, -34 - j * 20 - 10, 86, 11); c.fill();
  c.strokeStyle = '#7b4c2c'; c.lineWidth = 2.6; c.beginPath(); for (let x = 25; x < 106; x += 6.5) { c.moveTo(x, -8); c.lineTo(x + (x - 62) * 0.05, -118 - 14 * Math.sin(((x - 18) / 90) * Math.PI)); } c.stroke();
  c.strokeStyle = INK; c.lineWidth = 3;
  box(c, -108, 0, 122, 84, '#dcd5c6'); box(c, -111, 84, 128, 7, '#fff');
  windows(c, -102, 34, 2, 1, 12, 0, 7, 40, lamp('#33475a', night)); windows(c, -10, 34, 2, 1, 12, 0, 7, 40, lamp('#33475a', night));
  box(c, -78, 0, 62, 98, '#ece6d9'); windows(c, -72, 32, 4, 1, 14, 0, 8, 52, lamp('#33475a', night));
  for (const x of [-92, 2]) { c.beginPath(); c.moveTo(x, -91); c.lineTo(x, -122); c.stroke(); shape(c, '#d0202e', [x, 122], [x + 22, 117], [x, 108]); }
  // Trolley
  c.lineWidth = 2; c.beginPath(); c.moveTo(-110, -62); c.lineTo(110, -62); c.moveTo(-14, -46); c.lineTo(-2, -54); c.lineTo(-14, -62); c.stroke(); c.lineWidth = 3;
  c.fillStyle = '#1c7a4b'; c.beginPath(); c.roundRect(-84, -46, 150, 40, 7); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.fillRect(-82.5, -20, 147, 5);
  c.fillStyle = lamp('#d6ecf3', night); c.beginPath(); for (const x of [-76, -58, -24, -6, 28]) c.rect(x, -38, 14, 13); c.fill();
  c.fillStyle = '#0f4c2f'; c.fillRect(-40, -38, 12, 31); c.fillRect(12, -38, 12, 31);
  c.fillStyle = CREAM; c.beginPath(); c.arc(54, -32, 7.5, 0, 7); c.fill(); c.stroke();
  c.fillStyle = INK; c.font = '800 11px Barlow, sans-serif'; c.textAlign = 'center'; c.fillText('E', 54, -28);
  for (const x of [-66, -50, 34, 50]) { c.beginPath(); c.arc(x, -5, 5, 0, 7); c.fill(); }
}
function ballpark(c, time, night) {
  // Light towers
  for (const x of [-84, 74]) {
    c.lineWidth = 4; c.beginPath(); c.moveTo(x - 6, 0); c.lineTo(x - 3, -160); c.moveTo(x + 6, 0); c.lineTo(x + 3, -160); c.stroke(); c.lineWidth = 3;
    box(c, x - 24, 158, 48, 32, '#3b4456'); windows(c, x - 20, 162, 5, 3, 8.4, 9, 6, 6, mix('#f3ecd0', '#fff6b0', night));
  }
  // Seats up on the wall
  box(c, -100, 98, 200, 9, '#1b3f2f');
  const shirts = ['#d0202e', '#f8eed8', '#2b4a86', '#d0202e', '#f2b134'];
  for (let i = 0; i < 15; i++) { c.fillStyle = shirts[i % 5]; c.fillRect(-94 + i * 13, -116, 9, 9); c.fillStyle = '#d99f78'; c.beginPath(); c.arc(-89.5 + i * 13, -119, 4, 0, 7); c.fill(); }
  // The wall, its hand-run scoreboard, and the foul pole
  box(c, -104, 0, 208, 98, '#2f7a52');
  c.strokeStyle = '#256343'; c.lineWidth = 2; c.beginPath(); for (let x = -78; x < 100; x += 26) { c.moveTo(x, -96); c.lineTo(x, -2); } c.moveTo(-102, -64); c.lineTo(102, -64); c.stroke(); c.strokeStyle = INK; c.lineWidth = 3;
  box(c, -72, 8, 128, 46, '#1b4a34');
  c.fillStyle = CREAM; c.font = '800 11px Barlow, sans-serif'; c.textAlign = 'left'; c.fillText('AWAY', -67, -37); c.fillText('HOME', -67, -17);
  c.textAlign = 'center';
  '000201000'.split('').forEach((n, i) => { c.fillText(n, -33 + i * 9.6, -37); });
  '10003004'.split('').forEach((n, i) => { c.fillText(n, -33 + i * 9.6, -17); });
  c.lineWidth = 1.5; c.strokeStyle = CREAM; c.beginPath(); c.moveTo(-68, -30); c.lineTo(52, -30); c.stroke(); c.strokeStyle = INK; c.lineWidth = 3;
  c.fillStyle = CREAM; c.font = '800 15px Barlow, sans-serif'; c.fillText('310', 80, -14);
  c.lineWidth = 8; c.beginPath(); c.moveTo(-104, 0); c.lineTo(-104, -150); c.stroke(); c.strokeStyle = GOLD; c.lineWidth = 3.5; c.stroke(); c.strokeStyle = INK; c.lineWidth = 3;
}
function tripleDeckers(c, time, night) {
  // Mission Church's twin spires over the rooftops
  box(c, -40, 0, 80, 122, '#a9a294');
  for (const x of [-42, 14]) { box(c, x, 100, 28, 58, '#bcb4a4'); shape(c, '#6f7d78', [x - 2, 158], [x + 14, 208], [x + 30, 158]); c.fillStyle = lamp('#1d2433', night); c.beginPath(); c.arc(x + 14, -142, 5, Math.PI, 0); c.lineTo(x + 19, -128); c.lineTo(x + 9, -128); c.fill(); }
  c.fillStyle = lamp('#4d9de0', night); c.beginPath(); c.arc(0, -124, 8, 0, 7); c.fill(); c.stroke();
  [['#e3b34d', -106], ['#7fa8b8', -34], ['#c96a52', 38]].forEach(([col, x]) => {
    box(c, x, 0, 66, 108, col); box(c, x - 4, 108, 74, 8, CREAM);
    // Bay windows one side, a stack of porches on the other
    box(c, x + 4, 6, 24, 98, col);
    for (let i = 0; i < 3; i++) {
      const y = 6 + i * 34;
      windows(c, x + 8, y + 8, 2, 1, 9, 0, 7, 18, lamp('#1d2433', night));
      c.fillStyle = 'rgba(29,36,51,0.45)'; c.fillRect(x + 32, -y - 29, 30, 29);
      box(c, x + 31, y - 4, 34, 4, CREAM);
      c.strokeStyle = CREAM; c.lineWidth = 2; c.beginPath();
      c.moveTo(x + 32, -y - 12); c.lineTo(x + 63, -y - 12);
      for (let k = 0; k < 6; k++) { c.moveTo(x + 34 + k * 5.6, -y - 12); c.lineTo(x + 34 + k * 5.6, -y); }
      c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(x + 33, -y); c.lineTo(x + 33, -y - 30); c.moveTo(x + 62, -y); c.lineTo(x + 62, -y - 30); c.stroke();
      c.strokeStyle = INK; c.lineWidth = 3;
    }
  });
}
// Two obelisk-topped towers on splayed legs, each with a fan of cables.
function zakim(c, time, night) {
  c.fillStyle = '#4b6f9c'; c.fillRect(-150, -9, 300, 9);
  c.strokeStyle = mix('#1d2433', '#dfe9ff', night); c.lineWidth = 1.6; c.beginPath();
  for (const x of [-58, 58]) for (let i = 1; i < 10; i++) for (const side of [-1, 1]) { c.moveTo(x, -188 + i * 7); c.lineTo(x + side * i * 6.2, -46); }
  c.stroke(); c.strokeStyle = INK; c.lineWidth = 3;
  const deck = () => box(c, -122, 36, 244, 11, STONE);
  for (const x of [-58, 58]) {
    const tone = mix('#f8eed8', '#a9b8ff', night * 0.55);
    shape(c, tone, [x - 27, 0], [x - 15, 44], [x - 6, 112], [x - 6, 188], [x, 208], [x + 6, 188], [x + 6, 112], [x + 15, 44], [x + 27, 0], [x + 17, 0], [x + 6, 44], [x, 88], [x - 6, 44], [x - 17, 0]);
  }
  deck();
  c.fillStyle = mix('#8d99a6', '#ffdf85', night); c.beginPath(); for (let x = -112; x < 116; x += 16) c.rect(x, -53, 3, 6); c.fill();
}
