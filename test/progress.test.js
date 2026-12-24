const test = require('node:test');
const assert = require('node:assert/strict');
const { pack, unpack } = require('../web/js/progress.js');

const game = Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, text: `Prompt ${i}`, answers: [{ answer: 'Ruggles', points: 10 }] }));
const games = [game];
const at = 1_000_000;
const state = (more = {}) => ({ gameNo: 0, game, results: [{ prompt: game[0], answer: 'Ruggles', points: 10 }], rejects: [{ prompt: 'Prompt 0', guess: 'x' }], untimed: false, endsAt: at + 20_000, ...more });

test('a saved game comes back with its answers and the time that is left', () => {
  const s = unpack(pack(state()), games, at + 5_000);
  assert.deepEqual(s.results, state().results);
  assert.equal(s.results[0].prompt, game[0]);
  assert.deepEqual(s.rejects, state().rejects);
  assert.equal(s.left, 15_000);
});
test('time away never adds time', () => {
  assert.equal(unpack(pack(state()), games, at + 60_000).left, 0);
  assert.equal(unpack(pack(state()), games, at - 9e6).left, 28_000);   // the device clock moved back
});
test('no clock and no prompt on screen both mean no time limit is carried over', () => {
  assert.equal(unpack(pack(state({ untimed: true, endsAt: null })), games, at).left, null);
  assert.equal(unpack(pack(state({ endsAt: null })), games, at).left, null);
});
test('ignores anything missing, broken or out of date', () => {
  for (const text of [null, '', '{', '{}', 'null', '[]', '{"v":1,"gameNo":9}']) assert.equal(unpack(text, games, at), null, String(text));
  assert.equal(unpack(pack(state()), [game.map((p) => ({ ...p, id: `new-${p.id}` }))], at), null);
  assert.equal(unpack(pack(state()), [game.map((p) => ({ ...p, answers: [{ answer: 'Ruggles', points: 25 }] }))], at), null);
});
