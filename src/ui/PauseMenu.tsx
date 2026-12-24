import type { SaveData } from '../contracts';
import { type QuestSummary, TOTALS } from '../state';
import { CaneIcon, GiftIcon, Star } from './art/Ornaments';
import { Card } from './Card';
import { counters } from './counters';
import { MenuItem } from './MenuItem';

interface PauseMenuProps {
  save: SaveData;
  summary: QuestSummary;
  saveOk: boolean;
  movedOn: boolean;
  onResume(): void;
  onJournal(): void;
  onSettings(): void;
  onControls(): void;
  onQuit(): void;
}

function saveNote(saveOk: boolean, movedOn: boolean): string {
  if (movedOn) return 'Your journey moved on in another window.';
  return saveOk ? 'Your journey is saved.' : 'This browser will not keep your progress after you leave.';
}

export function PauseMenu({ save, summary, saveOk, movedOn, onResume, onJournal, onSettings, onControls, onQuit }: PauseMenuProps) {
  const counts = counters(save);
  return (
    <Card title="Paused" place="centre" ribbon size="small">
      <p className="fl-errand">
        <strong>{summary.title}</strong>
        {summary.line}
      </p>
      <ul className="fl-tally">
        <li><Star /> <span className="fl-sr">Star fragments</span>{counts.fragments} of {TOTALS.fragments}</li>
        <li><GiftIcon /> <span className="fl-sr">Presents</span>{counts.presents} of {TOTALS.presents}</li>
        <li><CaneIcon /> <span className="fl-sr">Candy canes</span>{counts.candy} of {TOTALS.candy}</li>
      </ul>
      <nav aria-label="Pause menu">
        <MenuItem id="resume" label="Resume" onSelect={onResume} />
        <MenuItem id="journal" label="Journal" onSelect={onJournal} />
        <MenuItem id="settings" label="Settings" onSelect={onSettings} />
        <MenuItem id="controls" label="Controls" onSelect={onControls} />
        <MenuItem id="quit" label="Return to main menu" onSelect={onQuit} />
      </nav>
      <p className="fl-note">{saveNote(saveOk, movedOn)}</p>
    </Card>
  );
}
