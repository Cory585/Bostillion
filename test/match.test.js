const test = require('node:test');
const assert = require('node:assert/strict');
const { match, distance } = require('../web/js/match.js');
const prompts = require('../content/prompts.json');
const games = require('../web/data.json');

const prompt = (...answers) => ({ answers: answers.map(([answer, points, ...aliases]) => ({ answer, points, aliases })) });
const hit = (input, p) => { const m = match(input, p); return m.type === 'hit' ? m.answer.answer : m.type; };

test('ignores case, punctuation, accents and articles', () => {
  const p = prompt(['Museum of Fine Arts', 10, 'MFA'], ["Chicken Lou's", 100], ['Bouvé', 45], ['The Departed', 10], ['C++', 10, 'CPP'], ['C', 10]);
  assert.equal(hit('  mfa ', p), 'Museum of Fine Arts');
  assert.equal(hit('chicken lous', p), "Chicken Lou's");
  assert.equal(hit('bouve', p), 'Bouvé');
  assert.equal(hit('departed', p), 'The Departed');
  assert.equal(hit('c++', p), 'C++');
  assert.equal(hit('c', p), 'C');
});
test('accepts plurals and small typos', () => {
  const p = prompt(['Pigeon', 70], ['Dorchester', 25]);
  assert.equal(hit('pigeons', p), 'Pigeon');
  assert.equal(hit('dorchestre', p), 'Dorchester');
  assert.equal(hit('dorchster', p), 'Dorchester');
});
test('never guesses on short words or numbers', () => {
  const p = prompt(['Mack', 25], ['1984', 25], ['1986', 10]);
  assert.equal(hit('mick', p), 'miss');
  assert.equal(hit('1985', p), 'miss');
  assert.equal(hit('1984', p), '1984');
});
test('asks when a typo is equally close to two answers', () => {
  const m = match('stetson wast', prompt(['Stetson East', 10], ['Stetson West', 25]));
  assert.equal(m.type, 'ambiguous');
  assert.equal(m.options.length, 2);
});
test('rejects blanks and nonsense', () => {
  const p = prompt(['Boston', 10]);
  for (const s of ['', '   ', '!!!', 'zzqx']) assert.equal(hit(s, p), 'miss');
});
test('distance counts a swap as one', () => assert.equal(distance('teh', 'the'), 1));

test('every answer and alias in the bank matches its own entry', () => {
  for (const p of prompts) for (const a of p.answers) for (const n of [a.answer, ...a.aliases]) {
    assert.equal(hit(n, p), a.answer, `${p.id}: ${n}`);
  }
});
test('games are 7 prompts, never repeat one, and stay within two open-ended', () => {
  const open = new Set(prompts.filter((p) => p.openEnded).map((p) => p.id));
  const ids = games.flat().map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const g of games) {
    assert.equal(g.length, 7);
    assert.ok(g.filter((p) => open.has(p.id)).length <= 2);
  }
});
