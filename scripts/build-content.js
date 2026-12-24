// Checks content/prompts/*.txt and writes content/prompts.json.
// Usage: node scripts/build-content.js [--write | --check]   (--check fails if the JSON is out of date)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'content', 'prompts');
const TIERS = [10, 25, 45, 70, 100];
const FLAGS = { r: 'research', m: 'memory', v: 'volatile', o: 'open-ended', p: 'people', e: 'easy', h: 'hard' };

// The game's own normalization, so the checker sees duplicates exactly as a player would.
const { normalize } = require('../web/js/match.js');

const errors = [];
const prompts = [];
const ids = new Set();

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()) {
  let prompt = null;
  let seen = null;
  fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/).forEach((line, i) => {
    const fail = (msg) => errors.push(`${file}:${i + 1} ${msg}`);
    if (!line.trim() || line.startsWith('#')) return;

    const head = line.match(/^@(\S+) \| ([a-z,]+) \| (.+)$/);
    if (head) {
      const [, id, flags, text] = head;
      if (ids.has(id)) fail(`duplicate prompt id ${id}`);
      ids.add(id);
      const names = flags.split(',').map((f) => FLAGS[f] || fail(`unknown flag ${f}`));
      if (names.includes('research') === names.includes('memory')) fail(`${id}: needs exactly one of r or m`);
      if (names.includes('easy') && names.includes('hard')) fail(`${id}: can't be both e and h`);
      prompt = {
        id, text, category: path.basename(file, '.txt'), status: 'draft',
        basis: names.includes('research') ? 'research' : 'memory',
        volatile: names.includes('volatile'), openEnded: names.includes('open-ended'),
        people: names.includes('people'),
        level: names.includes('easy') ? 'easy' : names.includes('hard') ? 'hard' : 'medium',
        answers: [],
      };
      prompts.push(prompt);
      seen = new Map();
      return;
    }

    const tier = line.match(/^(\d+): (.+)$/);
    if (!tier || !prompt) return fail(`cannot read: ${line.slice(0, 60)}`);
    const points = Number(tier[1]);
    if (!TIERS.includes(points)) fail(`unknown tier ${points}`);
    for (const raw of tier[2].split(';')) {
      const names = raw.split('=').map((s) => s.trim());
      if (names.some((n) => !normalize(n))) { fail(`empty answer in ${prompt.id}`); continue; }
      const own = new Set();
      for (const name of names) {
        const key = normalize(name);
        if (own.has(key)) continue;
        own.add(key);
        if (seen.has(key)) fail(`${prompt.id}: "${name}" repeats "${seen.get(key)}"`);
        seen.set(key, name);
      }
      prompt.answers.push({ answer: names[0], aliases: names.slice(1), points });
    }
  });
}

for (const p of prompts) if (p.answers.length < 5) errors.push(`${p.id}: only ${p.answers.length} answers`);

const count = (c) => prompts.filter((p) => p.category === c).length;
const [neu, bos, wild] = ['northeastern', 'boston', 'wildcard'].map(count);
console.log(`${prompts.length} prompts (${neu} Northeastern, ${bos} Boston, ${wild} wildcard), ` +
  `${prompts.reduce((n, p) => n + p.answers.length, 0)} answers`);
const at = (level) => prompts.filter((p) => p.level === level).length;
console.log(`${at('easy')} easy, ${at('medium')} medium, ${at('hard')} hard`);
console.log(`Backed by research notes: ${prompts.filter((p) => p.basis === 'research').length}`);

if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n${errors.join('\n')}`);
  process.exit(1);
}
const out = path.join(root, 'content', 'prompts.json');
const json = JSON.stringify(prompts, null, 1) + '\n';
if (process.argv.includes('--write')) {
  fs.writeFileSync(out, json);
  console.log('Wrote content/prompts.json');
} else if (process.argv.includes('--check') && fs.readFileSync(out, 'utf8').replace(/\r\n/g, '\n') !== json) {
  console.error('content/prompts.json is out of date. Run: npm run build');
  process.exit(1);
}
