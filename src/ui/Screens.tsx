import { useEffect, useState } from 'react';
import { Snowflake } from './art/Ornaments';
import { Title } from './art/Title';
import { Card } from './Card';
import { MenuItem } from './MenuItem';

export function LoadingScreen({ leaving }: { leaving: boolean }) {
  return (
    <div className={`fl-loading ${leaving ? 'is-leaving' : ''}`}>
      <div className="fl-border" aria-hidden="true" />
      <Title />
      <p className="fl-waiting" role="status">
        <Snowflake />
        Lighting the lamps of the city…
      </p>
    </div>
  );
}

function canDraw(): boolean {
  return document.createElement('canvas').getContext('webgl2') !== null;
}

export function ErrorScreen({ message }: { message: string }) {
  const [drawable] = useState(canDraw);
  useEffect(() => document.querySelector<HTMLElement>('.fl-error .fl-item')?.focus(), []);
  return (
    <div className="fl-error">
      <Card title={drawable ? 'Lost in the snow' : 'The lamps stay dark'} place="centre" ribbon>
        <p className="fl-words">
          {drawable
            ? 'Frostlight could not start. Trying once more often helps.'
            : 'Frostlight needs WebGL 2. Turn on hardware acceleration in your browser settings, or open the game in a current version of Chrome, Edge or Firefox.'}
        </p>
        <details>
          <summary>What happened</summary>
          <code>{message}</code>
        </details>
        <nav>
          <MenuItem id="retry" label="Try again" onSelect={() => location.reload()} />
        </nav>
      </Card>
    </div>
  );
}
