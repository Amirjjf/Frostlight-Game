import { useId, useState } from 'react';
import type { QuestId, SaveData } from '../contracts';
import { type Chapter, journalChapters } from '../quests';
import { countProgress, TOTALS } from '../state';
import { FragmentStar } from './art/FragmentStar';
import { CaneIcon, FirSprig, GiftIcon, Rule, Star } from './art/Ornaments';
import { MenuItem } from './MenuItem';

const NUMERALS = ['I', 'II', 'III', 'IV', 'V'];
const STATUS_WORDS: Readonly<Record<Chapter['status'], string>> = {
  locked: 'not yet begun',
  available: 'waiting for you',
  active: 'under way',
  done: 'fragment found',
};

function ChapterPage({ chapter, numeral }: { chapter: Chapter; numeral: string }) {
  return (
    <article aria-live="polite">
      <header>
        <small>Chapter {numeral} · {chapter.place}</small>
        <h3>{chapter.title}</h3>
      </header>
      {(chapter.status === 'available' || chapter.status === 'active') && <p className="fl-blurb">{chapter.blurb}</p>}
      {chapter.notes.length > 0 && (
        <ul className="fl-notes">
          {chapter.notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      )}
      {chapter.next && (
        <p className={`fl-next ${chapter.status === 'locked' ? 'is-locked' : ''}`}>
          <Star />
          <span>{chapter.next}</span>
        </p>
      )}
      {chapter.checklist.length > 0 && (
        <ul className="fl-checklist">
          {chapter.checklist.map((item) => (
            <li key={item.label} className={item.done ? 'is-done' : ''}>
              <i aria-hidden="true" />
              {item.label}
              <span className="fl-sr">{item.done ? ', done' : ', not yet'}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** Pip's book: the chapters on the left, the chosen one and the star on the right. */
export function Journal({ save, onClose }: { save: SaveData; onClose(): void }) {
  const id = useId();
  const { chapters, current } = journalChapters(save);
  const [chosen, setChosen] = useState<QuestId>(current);
  const counts = countProgress(save);
  const index = Math.max(0, chapters.findIndex((chapter) => chapter.quest === chosen));

  return (
    <div className="fl-stage fl-stage-centre">
      <section className="fl-book" role="dialog" aria-modal="true" aria-labelledby={id} data-layer="">
        <div className="fl-pages">
          <div className="fl-page">
            <h2 id={id}>Pip’s journal</h2>
            <Rule />
            <ol className="fl-chapters">
              {chapters.map((chapter, k) => (
                <li key={chapter.quest}>
                  <button
                    type="button"
                    className={`fl-chapter is-${chapter.status}`}
                    data-autofocus={chapter.quest === chosen ? '' : undefined}
                    aria-current={chapter.quest === chosen ? 'true' : undefined}
                    onFocus={() => setChosen(chapter.quest)}
                    onClick={() => setChosen(chapter.quest)}
                  >
                    <b>{NUMERALS[k]}</b>
                    <span>
                      {chapter.title}
                      <small>{STATUS_WORDS[chapter.status]}</small>
                    </span>
                    {chapter.status === 'done' && <Star />}
                  </button>
                </li>
              ))}
            </ol>
            <ul className="fl-finds">
              <li><GiftIcon /> Presents found <b>{counts.presents} of {TOTALS.presents}</b></li>
              <li><CaneIcon /> Candy canes <b>{counts.candy} of {TOTALS.candy}</b></li>
            </ul>
          </div>
          <div className="fl-page">
            <figure className="fl-fragments">
              <FragmentStar held={chapters.map((chapter) => chapter.status === 'done')} />
              <figcaption>{counts.fragments} of {TOTALS.fragments} fragments</figcaption>
            </figure>
            <ChapterPage chapter={chapters[index]!} numeral={NUMERALS[index]!} />
            <nav>
              <MenuItem id="close" label="Close the book" onSelect={onClose} />
            </nav>
          </div>
        </div>
        <FirSprig className="fl-card-sprig fl-card-sprig-low" />
        <FirSprig className="fl-card-sprig fl-card-sprig-high" />
      </section>
    </div>
  );
}
