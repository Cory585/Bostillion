const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { deal, ORDER, MAX_OPEN } = require('../scripts/build-web.js');
const prompts = require('../content/prompts.json');
const previous = require('../content/games.json');

const ids = (games) => games.map((g) => g.map((p) => p.id));
function checkGames(games) {
  const all = ids(games).flat();
  assert.equal(new Set(all).size, all.length, 'no repeats');
  for (const g of games) {
    assert.deepEqual(g.map((p) => p.category), ORDER);
    assert.ok(g.filter((p) => p.openEnded).length <= MAX_OPEN);
  }
}
const make = (category, n, openEnded = false) =>
  Array.from({ length: n }, (_, i) => ({ id: `new-${category}-${openEnded}-${i}`, category, openEnded, answers: [] }));

for (const script of ['build-content.js', 'build-web.js']) {
  test(`generated files are up to date (${script})`, () => {
    const run = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', script), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });
}
test('the real bank deals valid games', () => checkGames(deal(prompts, previous)));
test('adding prompts keeps existing games as they are', () => {
  const more = [...prompts, ...make('northeastern', 3), ...make('boston', 3), ...make('wildcard', 1)];
  const games = deal(more, previous);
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
  const games = deal([...prompts, ...make('northeastern', 4, true)], previous);
  checkGames(games);
  assert.equal(games.length, previous.length);
});
test('dealing from scratch works', () => checkGames(deal(prompts, [])));
