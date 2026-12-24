import { FirSprig } from './art/Ornaments';
import { Title } from './art/Title';
import { MenuItem } from './MenuItem';

interface MainMenuProps {
  hasSave: boolean;
  saveOk: boolean;
  movedOn: boolean;
  /** A card is open over the menu. */
  covered: boolean;
  onContinue(): void;
  onNewGame(): void;
  onSettings(): void;
  onControls(): void;
}

export function MainMenu({ hasSave, saveOk, movedOn, covered, onContinue, onNewGame, onSettings, onControls }: MainMenuProps) {
  return (
    <div className="fl-menu">
      <div className="fl-vignette" />
      <div className="fl-border" aria-hidden="true" />
      <FirSprig className="fl-menu-sprig" />
      <div className={`fl-column ${covered ? 'is-covered' : ''}`} data-layer={covered ? undefined : ''}>
        <Title />
        <nav aria-label="Main menu">
          {hasSave && <MenuItem id="continue" label="Continue" onSelect={onContinue} />}
          <MenuItem id="new" label="New game" onSelect={onNewGame} />
          <MenuItem id="settings" label="Settings" onSelect={onSettings} />
          <MenuItem id="controls" label="Controls" onSelect={onControls} />
        </nav>
        {movedOn ? (
          <p className="fl-note" role="status">Your journey moved on in another window.</p>
        ) : (
          !saveOk && <p className="fl-note">This browser will not keep your progress after you leave.</p>
        )}
      </div>
      <p className={`fl-hint ${covered ? 'is-covered' : ''}`}>
        <kbd>↑</kbd><kbd>↓</kbd> choose <kbd>Enter</kbd> select
      </p>
    </div>
  );
}
