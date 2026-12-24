// Answer matching. Pure functions, shared by the browser, the content checker and the tests.

export const normalize = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/#/g, ' sharp ')
    .replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const loose = (key) => key.replace(/^(the|a|an|my|some) (?=.)/, '');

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

const allowance = (length) => (length < 5 ? 0 : length < 9 ? 1 : 2);

// -> { type: 'hit', answer } | { type: 'ambiguous', options } | { type: 'miss' }
export function match(input, prompt) {
  const guess = normalize(input);
  if (!guess) return { type: 'miss' };
  const names = prompt.answers.flatMap((answer) =>
    [answer.answer, ...answer.aliases].map((n) => ({ key: normalize(n), answer })));

  const exact = names.find((n) => n.key === guess);
  if (exact) return { type: 'hit', answer: exact.answer };

  const bare = loose(guess);
  const same = (k) => k === bare || k === `${bare}s` || `${k}s` === bare;
  const near = new Set(names.filter((n) => same(loose(n.key))).map((n) => n.answer));
  if (near.size === 1) return { type: 'hit', answer: [...near][0] };
  if (near.size > 1) return { type: 'ambiguous', options: [...near].slice(0, 3) };

  // One digit off is a different answer (1986 vs 1984), never a typo.
  if (/\d/.test(bare)) return { type: 'miss' };
  let best = Infinity;
  let found = new Set();
  for (const n of names) {
    const key = loose(n.key);
    const max = allowance(Math.min(key.length, bare.length));
    if (!max || key[0] !== bare[0] || Math.abs(key.length - bare.length) > max) continue;
    const d = distance(bare, key);
    if (d > max || d > best) continue;
    if (d < best) { best = d; found = new Set(); }
    found.add(n.answer);
  }
  if (found.size === 1) return { type: 'hit', answer: [...found][0] };
  if (found.size > 1) return { type: 'ambiguous', options: [...found].slice(0, 3) };
  return { type: 'miss' };
}
