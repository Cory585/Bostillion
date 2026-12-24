import { match, atBuzzer, complete, knownNames } from './match.js';
import { SECONDS, READ_SECONDS, TIERS, RANKS, EXAMPLE, tierFor, rankIndex, shareText, standing } from './rules.js';
import { createScene, STOPS } from './scene.js';
import { pack, unpack } from './progress.js';
import { drawTrip } from './map.js';
import { sounds, wake, isMuted, toggleMute } from './sound.js';
import { load, save } from './storage.js';
import { dayNumber, gameFor, untilNext, countdown, readStats, tally, streakOn } from './daily.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const scene = createScene($('scene'));
let games = null;
let known = null;     // every answer in the bank, so real names aren't mistaken for typos

let day = null;       // the daily game's number, or null for practice
let gameNo = 0;       // zero-based
let game = [];
let index = 0;
let results = [];
let rejects = [];
let phase = 'home';   // home, read, answer, moving, reveal, recap
let deadline = 0;
let lastSecond = 0;
let revealedAt = 0;
let untimed = false;  // fixed when a game starts, so a refresh can't switch the clock off
let session = 0;      // goes up when a game starts or is left, which abandons anything still animating
let waiting = null;   // a saved game to pick up from the home screen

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
  app.classList.toggle('wide', h < 520 && innerWidth >= 640);
  frame();
}

// Tell the scene how much of the top and bottom the page covers, so it plays out in between.
let framed = '';
function frame() {
  const box = app.getBoundingClientRect();
  // Offsets ignore the slide-in animations, so this is where things will come to rest.
  const edge = (id, side) => {
    let y = side === 'bottom' ? $(id).offsetHeight : 0;
    if (!$(id).offsetHeight) return null;
    for (let e = $(id); e && e !== app; e = e.offsetParent) y += e.offsetTop;
    return y;
  };
  let top; let foot;
  if (phase === 'home') { top = edge('hometop', 'bottom'); foot = edge('homefoot', 'top'); }
  else if (phase === 'read' || phase === 'answer') { top = edge('sign', 'bottom'); foot = edge('dock', 'top'); }
  else if (phase === 'moving' || phase === 'reveal') { top = edge('reveal', 'bottom'); foot = box.height - (app.classList.contains('short') ? 78 : 98); }
  else return;
  const next = { top: Math.max(0, Math.round(top ?? 0)), bottom: Math.max(0, Math.round(box.height - (foot ?? box.height))) };
  if (framed === `${next.top} ${next.bottom}`) return;
  framed = `${next.top} ${next.bottom}`;
  scene.frame(next);
}
const watch = new ResizeObserver(frame);
for (const id of ['hometop', 'homefoot', 'sign', 'dock', 'reveal']) watch.observe($(id));
window.visualViewport?.addEventListener('resize', fit);
window.visualViewport?.addEventListener('scroll', fit);
addEventListener('resize', fit);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function hint(...nodes) { $('hint').replaceChildren(...nodes); }
// Without the clock there has to be another way past a prompt you can't answer.
const skip = () => el('button', { type: 'button', textContent: 'Skip this one', onclick: () => phase === 'answer' && settle(null) });
function drawMute() {
  $('mute').setAttribute('aria-pressed', isMuted());
}
function drawPips() {
  $('pips').replaceChildren(...game.map((_, i) => {
    const pip = el('li', { className: i === index && phase !== 'reveal' ? 'now' : '' });
    if (results[i]) pip.style.background = tierFor(results[i].points).color;
    return pip;
  }));
}

function begin() {
  day = practice === null ? dayNumber(Date.now()) : null;
  gameNo = practice ?? gameFor(day, games.length);
  game = games[gameNo];
  results = []; rejects = []; untimed = $('noclock').checked;
  enter();
  ask();
}
function enter() {
  session += 1;
  waiting = null;
  index = results.length;
  $('distance').textContent = total();
  scene.reset(total());
  show('recap', false);
  app.dataset.screen = 'play';
}
// Carry on with a saved game. A prompt that was on screen keeps the time it has left,
// counted as if the page had never closed.
function resume(saved) {
  ({ day, gameNo, game, results, rejects, untimed } = saved);
  enter();
  if (index >= game.length) { recap(); return; }
  ask(saved.left === null ? undefined : Math.max(0, saved.left - (Date.now() - saved.at)));
}
const slot = () => (practice === null ? 'bos-game' : 'bos-practice');
let latest = null;    // the same thing in memory, for browsers that block storage
function keep(endsAt = null) {
  latest = pack({ day, gameNo, game, results, rejects, untimed, endsAt });
  save(slot(), latest);
}

