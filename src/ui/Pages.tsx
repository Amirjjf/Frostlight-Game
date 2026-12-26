import { useId } from 'react';
import type { Settings } from '../contracts';
import { QUALITY_LEVELS, SENSITIVITY } from '../state';
import { AUDIO_VOLUME, DEFAULT_MUSIC, DEFAULT_VOLUME } from '../state/settings';
import { Card } from './Card';
import { MenuItem } from './MenuItem';

interface PageProps {
  place: 'side' | 'centre';
  onBack(): void;
}

interface SettingsPageProps extends PageProps {
  settings: Settings;
  onChange(patch: Partial<Settings>): void;
}

const QUALITY_NAMES = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' } as const;

export function SettingsPage({ settings, onChange, place, onBack }: SettingsPageProps) {
  const volumeId = useId();
  const volume = settings.volume ?? DEFAULT_VOLUME;
  const musicId = useId();
  const music = settings.music ?? DEFAULT_MUSIC;
  return (
    <Card title="Settings" place={place}>
      <fieldset className="fl-choice">
        <legend>Picture quality</legend>
        <div>
          {QUALITY_LEVELS.map((level) => (
            <label key={level}>
              <input type="radio" name="quality" value={level} checked={settings.quality === level} onChange={() => onChange({ quality: level })} />
              <span>{QUALITY_NAMES[level]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="fl-slider">
        <span>Mouse sensitivity</span>
        <output>{settings.mouseSensitivity.toFixed(1)}×</output>
        <input
          type="range"
          {...SENSITIVITY}
          value={settings.mouseSensitivity}
          onChange={(event) => onChange({ mouseSensitivity: event.target.valueAsNumber })}
        />
      </label>
      <label className="fl-check">
        <span>Invert vertical look</span>
        <input type="checkbox" checked={settings.invertY} onChange={(event) => onChange({ invertY: event.target.checked })} />
      </label>
      <label className="fl-check">
        <span>Reduced motion</span>
        <input type="checkbox" checked={settings.reducedMotion} onChange={(event) => onChange({ reducedMotion: event.target.checked })} />
      </label>
      <div className="fl-slider">
        <label htmlFor={volumeId}><span>Sound volume</span></label>
        <output htmlFor={volumeId}>{Math.round(volume * 100)}%</output>
        <input id={volumeId} type="range" {...AUDIO_VOLUME} value={volume} onChange={(event) => onChange({ volume: event.target.valueAsNumber })} />
      </div>
      <div className="fl-slider">
        <label htmlFor={musicId}><span>Music volume</span></label>
        <output htmlFor={musicId}>{Math.round(music * 100)}%</output>
        <input id={musicId} type="range" {...AUDIO_VOLUME} value={music} onChange={(event) => onChange({ music: event.target.valueAsNumber })} />
      </div>
      <label className="fl-check">
        <span>Mute sound</span>
        <input type="checkbox" checked={settings.muted ?? false} onChange={(event) => onChange({ muted: event.target.checked })} />
      </label>
      <nav>
        <MenuItem id="back" label="Back" onSelect={onBack} />
      </nav>
    </Card>
  );
}

const CONTROLS: ReadonlyArray<readonly [action: string, keys: readonly string[]]> = [
  ['Walk', ['W', 'A', 'S', 'D']],
  ['Walk, too', ['↑', '←', '↓', '→']],
  ['Run', ['Shift']],
  ['Jump', ['Space']],
  ['Look around', ['Mouse']],
  ['Zoom', ['Wheel']],
  ['Interact', ['E']],
  ['Aim and throw a snowball', ['Left mouse']],
  ['Journal', ['J']],
  ['Pause, or go back', ['Esc']],
];

export function ControlsPage({ place, onBack }: PageProps) {
  return (
    <Card title="Controls" place={place} size="wide">
      <dl className="fl-controls">
        {CONTROLS.map(([action, keys]) => (
          <div key={action}>
            <dt>{action}</dt>
            <dd>{keys.map((key) => <kbd key={key}>{key}</kbd>)}</dd>
          </div>
        ))}
      </dl>
      <nav>
        <MenuItem id="back" label="Back" onSelect={onBack} />
      </nav>
    </Card>
  );
}

export function ConfirmNewGame({ onKeep, onReplace }: { onKeep(): void; onReplace(): void }) {
  return (
    <Card title="Start a new story?" place="side" ribbon size="small">
      <p className="fl-words">Your saved journey will be replaced, and it cannot be brought back.</p>
      <nav>
        <MenuItem id="keep" label="Keep my journey" onSelect={onKeep} autoFocus />
        <MenuItem id="replace" label="Start anew" onSelect={onReplace} />
      </nav>
    </Card>
  );
}
