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
export const distance = (a, b) => distances(a, b)[b.length];
// The distance from a to every start of b: entry n compares it with the first n letters.
function distances(a, b) {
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
  return d[a.length];
}

// Every name in the bank. A guess that is a real answer to another prompt was spelled
// correctly, so it is never treated as a typo ("Boston" must not become "Bolton").
// People are kept apart from everything else, so the gemstone garnet doesn't stop "Garnet"
// from meaning Kevin Garnett.
export function knownNames(prompts) {
  const known = { people: new Set(), other: new Set(), endings: new Map() };
  for (const p of prompts) {
    const set = p.people ? known.people : known.other;
    for (const a of p.answers) for (const n of [a.answer, ...a.aliases]) {
      const key = loose(normalize(n));
      if (set.has(key)) continue;
      set.add(key);
      for (const w of new Set(key.split(' ').slice(1))) known.endings.set(w, (known.endings.get(w) ?? 0) + 1);
    }
  }
  return known;
}
// Words such as "street" and "island" that end many names, so typing one says nothing about which.
const isCommonEnding = (guess, known) => [...(known?.endings ?? [])].some(([word, n]) => n > 2 && word.startsWith(guess));
const isKnown = (guess, prompt, known) => Boolean(known?.[prompt.people ? 'people' : 'other'].has(guess));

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

// Every name a prompt accepts, normalized once. Autofill reads this on each keystroke.
const prepared = new WeakMap();
function namesOf(prompt) {
  if (!prepared.has(prompt)) {
    prepared.set(prompt, prompt.answers.flatMap((answer) => [answer.answer, ...answer.aliases].map((name) => {
      const full = normalize(name);
      const key = loose(full);
      const forms = [{ text: name, key, tight: squash(key), size: key.split(' ').length }];
      // Only the last name, so it never says which Roosevelt is worth more.
      const last = surname(key);
      if (prompt.people && key.includes(' ')) forms.push({ text: name.replace(/,? (jr|sr|ii|iii|iv)\.?$/i, '').split(/\s+/).pop(), key: last, tight: last, size: 1 });
      return { name, full, key, answer, forms };
    })));
  }
  return prepared.get(prompt);
}

const result = (answers) => {
  const list = [...new Set(answers)];
  if (!list.length) return null;
  return list.length === 1 ? { type: 'hit', answer: list[0] } : { type: 'ambiguous', options: list.slice(0, 4) };
};

const plural = (a, b) => a.length > 2 && b.length > a.length && b.endsWith('s') && b[0] === a[0] && (b === `${a}s` || b === `${a}es` || (a.endsWith('y') && b === `${a.slice(0, -1)}ies`));
// "Oak tree" for "Name a type of tree": a last word that only repeats the question.
function withoutKind(guess, prompt) {
  const words = guess.split(' ');
  const kind = words.pop();
  return words.length && kind.length > 2 && normalize(prompt.text ?? '').split(' ').some((w) => w === kind || plural(w, kind)) ? words.join(' ') : null;
}