// There is one try at each daily game, so leaving it keeps it. Practice games are thrown away.
function goHome() {
  session += 1;
  phase = 'home';
  if (practice !== null) { latest = null; save(slot(), ''); }
  waiting = findSaved();
  for (const id of ['sign', 'dock', 'reveal', 'next', 'recap']) show(id, false);
  app.dataset.screen = 'home';
  scene.idle();
  drawHome();
  frame();
  $('start').focus({ preventScroll: true });
}
function drawHome() {
  $('noclock').checked = untimed;
  shownDay = dayNumber(Date.now());
  const streak = streakOn(readStats(load('bos-stats')), shownDay);
  const done = waiting && waiting.results.length === waiting.game.length;
  $('lede').textContent = `${practice === null ? `Daily Slide ${shownDay}` : `Practice: Slide ${practice + 1}`}. Seven prompts, ${SECONDS} seconds each. Wrong guesses are free.`;
  show('clockchoice', !waiting);
  show('saved', Boolean(waiting) || (practice === null && streak > 0));
  $('start').textContent = done ? 'See your result' : waiting ? `Resume at prompt ${waiting.results.length + 1}` : 'Hit the slide';
  if (done) {
    $('saved').textContent = practice === null ? comingUp(streak) : 'You finished this one.';
  } else if (!waiting) {
    $('saved').textContent = `${streak}-day streak. Keep it going.`;
  } else {
    const sum = waiting.results.reduce((n, r) => n + r.points, 0);
    const away = waiting.left === null ? 'Pick up where you left off.'
      : waiting.left ? 'The clock is still running.' : 'Time ran out on this prompt.';
    $('saved').textContent = `${sum} smoots so far. ${away}`;
  }
}

// Called straight from a tap so phones will open the keyboard.
// left: milliseconds until time is up, reading time included.
let endsAt = null;
function ask(left = (READ_SECONDS + SECONDS) * 1000) {
  phase = 'read';
  show('reveal', false); show('next', false);
  $('count').textContent = `Prompt ${index + 1} of 7`;
  $('prompt').textContent = game[index].text;
  show('sign', true); show('dock', true);
  $('guess').value = '';
  offer();
  $('guess').focus({ preventScroll: true });
  hint(el('span', { textContent: 'Read it. The clock is about to start.' }));
  $('fuse').style.transform = 'scaleX(1)';
  $('signal').className = 'signal wait';
  $('signal').textContent = READ_SECONDS;
  deadline = performance.now() + left - SECONDS * 1000;   // when reading ends; already past on a late return
  lastSecond = READ_SECONDS;
  endsAt = untimed ? null : Date.now() + left;
  keep(endsAt);
  drawPips();
  scene.ready();
  frame();
}

