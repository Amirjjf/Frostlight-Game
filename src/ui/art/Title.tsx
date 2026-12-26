import { type Lettering, letterEnd, letterTitle } from './lettering';
import { Rule } from './Ornaments';

const LETTERS = letterTitle();
const END = letterEnd();
const DOT = 'M0 -13 L3 -4 L11 -7 L5 0 L13 3 L3.5 4 L4 12 L0 5 L-5 11 L-3.5 3.5 L-12 2 L-4 -1 L-9 -8 L-2.5 -4.5 Z';

/** Hand lettering in gold foil over a pressed shadow. */
function Foil({ letters, dot }: { letters: Lettering; dot?: boolean }) {
  const marks = (
    <>
      <path d={letters.path} strokeWidth="1.8" strokeLinejoin="round" />
      {dot && <path d={DOT} transform={`translate(${letters.dot[0]} ${letters.dot[1]})`} strokeWidth="0.8" />}
    </>
  );
  return (
    <svg viewBox={`-6 -4 ${letters.width + 16} 144`} aria-hidden="true">
      <g transform="translate(2 4)" fill="#050819" stroke="#050819" opacity="0.75">{marks}</g>
      <g fill="url(#fl-title-foil)" stroke="url(#fl-title-foil)">{marks}</g>
    </svg>
  );
}

/** The game's name, with the subtitle between two rules. */
export function Title() {
  return (
    <header className="fl-title">
      <h1>
        <span className="fl-sr">Frostlight</span>
        <Foil letters={LETTERS} dot />
      </h1>
      <p className="fl-subtitle">The Lost Christmas Star</p>
      <Rule />
    </header>
  );
}

/** The closing screen's heading, lettered by the same hand. */
export function EndTitle({ id }: { id: string }) {
  return (
    <header className="fl-title fl-title-end">
      <h1 id={id}>
        <span className="fl-sr">The End</span>
        <Foil letters={END} />
      </h1>
      <Rule />
    </header>
  );
}
