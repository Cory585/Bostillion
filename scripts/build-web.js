// Builds web/data.json, the numbered test games, from content/prompts.json.
// Usage: node scripts/build-web.js [--check]   (--check fails if anything is out of date)
//
// content/games.json records which prompts are in which game. Existing games keep their
// numbers and prompts; only prompts that were deleted or changed level are replaced, and new prompts become new games.
// Each game runs from easy to hard: 4 prompts anyone can answer, 2 that take some knowledge and
// 1 that takes local or specialist knowledge. At least 2 are Boston and 2 Northeastern, at most
// 3 are open-ended.
const fs = require('fs');
const path = require('path');

const LEVELS = ['easy', 'easy', 'easy', 'easy', 'medium', 'medium', 'hard'];
const MAX_OPEN = 3;
const MIN_LOCAL = 2;
// Prompts that feel alike are kept off the same day where possible.
const TOPICS = Object.entries({
  food: /-(dining|vending|food|ballpark|seafood|chowder|dunkin|apple|north-end|coffee|grocery|ben-jerrys|ice-cream|bread|pasta|breakfast|cheese|fruit|herb|vegetable|pizza|candy|cereal|soft-drink|cookie|sandwich)/,
  politics: /president|governor|mayor|signer/,
  hockey: /hockey|bruin|nhl|pwhl|beanpot|cup-year/,
  screen: /cartoon|sitcom|movie|disney|-tv|chris-evans|departed|wahlberg|john-williams|gbh|cheers|streaming/,
  clothes: /-wear|outfit|-hat|shoe/,
  snow: /winter|snow|-ski/,
  places: /country|state|capital|currency|-city/,
  animals: /zoo|insect|sea-creature|bird|whale|dog|farm/,
  excuses: /excuse|late/,
  music: /band|song|music|instrument|taylor|berklee/,
  apps: /-app$/,
  heroes: /superhero|superpower/,
  jobs: /-job$/,
  school: /school-supply|hs-subject|first-class|major|ap-exam|backpack/,
});
const topicsOf = (id) => TOPICS.filter(([, test]) => test.test(id)).map(([topic]) => topic);

// A fixed shuffle, so neighbouring prompts in the files don't land in the same week.
function mix(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

function deal(prompts, previous) {
  const byId = new Map(prompts.map((p) => [p.id, p]));
  const used = new Set(previous.flat());
  const pool = prompts.filter((p) => !used.has(p.id)).sort((a, b) => mix(a.id) - mix(b.id));
  const count = (list, test) => list.filter(test).length;
  const kind = (p) => `${p.level} ${p.category} ${p.openEnded}`;
  const kinds = (list) => list.reduce((n, p) => n.set(kind(p), (n.get(kind(p)) ?? 0) + 1), new Map());
  const atStart = kinds(pool);

  // Fill the empty slots of a game, hardest first because that leaves the most choice for the rest.
  // Returns null, leaving the pool alone, if there is nothing suitable.
  function fill(slots) {
    const game = [...slots];
    const taken = [];
    for (let i = LEVELS.length - 1; i >= 0; i--) {
      if (game[i]) continue;
      const have = game.filter(Boolean);
      const left = LEVELS.length - have.length;
      const need = (c) => (c === 'wildcard' ? 0 : Math.max(0, MIN_LOCAL - count(have, (p) => p.category === c)));
      const needed = need('boston') + need('northeastern');
      const fits = pool.filter((p) => p.level === LEVELS[i] && !taken.includes(p)
        && !(p.openEnded && count(have, (x) => x.openEnded) >= MAX_OPEN)
        && (needed < left || need(p.category) > 0));
      if (!fits.length) return null;
      const topics = new Set(have.flatMap((p) => topicsOf(p.id)));
      const fresh = fits.filter((p) => !topicsOf(p.id).some((t) => topics.has(t)));
      const choice = fresh.length ? fresh : fits;
      // Draw from the kind with the largest share left, so each is spread evenly over the days.
      const now = kinds(pool.filter((p) => !taken.includes(p)));
      const share = (p) => now.get(kind(p)) / atStart.get(kind(p));
      game[i] = choice.reduce((a, b) => (share(b) > share(a) ? b : a));
      taken.push(game[i]);
    }
    for (const p of taken) pool.splice(pool.indexOf(p), 1);
    return game;
  }

  const games = [];
  for (const [n, ids] of previous.entries()) {
    // A prompt that was deleted or given another level leaves a hole. Day 1 predates levels.
    const slots = ids.map((id, i) => {
      const p = byId.get(id);
      return p && (n === 0 || p.level === LEVELS[i]) ? p : null;
    });
    const game = slots.every(Boolean) ? slots : fill(slots);
    // Nothing left to patch it with: drop the last game and reuse its prompts.
    if (!game) return deal(prompts, previous.slice(0, -1));
    games[n] = game;
  }
  for (let game = fill(LEVELS.map(() => null)); game; game = fill(LEVELS.map(() => null))) games.push(game);
  return games;
}

module.exports = { deal, LEVELS, MAX_OPEN, MIN_LOCAL };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8').replace(/\r\n/g, '\n');
  const prompts = JSON.parse(read('content', 'prompts.json'));
  const games = deal(prompts, JSON.parse(read('content', 'games.json')));
  const slim = ({ id, text, people, answers }) => ({ id, text, people, answers });
  const files = [
    ['content/games.json', `[\n${games.map((g) => `  ${JSON.stringify(g.map((p) => p.id))}`).join(',\n')}\n]\n`],
    ['web/data.json', JSON.stringify(games.map((g) => g.map(slim)))],
  ];
  if (process.argv.includes('--check')) {
    const stale = files.filter(([file, text]) => read(file) !== text).map(([file]) => file);
    if (stale.length) {
      console.error(`${stale.join(', ')} out of date. Run: npm run build`);
      process.exit(1);
    }
  } else {
    for (const [file, text] of files) fs.writeFileSync(path.join(root, file), text);
    console.log(`Wrote web/data.json: ${games.length} games`);
  }
}