function clock(now) {
  requestAnimationFrame(clock);
  if (phase !== 'read' && phase !== 'answer') return;
  const left = (deadline - now) / 1000;
  if (phase === 'read') {
    if (left > 0) { $('signal').textContent = Math.ceil(left); return; }
    phase = 'answer';
    deadline = deadline + SECONDS * 1000;
    lastSecond = SECONDS + 1;
    $('signal').className = 'signal';
    hint();
    sounds.go();
    if (untimed) { $('signal').textContent = '∞'; hint(skip()); }
    return;
  }
  if (untimed) return;
  if (left <= 0) { settle(atBuzzer($('guess').value, game[index], known), true); return; }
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

// Autofill: buttons above the box. Up and Down choose one and Tab fills it in, but nothing is sent.
let chosen = 0;
function choose(i) {
  const buttons = [...$('fills').children];
  chosen = buttons.length ? (i + buttons.length) % buttons.length : 0;
  buttons.forEach((b, n) => { b.classList.toggle('chosen', n === chosen); b.setAttribute('aria-selected', n === chosen); });
  $('guess').setAttribute('aria-expanded', buttons.length > 0);
  if (buttons.length) $('guess').setAttribute('aria-activedescendant', buttons[chosen].id);
  else $('guess').removeAttribute('aria-activedescendant');
}
function offer() {
  const names = phase === 'read' || phase === 'answer' ? complete($('guess').value, game[index], known) : [];
  if (names.length && !untimed) hint();   // the last message makes way
  $('fills').replaceChildren(...names.map((name, i) => {
    const button = el('button', { type: 'button', id: `fill-${i}`, tabIndex: -1, textContent: name, onclick: () => fillIn(name) });
    button.setAttribute('role', 'option');
    return button;
  }));
  choose(0);
}
function fillIn(name) {
  $('guess').value = name;
  $('guess').focus({ preventScroll: true });
  offer();
}
$('guess').addEventListener('input', offer);
$('guess').addEventListener('keydown', (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1, Tab: 0 }[e.key];
  const button = $('fills').children[chosen];
  if (step === undefined || e.shiftKey || !button || e.isComposing) return;
  e.preventDefault();
  if (step) choose(chosen + step); else button.click();
});
// Keep the phone keyboard open when a suggestion is tapped.
$('fills').addEventListener('pointerdown', (e) => e.preventDefault());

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
  if (!again) { rejects.push({ prompt: game[index].text, guess: text }); keep(endsAt); }
  hint(el('span', { textContent: `“${text}” isn't on the list. Try another.` }), ...(untimed ? [skip()] : []));
  $('guess').select();
  sounds.nope();
  $('dock').classList.remove('shake');
  void $('dock').offsetWidth;   // restarts the shake
  $('dock').classList.add('shake');
});

async function settle(answer, buzzer = false) {
  phase = 'moving';
  const mine = session;
  const points = answer ? answer.points : 0;
  const before = total();
  const tier = tierFor(points);
  results.push({ prompt: game[index], answer: answer?.answer ?? null, points });
  keep();
  $('guess').blur();
  show('sign', false); show('dock', false);
  // Lay the verdict out first, unseen, so the scene can leave room for it.
  $('reveal').style.setProperty('--tier', tier.color);
  $('tier').textContent = tier.name;
  $('said').textContent = answer ? `${buzzer ? 'At the buzzer! ' : ''}${answer.answer}: +${points}` : `${untimed ? 'Skipped' : 'Out of time'}: +0`;
  $('line').textContent = tier.line;
  $('where').textContent = standing(points, game[index].answers);
  drawSpread(points, game[index].answers);
  $('reveal').classList.add('unseen');
  show('reveal', true);
  frame();
  if (points) {
    await scene.launch(points, {
      onSlide: sounds.slide,
      onBounce: (i) => {
        if (mine !== session) return;
        sounds.bounce(i);
        $('distance').textContent = before + TIERS[i + 1].points;
      },
      onLand: () => mine === session && (points === 100 ? sounds.legend() : sounds.land()),
    });
  } else {
    await scene.storrow(() => mine === session && sounds.crash());
  }
  if (mine !== session) return;
  $('distance').textContent = total();
  phase = 'reveal';
  $('reveal').classList.remove('unseen');
  drawPips();
  $('next').textContent = index === 6 ? 'See how far you got' : 'Keep going';
  await pause(150);
  if (mine !== session) return;
  revealedAt = performance.now();
  show('next', true);
  if (!$('leave').open) $('next').focus({ preventScroll: true });
}
// One block per tier, as wide as its share of the answers, common on the left.
function drawSpread(points, answers) {
  $('spread').replaceChildren(...TIERS.slice(1).map((t) => {
    const n = answers.filter((a) => a.points === t.points).length;
    const block = el('i', { className: t.points === points ? 'mine' : '', hidden: !n });
    block.style.cssText = `flex-grow: ${n}; background: ${t.color}`;
    return block;
  }));
}

$('next').addEventListener('click', () => {
  // A second tap meant for the answer shouldn't skip the result.
  if (phase !== 'reveal' || performance.now() - revealedAt < 350) return;
  index += 1;
  if (index < 7) ask(); else recap();
});

