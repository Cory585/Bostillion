// The results map: where the road goes, and where every sign and label sits on it.
// Pure geometry, so it can be tested without a browser. Sizes are CSS px.

export const SIGN = { w: 36, h: 26 };
const GAP = 48;        // least distance between two signs along the road, enough on a bend too
const LABEL_H = 22;
const MARGIN = 30;     // road to the edge of the map

// The last landmark at or before this score. Everyone starts at the first one.
export const placeFor = (total, stops) => stops.filter((s) => s.at <= total).pop() ?? stops[0];

// A road that winds down the map in rows, joined by half circles.
export function road(width, height) {
  const top = 46;
  const rows = height < 340 ? 3 : 4;
  const drop = (height - top - 36) / (rows - 1);
  const r = drop / 2;
  const straight = width - 2 * MARGIN - 2 * r;
  const turn = Math.PI * r;
  const length = rows * straight + (rows - 1) * turn + 2 * r;
  const at = (s) => {
    // The first and last rows run on to the edge, where there is no turn.
    let d = Math.max(0, Math.min(length, s)) - r;
    let row = 0;
    while (row < rows - 1 && d > straight + turn) { d -= straight + turn; row += 1; }
    const dir = row % 2 ? -1 : 1;
    const y = top + row * drop;
    const mid = width / 2;
    if (d <= straight || row === rows - 1) {
      const x = mid + dir * (d - straight / 2);
      return { x, y: y + 5 * Math.sin(x / 34 + row * 2) * edge(x) };
    }
    const a = (d - straight) / r;
    return { x: mid + dir * (straight / 2 + r * Math.sin(a)), y: y + r - r * Math.cos(a) };
  };
  // The gentle wobble fades out before each turn so the pieces join up.
  const edge = (x) => Math.max(0, Math.min(1, (straight / 2 - Math.abs(x - width / 2)) / 30));
  return { length, at };
}

// Push neighbours apart until none are closer than gap, staying between 0 and max.
export function spread(wanted, gap, max) {
  const out = [...wanted];
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap);
  for (let i = out.length - 1, limit = max; i >= 0; i--, limit -= gap) out[i] = Math.min(out[i], limit);
  return out;
}

const hits = (a, b, pad = 2) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + pad && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + pad;

// points: the seven scores in order. stops: landmarks as { at, name }.
export function layoutTrip(points, stops, width, height) {
  const total = points.reduce((n, p) => n + p, 0);
  // Zoom to the trip: end the road at the next landmark, so short trips aren't a tiny knot.
  const end = stops.find((s, i) => i >= 2 && s.at > total)?.at ?? 700;
  const { length, at } = road(width, height);
  const along = (smoots) => (smoots / (end + end * 0.03)) * (length - 20) + 10;
  const inside = (b) => b.x - b.w / 2 >= 3 && b.x + b.w / 2 <= width - 3 && b.y - b.h / 2 >= 3 && b.y + b.h / 2 <= height - 3;

  let sum = 0;
  const pins = points.map((p, i) => { sum += p; return { n: i + 1, points: p, sum, ...SIGN }; });
  const scored = pins.filter((p) => p.points);
  spread(scored.map((p) => along(p.sum)), GAP, length - 10).forEach((s, i) => Object.assign(scored[i], { s, ...at(s) }));

  const surface = Array.from({ length: Math.ceil(length / 8) }, (_, i) => ({ ...at(i * 8), w: 15, h: 15 }));
  // The place you reached is named first, then misses park, then other names go wherever there is room.
  const last = placeFor(total, stops);
  const placed = [...scored];
  const labels = [];
  const name = (stop) => {
    const dot = at(along(stop.at));
    const size = { w: stop.name.length * 6.6 + 16, h: LABEL_H };
    const spots = [];
    for (const dy of [-28, 28, -40, 40, -54, 54]) for (const dx of [0, -24, 24, -48, 48, -72, 72, -100, 100]) spots.push({ x: dot.x + dx, y: dot.y + dy, ...size });
    for (const dx of [-1, 1]) spots.push({ x: dot.x + dx * (size.w / 2 + 24), y: dot.y, ...size });
    const free = spots.map((b) => ({ ...b, x: Math.max(size.w / 2 + 4, Math.min(width - size.w / 2 - 4, b.x)) }))
      .filter((b) => inside(b) && !placed.some((q) => hits(b, q)));
    const fits = free.find((b) => !surface.some((q) => hits(b, q, 0))) ?? free[0];
    if (fits) placed.push(fits);
    labels.push({ name: stop.name, dot, reached: stop.at <= total || stop === last, last: stop === last, ...(fits ?? {}) });
  };
  name(last);

  // Misses didn't move, so they pull over beside the road at the point they happened.
  for (const pin of pins.filter((p) => !p.points)) {
    const from = pins.slice(0, pin.n - 1).filter((p) => p.points).pop()?.s ?? along(0);
    pin.s = from;
    for (let step = 0; step < 240 && pin.x === undefined; step++) {
      const s = from + Math.ceil(step / 2) * 6 * (step % 2 ? 1 : -1);
      if (s < 0 || s > length) continue;
      const here = at(s);
      const next = at(s + 1); const prev = at(s - 1);
      const tilt = Math.hypot(next.x - prev.x, next.y - prev.y) || 1;
      const n = { x: -(next.y - prev.y) / tilt, y: (next.x - prev.x) / tilt };
      const down = n.y < 0 ? -1 : 1;
      for (const side of [down, -down]) {
        const spot = { x: here.x + n.x * 31 * side, y: here.y + n.y * 31 * side, ...SIGN };
        if (inside(spot) && !placed.some((q) => hits(spot, q))) { Object.assign(pin, spot); break; }
      }
    }
    placed.push(pin);
  }

  for (const stop of stops) if (stop.at <= end && stop !== last) name(stop);
  const line = (from, to) => {
    const pts = [];
    for (let s = from; s < to; s += 5) pts.push(at(s));
    pts.push(at(to));
    return `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`;
  };
  const finish = scored.length ? scored[scored.length - 1].s : 0;
  return { total, pins, labels, last: last.name, road: line(0, length), travelled: finish ? line(0, Math.max(finish, along(total))) : '' };
}
