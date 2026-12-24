const test = require('node:test');
const assert = require('node:assert/strict');
const { match, atBuzzer, complete, distance, knownNames, normalize } = require('../web/js/match.js');
const prompts = require('../content/prompts.json');

const known = knownNames(prompts);
const byId = new Map(prompts.map((p) => [p.id, p]));
const prompt = (...answers) => ({ answers: answers.map(([answer, points, ...aliases]) => ({ answer, points, aliases })) });
const say = (input, p) => { const m = match(input, p, known); return m.type === 'hit' ? m.answer.answer : m.type; };
const inBank = (input, id) => say(input, byId.get(id));

test('ignores case, punctuation, accents, articles and spacing', () => {
  const p = prompt(['Museum of Fine Arts', 10, 'MFA'], ["Chicken Lou's", 100], ['Bouvé', 45], ['The Departed', 10], ['C++', 10, 'CPP'], ['C', 10], ['White Hall', 25]);
  assert.equal(say('  mfa ', p), 'Museum of Fine Arts');
  assert.equal(say('chicken lous', p), "Chicken Lou's");
  assert.equal(say('bouve', p), 'Bouvé');
  assert.equal(say('departed', p), 'The Departed');
  assert.equal(say('c++', p), 'C++');
  assert.equal(say('c', p), 'C');
  assert.equal(say('whitehall', p), 'White Hall');
});
test('accepts plurals and small typos', () => {
  const p = prompt(['Pigeon', 70], ['Dorchester', 25], ['Bus', 10], ['CS', 10]);
  assert.equal(say('pigeons', p), 'Pigeon');
  assert.equal(say('dorchestre', p), 'Dorchester');
  assert.equal(say('dorchster', p), 'Dorchester');
  assert.equal(say('bu', p), 'miss');
  const animals = prompt(['Cow', 10], ['Fly', 10], ['Fox', 25]);
  for (const [typed, answer] of [['cows', 'Cow'], ['flies', 'Fly'], ['foxes', 'Fox']]) assert.equal(say(typed, animals), answer);
  assert.equal(say('css', p), 'miss');
});
test('a different real name is not a typo', () => {
  assert.equal(inBank('Boston', 'bos-massachusetts-city'), 'miss');
  assert.equal(inBank('Wilmington', 'bos-orange-line'), 'miss');
  assert.equal(inBank('George W Bush', 'bos-ma-president'), 'miss');
  assert.equal(inBank('Ray Allen', 'bos-patriot'), 'miss');
  assert.equal(inBank('Alpha Phi', 'neu-panhellenic'), 'miss');
  assert.equal(inBank('Phi Kappa Psi', 'neu-ifc'), 'miss');
});
test('numbers must be right, but their spacing need not be', () => {
  assert.equal(inBank('1985', 'bos-celtics-title'), 'miss');
  assert.equal(inBank('1984', 'bos-celtics-title'), '1984');
  assert.equal(inBank('I93', 'bos-highway'), 'I-93');
  assert.equal(inBank('Rt 9', 'bos-highway'), 'Route 9');
  assert.equal(inBank('153 Hemingway', 'neu-residence-hall'), '153 Hemenway');
  assert.equal(inBank('154 Hemenway', 'neu-residence-hall'), 'miss');
});
test('last names count for people, and only for people', () => {
  assert.equal(inBank('Brady', 'bos-patriot'), 'Tom Brady');
  assert.equal(inBank('bergeron', 'bos-bruin'), 'Patrice Bergeron');
  assert.equal(inBank('Garnet', 'bos-celtic'), 'Kevin Garnett');
  assert.equal(match('Adams', byId.get('bos-revolution'), known).type, 'ambiguous');
  assert.equal(inBank('Island', 'bos-harbor-island'), 'miss');
});
test('a word from the question can be added', () => {
  const p = { ...prompt(['Oak', 10], ['Apple', 25]), text: 'Name a type of tree' };
  assert.equal(say('oak tree', p), 'Oak');
  assert.equal(say('apple trees', p), 'Apple');
  assert.equal(say('tree', p), 'miss');
  assert.equal(say('oak table', p), 'miss');
});
test('place words can be added to a stop', () => assert.equal(inBank('Davis Square', 'bos-red-line'), 'Davis'));
test('asks instead of guessing when a typo fits two answers', () => {
  assert.equal(match('stetson wast', prompt(['Stetson East', 10], ['Stetson West', 25])).type, 'ambiguous');
  assert.equal(match('dorchesten', prompt(['Dorchester', 25], ['Dorchestel', 100])).type, 'ambiguous');
  assert.equal(match('parkt', prompt(['Park', 10], ['Parka', 100])).type, 'ambiguous');
});
test('never accepts a typo of a very short answer, or a wrong first letter', () => {
  assert.equal(say('mick', prompt(['Mack', 25])), 'miss');
  assert.equal(say('borchester', prompt(['Dorchester', 25])), 'miss');
  assert.equal(say('dxrchxstxr', prompt(['Dorchester', 25])), 'miss');
});
test('rejects blanks and nonsense', () => {
  for (const s of ['', '   ', '!!!', 'zzqx', '波士顿']) assert.equal(say(s, prompt(['Boston', 10])), 'miss');
});
test('distance counts a swap as one', () => assert.equal(distance('teh', 'the'), 1));
test('every answer and alias in the bank matches its own entry', () => {
  for (const p of prompts) for (const a of p.answers) for (const n of [a.answer, ...a.aliases]) {
    assert.equal(say(n, p), a.answer, `${p.id}: ${n}`);
  }
});
test('an answer left in the box counts when time runs out', () => {
  const p = { ...prompt(['John Adams', 25], ['Sam Adams', 10], ['Harvard', 10], ['Fenway Park', 70]), people: true };
  const left = (input) => atBuzzer(input, p, known)?.answer ?? null;
  assert.equal(left('fenway park '), 'Fenway Park');
  assert.equal(left('adams'), 'Sam Adams');   // could be either, so the lowest
  assert.equal(left('fenw'), null);           // half an answer
  assert.equal(left('zzqx'), null);
  assert.equal(left('  '), null);
});
test('autofill finishes an answer that is mostly typed', () => {
  const p = prompt(['Fenway Park', 10], ['Museum of Fine Arts', 25, 'MFA'], ['Dorchester', 25], ['North End', 45], ['1957', 70], ['The Departed', 10], ['Deer Island', 70], ['Long Island', 25]);
  const fill = (input, q = p) => complete(input, q, known);
  assert.deepEqual(fill('fenway pa'), ['Fenway Park']);
  assert.deepEqual(fill('Museum of Fine'), ['Museum of Fine Arts']);
  assert.deepEqual(fill('dorchst'), ['Dorchester']);   // a small typo
  assert.deepEqual(fill('depart'), ['The Departed']);
  assert.deepEqual(fill('north'), []);                 // would give away the second word
  assert.deepEqual(fill('museum'), []);
  assert.deepEqual(fill('dorc'), []);
  assert.deepEqual(fill('dorch'), ['Dorchester']);
  assert.deepEqual(fill('dorchestre'), ['Dorchester']);   // finished but misspelled
  assert.deepEqual(fill('forchester'), ['Dorchester']);
  assert.deepEqual(fill('fine arts'), ['Museum of Fine Arts']);   // from a later word
  assert.deepEqual(fill('island'), []);                // would list the islands
  assert.deepEqual(fill('195'), []);
  assert.deepEqual(fill('zzqxzz'), []);
  assert.deepEqual(fill('dorchester'), []);            // already finished
  const people = { ...prompt(['Theodore Roosevelt', 25], ['Franklin Roosevelt', 10]), people: true };
  assert.deepEqual(fill('roosev', people), ['Roosevelt']);
  assert.deepEqual(fill('harpe', { ...prompt(['Ron Harper Jr.', 45]), people: true }), ['Harper']);   // not "Jr"
  const roberts = { ...prompt(['Robert Frost', 25], ['Robert Lowell', 70], ['Robert Pinsky', 100]), people: true };
  assert.deepEqual(fill('robert m', roberts), []);      // would list the other Roberts
  assert.deepEqual(fill('robret fro', roberts), ['Robert Frost']);
});
test('autofill does not give away other answers', () => {
  const fill = (input, id) => complete(input, byId.get(id), known);
  assert.deepEqual(fill('robert c', 'neu-psych-person'), []);          // one letter of the last name
  assert.deepEqual(fill('mount e', 'bos-ne-mountain'), []);
  assert.deepEqual(fill('mount', 'bos-massachusetts-city'), []);       // could still be a Mount something
  assert.deepEqual(fill('westb', 'bos-massachusetts-city'), ['Westboro']);   // not Weston or Westford
  assert.deepEqual(fill('street', 'bos-orange-line'), []);
  assert.deepEqual(fill('island', 'bos-blue-line'), []);
  assert.deepEqual(fill('villag', 'bos-neighborhood'), []);
  assert.deepEqual(fill('john s', 'bos-red-sox'), []);                 // not Johnson
  assert.deepEqual(complete('parks', prompt(['Park', 10], ['Parka', 100]), known), []);
  assert.deepEqual(complete('jill a', { ...prompt(['Bill Ackman', 70]), people: true }, known), []);
});
test('autofill never helps with under 3 letters or less than half an answer, and what it fills in counts', () => {
  const size = (s) => normalize(s).replace(/^(the|a|an|my|some) /, '').replace(/ /g, '').length;
  for (const p of prompts) {
    for (const { answer } of p.answers) {
      assert.deepEqual(complete(answer.slice(0, 2), p, known), []);
      // Half typed, the last letter missing, and a third length that varies from answer to answer.
      const lengths = new Set([Math.ceil(answer.length / 2), answer.length - 1, 3 + (answer.length * 7) % Math.max(1, answer.length - 3)]);
      for (const n of [...lengths].filter((x) => x >= 3 && x < answer.length)) {
        const typed = answer.slice(0, n);
        for (const name of complete(typed, p, known)) {
          assert.ok(size(typed) / size(name) >= 0.5, `${p.id}: ${typed} -> ${name}`);
          assert.notEqual(match(name, p, known).type, 'miss', `${p.id}: ${name}`);
        }
      }
    }
  }
});
