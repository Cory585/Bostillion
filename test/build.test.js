const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { deal, LEVELS, MAX_OPEN, MIN_LOCAL } = require('../scripts/build-web.js');
const prompts = require('../content/prompts.json');
const previous = require('../content/games.json');

const ids = (games) => games.map((g) => g.map((p) => p.id));
function checkGames(games) {
  const all = ids(games).flat();
  assert.equal(new Set(all).size, all.length, 'no repeats');
  for (const g of games.slice(1)) {   // day 1 was dealt before prompts had levels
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
  assert.equal(games.length, previous.length + 1);
});
test('removing a prompt still deals valid games', () => {
  const games = deal(prompts.filter((p) => p.id !== 'bos-neighborhood'), previous);
  checkGames(games);
  assert.ok(games.length >= previous.length - 1);
});
test('extra open-ended prompts do not break the build', () => {
  const games = deal([...prompts, ...make('northeastern', 'medium', 4, true)], previous);
  checkGames(games);
  assert.equal(games.length, previous.length);
});
test('dealing from scratch works', () => {
  const games = deal(prompts, []);
  checkGames(games);
  assert.ok(games.length >= previous.length - 1);
});
test('every game after the first has at most one prompt that needs local knowledge, and it comes last', () => {
  const byId = new Map(prompts.map((p) => [p.id, p]));
  for (const ids of previous.slice(1)) assert.deepEqual(ids.map((id) => byId.get(id).level === 'hard'), [false, false, false, false, false, false, true]);
});
