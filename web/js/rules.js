export const SECONDS = 30;
export const READ_SECONDS = 3;

export const TIERS = [
  { points: 0, name: 'Storrowed', emoji: '🚚', color: '#8d99a6', line: 'Low clearance. That one lost its roof.' },
  { points: 10, name: 'Duck Boat', emoji: '🦆', color: '#f2b134', line: 'The whole tour bus said that.' },
  { points: 25, name: 'Dunks Regular', emoji: '🍩', color: '#ef7d4f', line: 'Dependable. Everybody orders it.' },
  { points: 45, name: 'Sixth Man', emoji: '🏀', color: '#3fae6b', line: 'Real minutes off the bench.' },
  { points: 70, name: 'Off the Monster', emoji: '⚾', color: '#4d9de0', line: 'Loud. Almost out of the park.' },
  { points: 100, name: 'Cop Slide', emoji: '🚨', color: '#ff5d78', line: 'Top speed. No brakes. Legend.' },
];
export const tierFor = (points) => TIERS.find((t) => t.points === points);

export const RANKS = [
  { upTo: 150, name: 'Stuck at Park Street', line: 'The doors are closing. Any minute now.' },
  { upTo: 300, name: 'Green Line Speed', line: "You'll get there. Eventually." },
  { upTo: 450, name: 'Wicked Smaht', line: 'You know things the tour guides skip.' },
  { upTo: Infinity, name: 'Raise the Banner', line: 'Clear some space in the rafters.' },
];
export const rankIndex = (total) => RANKS.findIndex((r) => total <= r.upTo);
export const rankFor = (total) => RANKS[rankIndex(total)].name;

// The worked example on the home screen. A test checks it against the question bank.
export const EXAMPLE = {
  id: 'bos-orange-line',
  answers: [['Ruggles', 10], ['Haymarket', 25], ['Assembly', 45], ['Wellington', 70], ['Green Street', 100]],
};

// Where an answer sat among everything that counted, without naming any of it.
export function standing(points, answers) {
  const all = answers.length;
  const rarer = answers.filter((a) => a.points > points).length;
  const level = answers.filter((a) => a.points === points).length;
  if (!points) return `${all} answer${all === 1 ? '' : 's'} would have counted.`;
  if (rarer) return `${rarer} of the ${all} possible answers ${rarer === 1 ? 'was' : 'were'} rarer.`;
  return level === 1 ? `The rarest of all ${all} possible answers.` : `One of the ${level} rarest, out of ${all} possible answers.`;
}

export const shareText = (name, results, { untimed = false, link = '' } = {}) => {
  const total = results.reduce((n, r) => n + r.points, 0);
  return `Bostillion ${name}: ${total} smoots\n${results.map((r) => tierFor(r.points).emoji).join('')}\n${rankFor(total)}${untimed ? ' (no clock)' : ''}${link ? `\n${link}` : ''}`;
};
