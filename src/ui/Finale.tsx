import { useEffect, useId, useRef } from 'react';
import { useStore } from 'zustand';
import type { SaveData } from '../contracts';
import { finaleView } from '../finale/view';
import { TOTALS } from '../state';
import { CaneIcon, FirSprig, GiftIcon, Star } from './art/Ornaments';
import { EndTitle } from './art/Title';
import { counters } from './counters';
import { MenuItem } from './MenuItem';
import { playedFor } from './playedFor';

/** Over the ending: the dip to dark and how to skip, and then the closing screen in the style of the title card. */
export function Finale({ save, onTitle }: { save: SaveData; onTitle(): void }) {
  const screen = useStore(finaleView, (state) => state.screen);
  if (screen === 'none') return null;
  return screen === 'scene' ? <Scene /> : <Closing save={save} onTitle={onTitle} />;
}

function Scene() {
  const dip = useStore(finaleView, (state) => state.dip);
  const hold = useStore(finaleView, (state) => state.hold);
  return (
    <>
      <div className="fl-dip" style={{ opacity: dip }} aria-hidden="true" />
      <div className={`fl-skip ${hold > 0 ? 'is-held' : ''}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="12" r="10" pathLength="1" style={{ strokeDasharray: `${hold} 1` }} />
        </svg>
        <p>
          Hold <kbd>E</kbd> or <kbd>Esc</kbd> to skip
        </p>
      </div>
    </>
  );
}

function Closing({ save, onTitle }: { save: SaveData; onTitle(): void }) {
  const id = useId();
  const played = useStore(finaleView, (state) => state.played);
  const keep = useStore(finaleView, (state) => state.keep);
  const counts = counters(save);
  const column = useRef<HTMLDivElement>(null);

  useEffect(() => column.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(), []);

  return (
    <div className="fl-menu fl-closing" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="fl-vignette" />
      <div className="fl-border" aria-hidden="true" />
      <FirSprig className="fl-menu-sprig" />
      <div className="fl-column" ref={column} data-layer="">
        <EndTitle id={id} />
        <p className="fl-ending">The star is home, and every window in the city remembers how to shine.</p>
        <figure className="fl-thanks">
          <blockquote>“You helped a very small snowman carry a very big light. Thank you.”</blockquote>
          <figcaption>Pip</figcaption>
        </figure>
        <dl className="fl-record">
          <div>
            <dt>Time played</dt>
            <dd><Star /> {playedFor(played)}</dd>
          </div>
          <div>
            <dt>Presents found</dt>
            <dd><GiftIcon /> {counts.presents} of {TOTALS.presents}</dd>
          </div>
          <div>
            <dt>Candy canes</dt>
            <dd><CaneIcon /> {counts.candy} of {TOTALS.candy}</dd>
          </div>
        </dl>
        <nav aria-label="The End">
          <MenuItem id="keep" label="Keep playing" onSelect={keep} autoFocus />
          <MenuItem id="title" label="Title screen" onSelect={onTitle} />
        </nav>
      </div>
      <p className="fl-hint">
        <kbd>↑</kbd><kbd>↓</kbd> choose <kbd>Enter</kbd> select
      </p>
    </div>
  );
}
