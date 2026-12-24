const test = require('node:test');
const assert = require('node:assert/strict');
const { layoutTrip, spread, placeFor, road } = require('../web/js/trip.js');
const { standing, EXAMPLE, rankFor } = require('../web/js/rules.js');
const prompts = require('../content/prompts.json');

const stops = [[0, 'City Hall Plaza'], [78, 'State House'], [150, 'Public Garden'], [222, 'Copley'], [296, 'The Pru'],
  [368, 'Symphony'], [440, 'Huntington Ave'], [520, 'Fenway'], [604, 'Mission Hill'], [690, 'Zakim Bridge']].map(([at, name]) => ({ at, name }));
const apart = (a, b) => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2;

test('every map keeps its signs and names on the map and clear of each other', () => {
  const tiers = [0, 10, 25, 45, 70, 100];
  let seed = 7;
  const pick = () => tiers[(seed = (seed * 48271) % 2147483647) % 6];
  const trips = [...tiers.map((p) => Array(7).fill(p)), [0, 0, 0, 100, 0, 0, 0], [100, 100, 100, 100, 100, 100, 10], [10, 10, 10, 100, 100, 100, 100],
    ...Array.from({ length: 300 }, () => Array.from({ length: 7 }, pick))];
  for (const [w, h] of [[320, 270], [375, 300], [390, 480], [500, 390], [840, 620]]) {
    for (const points of trips) {
      const trip = layoutTrip(points, stops, w, h);
      const boxes = [...trip.pins, ...trip.labels.filter((l) => l.w)];
      const where = `${points} at ${w}x${h}`;
      assert.equal(trip.pins.length, 7);
      boxes.forEach((a, i) => {
        assert.ok(a.x - a.w / 2 >= 0 && a.x + a.w / 2 <= w && a.y - a.h / 2 >= 0 && a.y + a.h / 2 <= h, `${where}: ${a.name ?? a.n} is off the map`);
        for (const b of boxes.slice(i + 1)) assert.ok(apart(a, b), `${where}: ${a.name ?? a.n} covers ${b.name ?? b.n}`);
      });
      assert.ok(trip.labels.find((l) => l.last).w, `${where}: the place reached has no name`);
    }
  }
});
test('the road has no jumps', () => {
  const { length, at } = road(390, 480);
  for (let s = 1; s < length; s++) assert.ok(Math.hypot(at(s).x - at(s - 1).x, at(s).y - at(s - 1).y) < 2, `at ${s}`);
});
test('spread keeps order and stays in range', () => {
  assert.deepEqual(spread([5, 6, 50], 10, 100), [5, 15, 50]);
  assert.deepEqual(spread([95, 96, 97], 10, 100), [80, 90, 100]);
});
test('names the last landmark passed', () => {
  assert.equal(placeFor(0, stops).name, 'City Hall Plaza');
  assert.equal(placeFor(150, stops).name, 'Public Garden');
  assert.equal(placeFor(700, stops).name, 'Zakim Bridge');
});
test('says where an answer sat without naming others', () => {
  const answers = [10, 10, 25, 100].map((points) => ({ points }));
  assert.equal(standing(10, answers), '2 of the 4 possible answers were rarer.');
  assert.equal(standing(25, answers), '1 of the 4 possible answers was rarer.');
  assert.equal(standing(100, answers), 'The rarest of all 4 possible answers.');
  assert.equal(standing(100, [...answers, { points: 100 }]), 'One of the 2 rarest, out of 5 possible answers.');
  assert.equal(standing(0, answers), '4 answers would have counted.');
});
test('the example on the home screen matches the bank', () => {
  const p = prompts.find((q) => q.id === EXAMPLE.id);
  assert.equal(p.text, 'Name an Orange Line stop');
  for (const [name, points] of EXAMPLE.answers) assert.equal(p.answers.find((a) => a.answer === name)?.points, points, name);
});
test('ranks change where they should', () => {
  assert.deepEqual([0, 150, 151, 300, 301, 450, 451, 700].map(rankFor), ['Stuck at Park Street', 'Stuck at Park Street', 'Green Line Speed', 'Green Line Speed', 'Wicked Smaht', 'Wicked Smaht', 'Raise the Banner', 'Raise the Banner']);
});
