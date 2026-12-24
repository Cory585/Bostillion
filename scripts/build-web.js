// Builds web/data.json, the numbered test games, from content/prompts.json.
// Usage: node scripts/build-web.js [--check]   (--check fails if anything is out of date)
//
// content/games.json records which prompts are in which game. Existing games keep their
// numbers and prompts; only deleted prompts are replaced, and new prompts become new games.
// Each game runs from easy to hard: 4 prompts anyone can answer, 2 that take some knowledge and
// 1 that takes local or specialist knowledge. At least 2 are Boston and 2 Northeastern, at most
// 3 are open-ended.
const fs = require('fs');
const path = require('path');

const LEVELS = ['easy', 'easy', 'easy', 'easy', 'medium', 'medium', 'hard'];
const MAX_OPEN = 3;
const MIN_LOCAL = 2;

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
      // Draw from whichever kind has the most left, so no kind runs out early.
      const kind = (p) => `${p.category} ${p.openEnded}`;
      const size = new Map();
      for (const p of fits) size.set(kind(p), (size.get(kind(p)) ?? 0) + 1);
      const most = Math.max(...size.values());
      game[i] = fits.find((p) => size.get(kind(p)) === most);
      taken.push(game[i]);
    }
    for (const p of taken) pool.splice(pool.indexOf(p), 1);
    return game;
  }

  const games = [];
  for (const [n, ids] of previous.entries()) {
    const slots = ids.map((id) => byId.get(id) ?? null);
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
