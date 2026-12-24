// Saving a game in progress. Pure: the caller does the reading and writing.
import { READ_SECONDS, SECONDS } from './rules.js';

const LONGEST = (READ_SECONDS + SECONDS) * 1000;

// endsAt is the wall-clock time the prompt on screen runs out, or null when none is.
// day is the daily game's number, or null for practice.
export const pack = ({ day = null, gameNo, game, results, rejects, untimed, endsAt }) => JSON.stringify({
  v: 2, day, gameNo, ids: game.map((p) => p.id), results: results.map((r) => ({ answer: r.answer, points: r.points })), rejects, untimed, endsAt,
});

// -> the saved game, or null if there is none or its prompts have changed since.
// left: milliseconds still on the prompt that was showing. The clock runs while the page
// is gone, so 0 means it ran out. null means that no prompt was showing, or no clock.
export function unpack(text, games, now) {
  try {
    const s = JSON.parse(text);
    const game = games[s.gameNo];
    if (s.v !== 2 || !game || s.results.length > game.length || game.some((p, i) => p.id !== s.ids[i])) return null;
    const results = s.results.map(({ answer, points }, i) => {
      if (answer !== null && !game[i].answers.some((a) => a.answer === answer && a.points === points)) throw new Error('answers changed');
      return { prompt: game[i], answer, points: answer === null ? 0 : points };
    });
    const rejects = s.rejects.filter((r) => typeof r.guess === 'string' && typeof r.prompt === 'string');
    const waiting = !s.untimed && Number.isFinite(s.endsAt) && results.length < game.length;
    return {
      day: s.day, gameNo: s.gameNo, game, results, rejects, untimed: Boolean(s.untimed),
      left: waiting ? Math.max(0, Math.min(LONGEST, s.endsAt - now)) : null,
    };
  } catch { return null; }
}
