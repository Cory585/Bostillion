import { match, knownNames } from './match.js';
import { SECONDS, READ_SECONDS, TIERS, tierFor, rankFor, shareText } from './rules.js';
import { createScene } from './scene.js';
import { sounds, wake, isMuted, toggleMute } from './sound.js';
import { load, save } from './storage.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const scene = createScene($('scene'));
let games = null;
let known = null;     // every answer in the bank, so real names aren't mistaken for typos

let gameNo = 0;       // zero-based
let game = [];
let index = 0;
let results = [];
let rejects = [];
let phase = 'home';   // home, read, answer, moving, reveal, recap
let deadline = 0;
let lastSecond = 0;
let revealedAt = 0;

const total = () => results.reduce((n, r) => n + r.points, 0);
const show = (id, on) => { $(id).hidden = !on; };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Keep the game inside the space left above a phone keyboard.
function fit() {
  const v = window.visualViewport;
  const h = v ? v.height : innerHeight;
  app.style.setProperty('--vh', `${h}px`);
  app.style.top = `${v ? v.offsetTop : 0}px`;
  app.classList.toggle('short', h < 520);
  app.classList.toggle('tiny', h < 340);
}
window.visualViewport?.addEventListener('resize', fit);
window.visualViewport?.addEventListener('scroll', fit);
addEventListener('resize', fit);
fit();

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function hint(...nodes) { $('hint').replaceChildren(...nodes); }
// Without the clock there has to be another way past a prompt you can't answer.
const skip = () => el('button', { type: 'button', textContent: 'Skip this one', onclick: () => phase === 'answer' && settle(null) });
function drawMute() {
  $('mute').textContent = isMuted() ? '🔇' : '🔊';
  $('mute').setAttribute('aria-pressed', isMuted());
}
function drawPips() {
  $('pips').replaceChildren(...game.map((_, i) => {
    const pip = el('li', { className: i === index && phase !== 'reveal' ? 'now' : '' });
    if (results[i]) pip.style.background = tierFor(results[i].points).color;
    return pip;
  }));
}

function begin(no) {
  gameNo = no % games.length;
  game = games[gameNo];
  index = 0; results = []; rejects = [];
  $('distance').textContent = '0';
  scene.reset();
  show('recap', false);
  app.dataset.screen = 'play';
  ask();
}

// Called straight from a tap so phones will open the keyboard.
function ask() {
  phase = 'read';
  show('reveal', false); show('next', false);
  $('count').textContent = `Prompt ${index + 1} of 7`;
  $('prompt').textContent = game[index].text;
  show('sign', true); show('dock', true);
  $('guess').value = '';
  $('guess').focus({ preventScroll: true });
  hint(el('span', { textContent: 'Read it. The clock is about to start.' }));
  $('fuse').style.transform = 'scaleX(1)';
  $('signal').className = 'signal wait';
  $('signal').textContent = READ_SECONDS;
  deadline = performance.now() + READ_SECONDS * 1000;
  lastSecond = READ_SECONDS;
  drawPips();
  scene.ready();
}

function clock(now) {
  requestAnimationFrame(clock);
  if (phase !== 'read' && phase !== 'answer') return;
  const left = (deadline - now) / 1000;
  if (phase === 'read') {
    if (left > 0) { $('signal').textContent = Math.ceil(left); return; }
    phase = 'answer';
    deadline = now + SECONDS * 1000;
    lastSecond = SECONDS + 1;
    $('signal').className = 'signal';
    hint();
    sounds.go();
    if ($('noclock').checked) { $('signal').textContent = '∞'; hint(skip()); }
    return;
  }
  if ($('noclock').checked) return;
  if (left <= 0) { settle(null); return; }
  $('fuse').style.transform = `scaleX(${left / SECONDS})`;
  const second = Math.ceil(left);
  if (second !== lastSecond) {
    lastSecond = second;
    $('signal').textContent = second;
    $('signal').classList.toggle('low', second <= 5);
    if (second <= 5) sounds.tick();
  }
}
requestAnimationFrame(clock);

$('dock').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('guess').value.trim();
  if (phase !== 'answer' || !text) return;
  const found = match(text, game[index], known);
  if (found.type === 'hit') { settle(found.answer); return; }
  if (found.type === 'ambiguous') {
    hint(el('span', { textContent: 'Which one?' }), ...found.options.map((answer) =>
      el('button', { type: 'button', textContent: answer.answer, onclick: () => phase === 'answer' && settle(answer) })));
    return;
  }
  const again = rejects.some((r) => r.prompt === game[index].text && r.guess.toLowerCase() === text.toLowerCase());
  if (!again) rejects.push({ prompt: game[index].text, guess: text });
  hint(el('span', { textContent: `“${text}” isn't on the list. Try another.` }), ...($('noclock').checked ? [skip()] : []));
  $('guess').select();
  sounds.nope();
  $('dock').classList.remove('shake');
  void $('dock').offsetWidth;   // restarts the shake
  $('dock').classList.add('shake');
});