const comingUp = (streak) => `${streak ? `${streak}-day streak. ` : ''}Next slide in ${countdown(untilNext(Date.now()))}.`;
// What comes after this result: a countdown, or a way to today's game once there is a new one.
function drawNext() {
  shownDay = dayNumber(Date.now());
  const waitForIt = day === shownDay;
  show('again', !waitForIt);
  $('again').textContent = "Today's slide";
  $('nextday').textContent = waitForIt ? comingUp(streakOn(readStats(load('bos-stats')), shownDay)) : '';
}
// Someone may leave the page open past midnight.
let shownDay = 0;
setInterval(() => {
  if (!games || (phase !== 'home' && phase !== 'recap')) return;
  const newDay = dayNumber(Date.now()) !== shownDay;
  if (phase === 'recap') { drawNext(); return; }
  if (newDay && practice === null) { waiting = findSaved(); untimed = false; drawHome(); return; }
  if (waiting && practice === null && waiting.results.length === waiting.game.length) drawHome();
}, 15_000);

function recap() {
  phase = 'recap';
  if (day !== null) save('bos-stats', JSON.stringify(tally(readStats(load('bos-stats')), day, total())));
  drawNext();
  app.dataset.screen = 'recap';
  show('sign', false); show('dock', false); show('reveal', false); show('next', false);
  const sum = total();
  const rank = rankIndex(sum);
  $('hero').dataset.rank = rank;
  $('gameno').textContent = `${gameName()}${untimed ? ', no clock' : ''}`;
  $('rank').textContent = RANKS[rank].name;
  $('rankline').textContent = RANKS[rank].line;
  drawConfetti(rank === RANKS.length - 1);
  $('copied').textContent = '';
  $('listcopied').textContent = '';
  $('log').replaceChildren(...results.map(logRow));
  $('rejected').replaceChildren(...rejects.map((r) =>
    el('li', {}, el('label', {}, el('input', { type: 'checkbox' }), el('span', { textContent: `${r.guess} (${r.prompt})` })))));
  show('appeals', rejects.length > 0);
  show('recap', true);
  $('recap').scrollTop = 0;
  drawTrip($('map'), results.map((r) => r.points), STOPS, true);
  $('recap').focus({ preventScroll: true });
  sounds.finish();
  countUp(sum);
}

new ResizeObserver(() => { if (phase === 'recap') drawTrip($('map'), results.map((r) => r.points), STOPS, false); }).observe($('map'));