// -> { type: 'hit', answer } | { type: 'ambiguous', options } | { type: 'miss' }
// known: the result of knownNames(), so real names are not mistaken for typos.
export function match(input, prompt, known) {
  const typed = normalize(input);
  if (!typed) return { type: 'miss' };
  const guess = loose(typed);
  const names = namesOf(prompt);
  const where = (test) => result(names.filter(test).map((n) => n.answer));

  const bare = withoutKind(guess, prompt);
  const found = where((n) => n.full === typed)
    || where((n) => n.key === guess || squash(n.key) === squash(guess))
    || where((n) => plural(n.key, guess) || plural(guess, n.key))
    || (prompt.people && where((n) => surname(n.key) === guess))
    || (bare && where((n) => n.key === bare))
    || (PLACE_WORD.test(guess) && where((n) => n.key === guess.replace(PLACE_WORD, '')));
  if (found) return found;
  if (isKnown(guess, prompt, known)) return { type: 'miss' };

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

// Autofill. Offers to finish a word or phrase, or to fix its spelling, only when enough of a real
// answer has been typed, so it saves keystrokes without handing out answers. Returns up to 3 names.
const ENOUGH = 0.5;         // share of the letters needed once the last word is started
const ENOUGH_BEFORE = 0.7;  // and before that, when it would add a whole word
const LATER_WORD = 5;       // letters needed to find a name from a word in the middle of it
export function complete(input, prompt, known) {
  const guess = loose(normalize(input));
  const letters = Math.min(squash(guess).length, input.trim().length);   // "M&" is not "m and"
  if (letters < 3 || /^\d+$/.test(guess)) return [];
  const words = guess.split(' ');
  const tight = squash(guess);
  const names = namesOf(prompt);
  const all = names.flatMap((n) => n.forms);
  if (all.some(({ key }) => key === guess || plural(key, guess) || plural(guess, key))) return [];   // nothing left to finish
  // "Boston" is a finished name even where it's wrong, so it doesn't suggest The Bostonians.
  // Shorter words are names of too many things to tell ("port" can still become Porter).
  const finished = letters > 4 && isKnown(guess, prompt, known);
  if (finished && words.length === 1) return [];
  // If some answer starts this way, the guess is right so far and nothing is a typo.
  // Spaces don't matter, except that "John s" isn't the start of Johnson.
  const starts = (form) => form.key.startsWith(guess) || (!(prompt.people && form.size === 1) && form.tight.startsWith(tight));
  const begun = all.some(starts);
  // Longer guesses can have more typos. Numbers have to be exact.
  const slack = /\d/.test(guess) || letters < 5 ? 0 : letters < 8 ? 1 : letters < 12 ? 2 : 3;

  const picks = new Map();   // the closest name for each answer
  for (const { answer, forms } of finished ? [] : names) {
    for (const form of forms) {
      if (begun && !starts(form)) continue;
      const started = words.length >= form.size;
      if (letters / form.tight.length < (started ? ENOUGH : ENOUGH_BEFORE)) continue;
      // "Robert c" is over half of Robert Cialdini, but only one letter of the part that matters.
      const last = form.key.split(' ')[words.length - 1];
      if (started && words.length > 1 && last && words.at(-1).length < Math.max(2, last.length / 2)) continue;
      const off = begun ? 0 : typos(guess, form.key, slack);
      if (off <= slack && off < (picks.get(answer)?.off ?? Infinity)) picks.set(answer, { text: form.text, off });
    }
  }
  const best = Math.min(...[...picks.values()].map((p) => p.off));
  let found = [...picks.values()].filter((p) => p.off === best).map((p) => p.text);
  // "Fine arts" finds the Museum of Fine Arts, but "island" must not list every island.
  if (!found.length && !begun && !prompt.people && letters >= LATER_WORD && !isCommonEnding(guess, known)) {
    const later = names.filter((n) => n.key.includes(` ${guess}`));
    if (new Set(later.map((n) => n.answer)).size === 1 && letters / squash(later[0].key).length >= ENOUGH) found = [later[0].name];
  }
  return [...new Set(found)].sort((a, b) => a.length - b.length).slice(0, 3);
}

// Mistakes between a guess and the start of a name, word by word: every word but the last has to be
// complete, and a word under 4 letters has to be right, so "Robert M" doesn't list the other Roberts.
// A wrong first letter is allowed only in a longer guess with nothing else wrong.
function typos(guess, key, slack) {
  if (!slack || /\d/.test(key)) return Infinity;
  const a = guess.split(' ');
  const b = key.split(' ');
  if (a.length > b.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length && sum <= slack; i++) {
    const room = allowance(a[i].length);
    const d = i < a.length - 1 ? distance(a[i], b[i]) : Math.min(...distances(a[i], b[i].slice(0, a[i].length + room)));
    if (d > room) return Infinity;
    sum += d;
  }
  return key[0] === guess[0] || (squash(guess).length >= 6 && sum === 1) ? sum : Infinity;
}
