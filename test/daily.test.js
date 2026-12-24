const test = require('node:test');
const assert = require('node:assert/strict');
const { dayNumber, gameFor, untilNext, countdown, readStats, tally, streakOn } = require('../web/js/daily.js');
const { shareText } = require('../web/js/rules.js');

const at = (iso) => Date.parse(iso);

test('the game changes at midnight in Boston, not in UTC', () => {
  assert.equal(dayNumber(at('2026-12-24T12:00:00-05:00')), 1);
  assert.equal(dayNumber(at('2026-12-24T23:59:59-05:00')), 1);
  assert.equal(dayNumber(at('2026-12-25T00:00:00-05:00')), 2);
  assert.equal(dayNumber(at('2027-07-01T00:00:00-04:00')), 190);
  assert.equal(dayNumber(at('2020-01-01T00:00:00Z')), 1);   // a wrong device clock
});
test('every day for three years is one more than the last, and the countdown lands on midnight', () => {
  let now = at('2026-12-24T00:00:00-05:00');
  for (let day = 1; day <= 1100; day++) {
    assert.equal(dayNumber(now), day);
    const wait = untilNext(now);
    assert.ok(wait >= 23 * 3_600_000 && wait <= 25 * 3_600_000);
    assert.equal(untilNext(now + 20 * 3_600_000 + 123), wait - 20 * 3_600_000 - 123, `day ${day}`);
    assert.equal(dayNumber(now + wait - 1), day);
    now += wait;
  }
});
test('games come round again after the last one', () => {
  assert.equal(gameFor(1, 40), 0);
  assert.equal(gameFor(40, 40), 39);
  assert.equal(gameFor(41, 40), 0);
});
test('countdown reads naturally', () => {
  assert.equal(countdown(5 * 3_600_000 + 12 * 60_000), '5h 12m');
  assert.equal(countdown(59_000), '1m');
  assert.equal(countdown(-5), '1m');
});
test('streaks grow daily, survive until a day is missed, and never count a day twice', () => {
  let s = tally(readStats(null), 5, 300);
  s = tally(s, 6, 200);
  assert.deepEqual(s, { last: 6, streak: 2, longest: 2, played: 2, best: 300 });
  assert.equal(tally(s, 6, 700), s);
  assert.equal(streakOn(s, 6), 2);
  assert.equal(streakOn(s, 7), 2);
  assert.equal(streakOn(s, 8), 0);
  assert.deepEqual(tally(s, 9, 100), { last: 9, streak: 1, longest: 2, played: 3, best: 300 });
});
test('broken stats start fresh', () => {
  for (const text of ['', '{', 'null', '[]', '{"last":"x","streak":-4}']) assert.equal(readStats(text).streak, 0);
});
test('the shared result names the day and links back', () => {
  const results = [{ points: 100 }, { points: 0 }];
  assert.equal(shareText('#3', results, { link: 'https://example.com/' }), 'Bostillion #3: 100 smoots\n🚨🚚\nStuck at Park Street\nhttps://example.com/');
  assert.ok(shareText('#3', results, { untimed: true }).endsWith('(no clock)'));
});
