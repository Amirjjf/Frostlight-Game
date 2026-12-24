/** The great star in five pieces, one for each chapter, drawn clockwise from the top. */

const OUTER = 100;
const INNER = 44;

function at(radius: number, degrees: number): string {
  const angle = (degrees * Math.PI) / 180;
  return `${(Math.sin(angle) * radius).toFixed(1)} ${(-Math.cos(angle) * radius).toFixed(1)}`;
}

/** Each piece reaches from the middle to one point. Its edges wander a little, as a break would. */
const PIECES = [0, 1, 2, 3, 4].map((k) => {
  const tip = k * 72;
  return `M0 0 L${at(INNER * 0.52, tip - 41)} L${at(INNER, tip - 36)} L${at(OUTER, tip)} L${at(INNER, tip + 36)} L${at(INNER * 0.52, tip + 31)} Z`;
});

export function FragmentStar({ held }: { held: readonly boolean[] }) {
  const count = held.filter(Boolean).length;
  return (
    <svg
      className={`fl-great-star ${count === PIECES.length ? 'is-whole' : ''}`}
      viewBox="-108 -106 216 198"
      role="img"
      aria-label={`The star: ${count} of ${PIECES.length} fragments`}
    >
      {PIECES.map((d, k) => (
        <path key={d} d={d} className={held[k] ? 'is-held' : 'is-missing'} />
      ))}
    </svg>
  );
}
