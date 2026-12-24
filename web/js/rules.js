export const SECONDS = 25;
export const READ_SECONDS = 3;

export const TIERS = [
  { points: 0, name: 'Storrowed', emoji: '🚚', color: '#8d99a6', line: 'Low clearance. That one lost its roof.' },
  { points: 10, name: 'Duck Boat', emoji: '🦆', color: '#f2b134', line: 'The whole tour bus said that.' },
  { points: 25, name: 'Dunks Regular', emoji: '🍩', color: '#ef7d4f', line: 'Dependable. Everybody orders it.' },
  { points: 45, name: 'Sixth Man', emoji: '🏀', color: '#3fae6b', line: 'Real minutes off the bench.' },
  { points: 70, name: 'Off the Monster', emoji: '⚾', color: '#4d9de0', line: 'Loud. Almost out of the park.' },
  { points: 100, name: 'Cop Slide', emoji: '🚨', color: '#e4405f', line: 'Top speed. No brakes. Legend.' },
];
export const tierFor = (points) => TIERS.find((t) => t.points === points);

export const rankFor = (total) =>
  total <= 150 ? 'Stuck at Park Street'
    : total <= 300 ? 'Green Line Speed'
      : total <= 450 ? 'Wicked Smaht'
        : 'Raise the Banner';

export const shareText = (day, results) => {
  const total = results.reduce((n, r) => n + r.points, 0);
  return `Bostillion test ${day}: ${total} smoots\n${results.map((r) => tierFor(r.points).emoji).join('')}\n${rankFor(total)}`;
};
