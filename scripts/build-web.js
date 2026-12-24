// Builds web/data.json, the numbered test games, from content/prompts.json.
// Usage: node scripts/build-web.js [--check]   (--check fails if anything is out of date)
//
// content/games.json records which prompts are in which game. Existing games keep their
// numbers and prompts; only deleted prompts are replaced, and new prompts become new games.
// Each game: 3 Northeastern, 3 Boston, 1 wildcard, at most 2 open-ended.
const fs = require('fs');
const path = require('path');

const ORDER = ['boston', 'northeastern', 'boston', 'northeastern', 'wildcard', 'boston', 'northeastern'];
const MAX_OPEN = 2;

function deal(prompts, previous) {
  const byId = new Map(prompts.map((p) => [p.id, p]));
  const games = previous.map((ids) => ORDER.map((category, i) => {
    const p = byId.get(ids[i]);
    return p && p.category === category ? p : null;
  }));
  const used = new Set(games.flat().filter(Boolean));
  const spare = {};
  for (const c of new Set(ORDER)) spare[c] = prompts.filter((p) => p.category === c && !used.has(p));

  // Whole new games from whatever is left after patching holes in the old ones.
  const holes = (c) => games.flat().filter((p, i) => !p && ORDER[i % 7] === c).length;
  const extra = Math.min(...Object.keys(spare).map((c) =>
    Math.floor((spare[c].length - holes(c)) / ORDER.filter((o) => o === c).length)));
  // A negative number means prompts were deleted: drop the last games and reuse their prompts.
  if (extra < 0) return deal(prompts, previous.slice(0, -1));
  for (let i = 0; i < extra; i++) games.push(ORDER.map(() => null));

  // Place open-ended prompts first, each in the game that has the fewest.
  const openIn = (g) => g.filter((p) => p?.openEnded).length;
  for (const c of Object.keys(spare)) {
    for (const p of spare[c].filter((x) => x.openEnded)) {
      const room = games.filter((g) => openIn(g) < MAX_OPEN && g.some((x, i) => !x && ORDER[i] === c));
      if (!room.length) continue;
      const game = room.reduce((a, b) => (openIn(b) < openIn(a) ? b : a));
      game[game.findIndex((x, i) => !x && ORDER[i] === c)] = p;
    }
    const plain = spare[c].filter((x) => !x.openEnded);
    for (const g of games) ORDER.forEach((o, i) => { if (o === c && !g[i]) g[i] = plain.shift() ?? null; });
  }
  // Too many open-ended prompts to fill every slot: keep the games that are complete.
  return games.filter((g) => g.every(Boolean));
}

module.exports = { deal, ORDER, MAX_OPEN };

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
