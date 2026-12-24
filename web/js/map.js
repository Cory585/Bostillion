// Draws the results map from the positions worked out in trip.js.
import { TIERS, tierFor } from './rules.js';
import { layoutTrip } from './trip.js';

const NS = 'http://www.w3.org/2000/svg';
function node(tag, attrs = {}, ...children) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...children);
  return n;
}

// Water, parks and streets, stretched to whatever shape the map is.
function ground(w, h) {
  const x = (f) => (f * w).toFixed(1);
  const y = (f) => (f * h).toFixed(1);
  const street = (a, b, c, d) => node('path', { class: 'street', d: `M${x(a)} ${y(b)}L${x(c)} ${y(d)}` });
  return node('g', {},
    ...[[-0.05, 0.2, 0.62, 1.05], [0.12, -0.05, 0.86, 1.05], [0.42, -0.05, 1.05, 0.86], [-0.05, 0.62, 0.3, 1.05],
      [1.05, 0.08, 0.2, 1.05], [0.72, -0.05, -0.05, 0.86], [0.34, -0.05, -0.05, 0.4]].map((s) => street(...s)),
    node('rect', { class: 'park', x: x(0.52), y: y(0.2), width: x(0.2), height: y(0.13), rx: 6, transform: `rotate(-12 ${x(0.6)} ${y(0.26)})` }),
    node('rect', { class: 'park', x: x(0.08), y: y(0.52), width: x(0.17), height: y(0.15), rx: 6, transform: `rotate(18 ${x(0.16)} ${y(0.6)})` }),
    node('path', { class: 'water', d: `M${x(-0.02)} ${y(0.8)}C${x(0.2)} ${y(0.8)} ${x(0.25)} ${y(0.93)} ${x(0.45)} ${y(0.92)}S${x(0.72)} ${y(0.8)} ${x(0.82)} ${y(0.72)}S${x(0.94)} ${y(0.45)} ${x(1.02)} ${y(0.42)}V${h + 4}H-4Z` }));
}

export function drawTrip(host, points, stops, animate) {
  const w = host.clientWidth;
  const h = host.clientHeight;
  if (w < 200 || h < 160) return;
  // The size watcher also fires when the map first appears; leave the opening animation alone.
  if (!animate && host.firstChild?.getAttribute('viewBox') === `0 0 ${w} ${h}`) return;
  const trip = layoutTrip(points, stops, w, h);
  const counts = TIERS.map((t) => [t.name, points.filter((p) => p === t.points).length]).filter(([, n]) => n).reverse();
  const svg = node('svg', {
    viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img', class: animate ? 'draw' : '',
    'aria-label': `Map of your trip from ${stops[0].name}. You reached ${trip.last}. ${counts.map(([name, n]) => `${name}: ${n}`).join(', ')}.`,
  }, ground(w, h), node('path', { class: 'edge', d: trip.road }), node('path', { class: 'road', d: trip.road }), node('path', { class: 'dash', d: trip.road }));
  if (trip.travelled) svg.append(node('path', { class: 'gone', d: trip.travelled, pathLength: 1 }));
  for (const l of trip.labels) svg.append(node('circle', { class: l.reached ? 'dot been' : 'dot', cx: l.dot.x, cy: l.dot.y, r: 5 }));
  for (const l of trip.labels.filter((n) => n.w)) {
    svg.append(node('g', { class: `place${l.last ? ' last' : l.reached ? ' been' : ''}` },
      node('rect', { x: l.x - l.w / 2, y: l.y - l.h / 2, width: l.w, height: l.h, rx: 4 }),
      node('text', { x: l.x, y: l.y + 5 }, l.name)));
  }
  for (const p of trip.pins) {
    const g = node('g', { class: 'pin', style: `animation-delay: ${250 + p.n * 150}ms` },
      node('rect', { x: p.x - p.w / 2, y: p.y - p.h / 2, width: p.w, height: p.h, rx: 5, fill: tierFor(p.points).color }),
      node('text', { x: p.x, y: p.y + 5 }, String(p.points)));
    svg.append(g);
  }
  host.replaceChildren(svg);
}
