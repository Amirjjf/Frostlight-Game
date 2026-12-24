import { type ReactNode, useId } from 'react';
import { FirSprig, Ribbon, Rule, Star } from './art/Ornaments';

/** A torn paper edge: points along each side of the card, pushed in by a few fixed pixels. */
function deckle(steps: number): string {
  const nick = (k: number) => (1.6 + Math.sin(k * 2.7) * 1.1 + Math.sin(k * 7.1) * 0.7).toFixed(1);
  const points: string[] = [];
  const side = (at: (t: string, inset: string) => string, from: number) => {
    for (let k = 0; k < steps; k++) points.push(at(((k / steps) * 100).toFixed(2), nick(k + from)));
  };
  side((t, n) => `${t}% ${n}px`, 0);
  side((t, n) => `calc(100% - ${n}px) ${t}%`, 31);
  side((t, n) => `calc(100% - ${t}%) calc(100% - ${n}px)`, 67);
  side((t, n) => `${n}px calc(100% - ${t}%)`, 101);
  return `polygon(${points.join(',')})`;
}

const EDGE = deckle(48);

/** Two printed gold lines that are not quite straight. */
function Frame() {
  return (
    <svg className="fl-frame" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2.6 2.2 Q50 1.5 97.3 2.5 Q98.1 50 97.5 97.6 Q50 98.4 2.4 97.5 Q1.8 50 2.6 2.2 Z" />
      <path d="M4 3.6 Q50 4.2 96 3.7 Q95.6 50 96.1 96.2 Q50 95.6 3.9 96.3 Q4.4 50 4 3.6 Z" />
    </svg>
  );
}

interface CardProps {
  title: string;
  children: ReactNode;
  /** `side` keeps the city visible beside the card. */
  place: 'side' | 'centre';
  ribbon?: boolean;
  size?: 'small' | 'wide';
}

/** A page of the Christmas card: every menu that is not the main menu. */
export function Card({ title, children, place, ribbon, size }: CardProps) {
  const id = useId();
  return (
    <div className={`fl-stage fl-stage-${place}`}>
      <section className={`fl-card ${size ? `fl-card-${size}` : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} data-layer="">
        <div className="fl-paper" style={{ clipPath: EDGE }}>
          <Frame />
          <div className="fl-body">
            <h2 id={id}>{title}</h2>
            <Rule />
            {children}
          </div>
        </div>
        {ribbon ? <Ribbon className="fl-card-ribbon" /> : <Star className="fl-card-crest" />}
        <FirSprig className="fl-card-sprig fl-card-sprig-low" />
        <FirSprig className="fl-card-sprig fl-card-sprig-high" />
      </section>
    </div>
  );
}
