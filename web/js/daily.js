// Which game today is, and streaks. Pure: the caller passes the time in and does the saving.
// Everyone gets the same game, and it changes at midnight in Boston wherever they are.
export const FIRST_DAY = '2026-12-24';

const DAY = 86_400_000;
const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});
const boston = (now) => Object.fromEntries(clock.formatToParts(now).map((p) => [p.type, Number(p.value)]));

// 1 on the first day, 2 on the next.
export function dayNumber(now) {
  const t = boston(now);
  return Math.max(1, Math.round((Date.UTC(t.year, t.month - 1, t.day) - Date.parse(FIRST_DAY)) / DAY) + 1);
}
// After the last game the bank starts again from the first.
export const gameFor = (day, games) => (day - 1) % games;

// Milliseconds until the next game.
export function untilNext(now) {
  const t = boston(now);
  const end = now + DAY - ((t.hour * 60 + t.minute) * 60 + t.second) * 1000 - (now % 1000);
  // The clocks change on two nights a year, which leaves this an hour out.
  const { hour } = boston(end);
  return end - now + (hour === 23 ? 3_600_000 : hour === 1 ? -3_600_000 : 0);
}
export function countdown(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(minutes / 60);
  return h ? `${h}h ${minutes % 60}m` : `${minutes}m`;
}

const count = (n) => (Number.isInteger(n) && n > 0 ? n : 0);
export function readStats(text) {
  let s = null;
  try { s = JSON.parse(text); } catch { /* start fresh */ }
  return { last: count(s?.last), streak: count(s?.streak), longest: count(s?.longest), played: count(s?.played), best: count(s?.best) };
}
// Adds a finished daily game. Looking at the same result again changes nothing.
export function tally(stats, day, total) {
  if (day <= stats.last) return stats;
  const streak = stats.last === day - 1 ? stats.streak + 1 : 1;
  return { last: day, streak, longest: Math.max(stats.longest, streak), played: stats.played + 1, best: Math.max(stats.best, total) };
}
// A streak is still alive the day after, until that day is missed too.
export const streakOn = (stats, day) => (stats.last >= day - 1 ? stats.streak : 0);
