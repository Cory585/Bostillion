// Deals content/prompts.json into numbered test games and writes web/data.json.
// Each game: 3 Northeastern, 3 Boston, 1 wildcard, at most 2 open-ended.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const prompts = JSON.parse(fs.readFileSync(path.join(root, 'content', 'prompts.json'), 'utf8'));

// Seeded, so the same prompt bank always deals the same games.
let seed = 1897;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const shuffle = (list) => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

const pool = (category) => shuffle(prompts.filter((p) => p.category === category));
const piles = { n: pool('northeastern'), b: pool('boston'), w: pool('wildcard') };
const ORDER = ['b', 'n', 'b', 'n', 'w', 'b', 'n'];
const count = Math.min(Math.floor(piles.n.length / 3), Math.floor(piles.b.length / 3), piles.w.length);
const games = Array.from({ length: count }, () => ORDER.map((k) => piles[k].pop()));

// Swap same-category prompts between games until none has more than two open-ended.
const open = (g) => g.filter((p) => p.openEnded).length;
for (const game of games) {
  for (let slot = 0; slot < 7 && open(game) > 2; slot++) {
    if (!game[slot].openEnded) continue;
    const other = games.find((g) => open(g) < 2 && !g[slot].openEnded);
    if (other) [game[slot], other[slot]] = [other[slot], game[slot]];
  }
}
if (games.some((g) => open(g) > 2)) throw new Error('Could not keep open-ended prompts to two per game');

const slim = (p) => ({ id: p.id, text: p.text, answers: p.answers });
fs.writeFileSync(path.join(root, 'web', 'data.json'), JSON.stringify(games.map((g) => g.map(slim))));
console.log(`Wrote web/data.json: ${games.length} games`);