async function settle(answer) {
  phase = 'moving';
  const points = answer ? answer.points : 0;
  const before = total();
  results.push({ prompt: game[index], answer: answer?.answer ?? null, points });
  $('guess').blur();
  show('sign', false); show('dock', false);
  if (points) {
    let passed = 0;
    await scene.launch(points, {
      onSlide: sounds.slide,
      onBounce: (i) => { passed = TIERS[i + 1].points; sounds.bounce(i); $('distance').textContent = before + passed; },
      onLand: () => (points === 100 ? sounds.legend() : sounds.land()),
    });
  } else {
    await scene.storrow(sounds.crash);
  }
  const tier = tierFor(points);
  $('distance').textContent = total();
  $('reveal').style.setProperty('--tier', tier.color);
  $('tier').textContent = tier.name;
  $('said').textContent = answer ? `${answer.answer}: +${points}` : `${$('noclock').checked ? 'Skipped' : 'Out of time'}: +0`;
  $('line').textContent = tier.line;
  phase = 'reveal';
  show('reveal', true);
  drawPips();
  $('next').textContent = index === 6 ? 'See how far you got' : 'Keep going';
  await pause(150);
  revealedAt = performance.now();
  show('next', true);
  $('next').focus({ preventScroll: true });
}

$('next').addEventListener('click', () => {
  // A second tap meant for the answer shouldn't skip the result.
  if (phase !== 'reveal' || performance.now() - revealedAt < 350) return;
  index += 1;
  if (index < 7) ask(); else recap();
});

function recap() {
  phase = 'recap';
  saveNext();
  app.dataset.screen = 'recap';
  show('reveal', false); show('next', false);
  const sum = total();
  $('gameno').textContent = `Test game ${gameNo + 1} of ${games.length}`;
  $('rank').textContent = rankFor(sum);
  $('copied').textContent = '';
  $('listcopied').textContent = '';
  $('log').replaceChildren(...results.map(logRow));
  $('rejected').replaceChildren(...rejects.map((r) =>
    el('li', {}, el('label', {}, el('input', { type: 'checkbox' }), el('span', { textContent: `${r.guess} (${r.prompt})` })))));
  show('appeals', rejects.length > 0);
  show('recap', true);
  $('recap').scrollTop = 0;
  $('recap').focus({ preventScroll: true });
  sounds.finish();
  countUp(sum);
}

function countUp(sum) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { $('total').textContent = sum; return; }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 900);
    $('total').textContent = Math.round(sum * (1 - (1 - t) ** 3));
    if (t < 1 && phase === 'recap') requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function logRow(r) {
  const tier = tierFor(r.points);
  const chip = el('span', { className: 'chip', textContent: `${tier.name} ${r.points}` });
  chip.style.setProperty('--tier', tier.color);
  const list = el('dl');
  for (const t of [...TIERS].reverse()) {
    const names = r.prompt.answers.filter((a) => a.points === t.points).map((a) => a.answer);
    if (names.length) list.append(el('div', {}, el('dt', { textContent: `${t.name}, ${t.points}` }), el('dd', { textContent: names.join(', ') })));
  }
  return el('li', {}, el('details', {}, el('summary', {},
    el('span', { textContent: r.prompt.text }), chip,
    el('b', { textContent: r.answer ?? 'No answer' }),
    el('small', { textContent: `See all ${r.prompt.answers.length} answers` })), list));
}

async function copy(text, done, status) {
  try {
    await navigator.clipboard.writeText(text);
    $(status).textContent = done;
  } catch {
    $(status).textContent = `Copying is blocked here. Copy this instead: ${text}`;
  }
}
$('share').addEventListener('click', () => copy(shareText(gameNo + 1, results) + ($('noclock').checked ? ' (no clock)' : ''), 'Result copied.', 'copied'));
$('copyrejects').addEventListener('click', () => {
  const ticked = [...$('rejected').querySelectorAll('input')].map((box, i) => box.checked && rejects[i]).filter(Boolean);
  if (!ticked.length) { $('listcopied').textContent = 'Tick at least one guess first.'; return; }
  copy(ticked.map((r) => `${r.guess} | ${r.prompt}`).join('\n'), 'List copied.', 'listcopied');
});
$('again').addEventListener('click', () => { wake(); begin(gameNo + 1); });
$('mute').addEventListener('click', () => { toggleMute(); wake(); drawMute(); });
$('start').addEventListener('click', () => { if (!games) { fetchGames(); return; } wake(); begin(startAt()); });

const saveNext = () => save('bos-next', String((gameNo + 1) % games.length));
// ?game=3 opens a particular game; otherwise carry on from the last one played.
function startAt() {
  const asked = Number(new URLSearchParams(location.search).get('game'));
  if (Number.isInteger(asked) && asked >= 1 && asked <= games.length) return asked - 1;
  return (Number(load('bos-next')) || 0) % games.length;
}
drawMute();

async function fetchGames() {
  $('start').disabled = true;
  $('start').textContent = 'Loading';
  $('loadfail').textContent = '';
  try {
    const res = await fetch('data.json');
    if (!res.ok) throw new Error(`data.json: ${res.status}`);
    const loaded = await res.json();
    known = knownNames(loaded.flat());
    games = loaded;
    $('start').textContent = 'Hit the slide';
  } catch {
    $('start').textContent = 'Try again';
    $('loadfail').textContent = "The questions didn't load. Check your connection.";
  }
  $('start').disabled = false;
}
fetchGames();
