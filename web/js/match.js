// Answer matching. Pure functions, shared by the browser, the content checker and the tests.

export const normalize = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/#/g, ' sharp ')
    .replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Small differences in how people write the same thing.
const loose = (key) => key
  .replace(/^(the|a|an|my|some) (?=.)/, '')
  .replace(/\brt (?=\d)/g, 'route ');
const squash = (key) => key.replace(/ /g, '');
const PLACE_WORD = / (square|station|stop|hall|building)$/;
const surname = (key) => key.replace(/ (jr|sr|ii|iii|iv)$/, '').split(' ').pop();

// Edit distance where swapping two neighbouring letters counts as one mistake.
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// Every name in the bank. A guess that is a real answer to another prompt was spelled
// correctly, so it is never treated as a typo ("Boston" must not become "Bolton").
export const knownNames = (prompts) => new Set(prompts.flatMap((p) =>
  p.answers.flatMap((a) => [a.answer, ...a.aliases].map((n) => loose(normalize(n))))));

const allowance = (length) => (length < 4 ? 0 : length < 8 ? 1 : 2);

// Mistakes between two names, compared word by word so that a short word such as
// "Ray" or "HW" has to be exact. Infinity when they are too different.
function mistakes(guess, key) {
  const a = guess.split(' ');
  const b = key.split(' ');
  if (a.length !== b.length || a[0][0] !== b[0][0]) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (/\d/.test(a[i] + b[i])) return Infinity;   // 1984 is not a typo for 1986
    const d = distance(a[i], b[i]);
    if (d > allowance(Math.min(a[i].length, b[i].length))) return Infinity;
    sum += d;
  }
  return sum <= 2 ? sum : Infinity;
}

const result = (answers) => {
  const list = [...new Set(answers)];
  if (!list.length) return null;
  return list.length === 1 ? { type: 'hit', answer: list[0] } : { type: 'ambiguous', options: list.slice(0, 4) };
};

// -> { type: 'hit', answer } | { type: 'ambiguous', options } | { type: 'miss' }
// known: the set from knownNames(), so real names are not mistaken for typos.
export function match(input, prompt, known = new Set()) {
  const typed = normalize(input);
  if (!typed) return { type: 'miss' };
  const guess = loose(typed);
  const names = prompt.answers.flatMap((answer) =>
    [answer.answer, ...answer.aliases].map((n) => ({ full: normalize(n), key: loose(normalize(n)), answer })));
  const where = (test) => result(names.filter(test).map((n) => n.answer));

  const plural = (a, b) => a.length > 3 && b === `${a}s`;
  const found = where((n) => n.full === typed)
    || where((n) => n.key === guess || squash(n.key) === squash(guess))
    || where((n) => plural(n.key, guess) || plural(guess, n.key))
    || (prompt.people && where((n) => surname(n.key) === guess))
    || (PLACE_WORD.test(guess) && where((n) => n.key === guess.replace(PLACE_WORD, '')));
  if (found) return found;
  if (known.has(guess)) return { type: 'miss' };

  let best = Infinity;
  let close = [];
  for (const n of names) {
    const keys = prompt.people ? [n.key, surname(n.key)] : [n.key];
    for (const key of keys) {
      const d = mistakes(guess, key);
      if (d === Infinity || d > best) continue;
      if (d < best) { best = d; close = []; }
      close.push({ key, answer: n.answer });
    }
  }
  // Four-letter answers are too short to accept on a typo, but they still make it unclear.
  if (!close.some((n) => squash(n.key).length > 4)) return { type: 'miss' };
  return result(close.map((n) => n.answer));
}

// What an answer left in the box is worth when time runs out: the answer it matches, or null.
// If it could mean several, there is no time left to ask, so it counts as the lowest.
export function atBuzzer(input, prompt, known) {
  const found = match(input, prompt, known);
  if (found.type === 'hit') return found.answer;
  if (found.type === 'ambiguous') return found.options.reduce((low, a) => (a.points < low.points ? a : low));
  return null;
}
