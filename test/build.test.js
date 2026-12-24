const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { deal, LEVELS, MAX_OPEN, MIN_LOCAL } = require('../scripts/build-web.js');
const prompts = require('../content/prompts.json');
const previous = require('../content/games.json');

const ids = (games) => games.map((g) => g.map((p) => p.id));
function checkGames(games, dealt = games.slice(1)) {   // day 1 was dealt before prompts had levels
  const all = ids(games).flat();
  assert.equal(new Set(all).size, all.length, 'no repeats');
  for (const g of dealt) {
    assert.deepEqual(g.map((p) => p.level), LEVELS);
    assert.ok(g.filter((p) => p.openEnded).length <= MAX_OPEN);
    for (const c of ['boston', 'northeastern']) assert.ok(g.filter((p) => p.category === c).length >= MIN_LOCAL, c);
  }
}
const make = (category, level, n, openEnded = false) =>
  Array.from({ length: n }, (_, i) => ({ id: `new-${category}-${level}-${openEnded}-${i}`, category, level, openEnded, answers: [] }));
// Enough for exactly one more game, on top of whatever is left over.
const oneMore = [...make('northeastern', 'easy', 2), ...make('boston', 'easy', 2), ...make('boston', 'medium', 2), ...make('northeastern', 'hard', 1)];

for (const script of ['build-content.js', 'build-web.js']) {
  test(`generated files are up to date (${script})`, () => {
    const run = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', script), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });
}
test('the real bank deals valid games', () => checkGames(deal(prompts, previous)));
test('adding prompts keeps existing games as they are', () => {
  const games = deal([...prompts, ...oneMore], previous);
  checkGames(games);
  assert.deepEqual(ids(games).slice(0, previous.length), previous);
  assert.ok(games.length > previous.length);
});
test('removing a prompt still deals valid games', () => {
  const games = deal(prompts.filter((p) => p.id !== 'bos-neighborhood'), previous);
  checkGames(games);
  assert.ok(games.length >= previous.length - 1);
});
test('a new game never gets too many open-ended prompts', () => {
  const plain = prompts.filter((p) => previous.flat().includes(p.id));
  const games = deal([...plain, ...make('northeastern', 'easy', 2), ...make('boston', 'easy', 2), ...make('boston', 'easy', 6, true),
    ...make('northeastern', 'medium', 6, true), ...make('boston', 'medium', 2), ...make('northeastern', 'hard', 1, true)], previous);
  checkGames(games);
  assert.equal(games.length, previous.length + 1);
});
test('a prompt that changes level is replaced, and other days stay the same', () => {
  const id = previous[5][4];
  const games = deal([...prompts.map((p) => (p.id === id ? { ...p, level: 'hard' } : p)), ...oneMore], previous);
  checkGames(games);
  const now = ids(games);
  assert.ok(!now[5].slice(4, 6).includes(id));
  previous.forEach((day, i) => { if (i !== 5) assert.deepEqual(now[i], day); });
});
test('nearly every day has an easy Boston prompt', () => {
  const byId = new Map(prompts.map((p) => [p.id, p]));
  const without = previous.slice(1).filter((day) => !day.some((id) => byId.get(id).category === 'boston' && byId.get(id).level === 'easy'));
  assert.ok(without.length <= previous.length * 0.4, `${without.length} days without one`);
});
test('dealing from scratch works', () => {
  const games = deal(prompts, []);
  checkGames(games, games);
  assert.ok(games.length >= previous.length - 1);
});
test('every game after the first has at most one prompt that needs local knowledge, and it comes last', () => {
  const byId = new Map(prompts.map((p) => [p.id, p]));
  for (const ids of previous.slice(1)) assert.deepEqual(ids.map((id) => byId.get(id).level === 'hard'), [false, false, false, false, false, false, true]);
});
