import { letterTitle } from './lettering';
import { Rule } from './Ornaments';

const LETTERS = letterTitle();
const DOT = 'M0 -13 L3 -4 L11 -7 L5 0 L13 3 L3.5 4 L4 12 L0 5 L-5 11 L-3.5 3.5 L-12 2 L-4 -1 L-9 -8 L-2.5 -4.5 Z';

/** The game's name in gold foil over a pressed shadow, with the subtitle between two rules. */
export function Title() {
  const marks = (
    <>
      <path d={LETTERS.path} strokeWidth="1.8" strokeLinejoin="round" />
      <path d={DOT} transform={`translate(${LETTERS.dot[0]} ${LETTERS.dot[1]})`} strokeWidth="0.8" />
    </>
  );
  return (
    <header className="fl-title">
      <h1>
        <span className="fl-sr">Frostlight</span>
        <svg viewBox={`-6 -4 ${LETTERS.width + 16} 144`} aria-hidden="true">
          <g transform="translate(2 4)" fill="#050819" stroke="#050819" opacity="0.75">{marks}</g>
          <g fill="url(#fl-title-foil)" stroke="url(#fl-title-foil)">{marks}</g>
        </svg>
      </h1>
      <p className="fl-subtitle">The Lost Christmas Star</p>
      <Rule />
    </header>
  );
}
