import { useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { placeView } from '../interiors/view';
import { type Counters, defaultSummary, gameStore, TOTALS } from '../state';
import { CaneIcon, GiftIcon, Star } from './art/Ornaments';
import { counters } from './counters';

const OBJECTIVE_MS = 8000;
const COUNTER_MS = 4500;

const COUNTERS: ReadonlyArray<{ key: keyof Counters; name: string; icon: () => React.JSX.Element }> = [
  { key: 'fragments', name: 'Star fragments', icon: () => <Star /> },
  { key: 'presents', name: 'Presents', icon: GiftIcon },
  { key: 'candy', name: 'Candy canes', icon: CaneIcon },
];

/** The counters that changed recently. Nothing shows when the game is first drawn. */
function useChanged(counts: Counters): ReadonlyArray<keyof Counters> {
  const [changed, setChanged] = useState<ReadonlyArray<keyof Counters>>([]);
  const before = useRef(counts);

  useEffect(() => {
    const moved = COUNTERS.map((c) => c.key).filter((key) => counts[key] !== before.current[key]);
    before.current = counts;
    if (moved.length) setChanged((shown) => [...new Set([...shown, ...moved])]);
  }, [counts.fragments, counts.presents, counts.candy]);

  useEffect(() => {
    if (!changed.length) return;
    const timer = setTimeout(() => setChanged([]), COUNTER_MS);
    return () => clearTimeout(timer);
  }, [changed, counts.fragments, counts.presents, counts.candy]);

  return changed;
}

/** `visible` is false during pause and cinematics. The HUD stays mounted so it remembers what it has shown. */
export function Hud({ visible }: { visible: boolean }) {
  const save = useStore(gameStore, (state) => state.save);
  const prompt = useStore(gameStore, (state) => state.prompt);
  const hint = useStore(placeView, (state) => state.hint);
  const summary = useStore(gameStore, (state) => state.questSummary) ?? defaultSummary(save);
  const counts = counters(save);
  const changed = useChanged(counts);
  const [fresh, setFresh] = useState(true);

  useEffect(() => {
    if (!visible) return;
    setFresh(true);
    const timer = setTimeout(() => setFresh(false), OBJECTIVE_MS);
    return () => clearTimeout(timer);
  }, [visible, summary.title, summary.line]);

  return (
    <div className={`fl-hud ${visible ? '' : 'is-hidden'}`}>
      <div className={`fl-objective ${fresh ? '' : 'is-faded'}`} role="status">
        <Star />
        <p>
          <strong>{summary.title}</strong>
          {summary.line}
        </p>
      </div>
      <ul className="fl-counters" aria-live="polite">
        {COUNTERS.filter((c) => changed.includes(c.key)).map(({ key, name, icon: Icon }) => (
          <li key={key} data-counter={key}>
            <Icon />
            <span className="fl-sr">{name}</span>
            <b key={counts[key]}>{counts[key]}</b>
            <small>of {TOTALS[key]}</small>
          </li>
        ))}
      </ul>
      <div className="fl-whisper-place" aria-live="polite">
        {hint && <p className="fl-whisper">{hint}</p>}
      </div>
      <div className="fl-prompt-place" aria-live="polite">
        {prompt && (
          <div className="fl-prompt" key={prompt.id}>
            <kbd>E</kbd>
            <span>{prompt.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