// Paper that has already landed; the animation only drops it into place.
function drawConfetti(on) {
  const colors = TIERS.slice(1).map((t) => t.color);
  $('confetti').replaceChildren(...Array.from({ length: on ? 44 : 0 }, (_, i) => {
    const bit = el('i');
    bit.style.cssText = `left: ${(i * 75.49) % 100}%; top: ${(i * 56.98) % 96}%; background: ${colors[i % 5]}; rotate: ${(i * 47) % 180}deg; animation-delay: ${(i * 61) % 700}ms`;
    return bit;
  }));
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

const badge = (points) => {
  const node = el('span', { className: 'badge', textContent: points });
  node.style.setProperty('--tier', tierFor(points).color);
  return node;
};
function logRow(r) {
  const groups = el('div', { className: 'groups' });
  for (const t of [...TIERS].reverse()) {
    const names = r.prompt.answers.filter((a) => a.points === t.points).map((a) => a.answer)
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    if (!names.length) continue;
    groups.append(
      el('h4', {}, badge(t.points), el('span', { textContent: t.name }), el('small', { textContent: `${names.length} answer${names.length === 1 ? '' : 's'}` })),
      el('ul', {}, ...names.map((name) => (name === r.answer
        ? el('li', { className: 'mine' }, el('b', { textContent: name }), el('em', { textContent: 'You' }))
        : el('li', { textContent: name })))));
  }
  return el('li', {}, el('details', {}, el('summary', {}, badge(r.points),
    el('span', { className: 'what' },
      el('span', { textContent: r.prompt.text }),
      el('b', { textContent: r.answer ?? 'No answer' }),
      el('small', { textContent: tierFor(r.points).name })),
    el('span', { className: 'more', textContent: `See all ${r.prompt.answers.length} answers` })), groups));
}

async function copy(text, done, status) {
  try {
    await navigator.clipboard.writeText(text);
    $(status).textContent = done;
  } catch {
    $(status).textContent = `Copying is blocked here. Copy this instead: ${text}`;
  }
}
$('share').addEventListener('click', () => copy(
  shareText(day === null ? `practice #${gameNo + 1}` : `#${day}`, results, { untimed, link: location.origin + location.pathname }), 'Result copied.', 'copied'));
$('copyrejects').addEventListener('click', () => {
  const ticked = [...$('rejected').querySelectorAll('input')].map((box, i) => box.checked && rejects[i]).filter(Boolean);
  if (!ticked.length) { $('listcopied').textContent = 'Tick at least one guess first.'; return; }
  copy(ticked.map((r) => `${r.guess} | ${r.prompt}`).join('\n'), 'List copied.', 'listcopied');
});
$('again').addEventListener('click', () => location.assign(location.pathname));
$('mute').addEventListener('click', () => { toggleMute(); wake(); drawMute(); });
$('start').addEventListener('click', () => { if (!games) { fetchGames(); return; } wake(); if (waiting) resume(waiting); else begin(); });
$('gohome').addEventListener('click', goHome);

// Leaving a game. The clock keeps running while the question is up, or it would be a free pause.
function askToQuit() {
  if (app.dataset.screen !== 'play' || $('leave').open) return;
  const sum = total();
  const timed = !untimed && (phase === 'read' || phase === 'answer');
  const daily = day !== null;
  $('leavetitle').textContent = daily ? 'Take a break?' : 'Quit this game?';
  $('quityes').textContent = daily ? 'Leave for now' : 'Quit game';
  $('leavetext').textContent = (daily ? 'You can pick this game back up until midnight in Boston.'
    : `${sum ? `You'll lose your ${sum} smoots` : "You'll lose this game"} and go back to the start.`)
    + (timed ? ' The clock is still running.' : '');
  $('leave').showModal();
}
$('quit').addEventListener('click', askToQuit);
$('stay').addEventListener('click', () => $('leave').close());
$('quityes').addEventListener('click', () => { $('leave').close(); goHome(); });
$('leave').addEventListener('close', () => {
  const back = { home: 'start', read: 'guess', answer: 'guess', reveal: 'next' }[phase];
  if (back) $(back).focus({ preventScroll: true });
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.defaultPrevented && !$('leave').open) { e.preventDefault(); askToQuit(); }
});

// ?game=3 opens a past game as practice, which doesn't touch the daily game or the streak.
// Games that haven't come up yet only open on a local copy.
let practice = null;
function askedFor() {
  const asked = Number(new URLSearchParams(location.search).get('game'));
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const upTo = local ? games.length : Math.min(games.length, dayNumber(Date.now()));
  return Number.isInteger(asked) && asked >= 1 && asked <= upTo ? asked - 1 : null;
}
const gameName = () => (day === null ? `Practice: Slide ${gameNo + 1}` : `Daily Slide ${day}`);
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
    practice = askedFor();
    const saved = findSaved();
    // Back from a refresh: a finished game shows its result again, an unfinished one offers to resume.
    if (saved && saved.results.length === saved.game.length) resume(saved);
    else { waiting = saved; if (saved) untimed = saved.untimed; drawHome(); }
  } catch {
    $('start').textContent = 'Try again';
    $('loadfail').textContent = "The questions didn't load. Check your connection.";
  }
  $('start').disabled = false;
}
// The saved game, if it is today's or the practice game that was asked for.
function findSaved() {
  const now = Date.now();
  const saved = unpack(load(slot()) ?? latest, games, now);
  if (!saved) return null;
  if (practice === null ? saved.day !== dayNumber(now) : saved.gameNo !== practice) return null;
  return saved.results.length || saved.left !== null || saved.untimed ? { ...saved, at: now } : null;
}
$('example').append(...EXAMPLE.answers.map(([name, points]) => {
  const tier = tierFor(points);
  const sign = el('span', { className: 'post' }, el('b', { textContent: points }), el('span', { textContent: tier.name }));
  sign.style.setProperty('--tier', tier.color);
  return el('li', {}, el('span', { className: 'eg', textContent: name }), sign);
}));
fetchGames();
fit();
