/**
 * Hand-drawn SVG ornaments. Outlines are deliberately a little uneven, as if cut for a printing block.
 * Colours come from `currentColor` or from the gold foil gradient defined once by `FoilDefs`.
 */

export function FoilDefs() {
  return (
    <svg className="fl-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="fl-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7e3a1" />
          <stop offset="0.22" stopColor="#d6a84a" />
          <stop offset="0.42" stopColor="#fbefc0" />
          <stop offset="0.62" stopColor="#c6953a" />
          <stop offset="0.82" stopColor="#f4da8c" />
          <stop offset="1" stopColor="#b9852f" />
        </linearGradient>
        <linearGradient id="fl-title-foil" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="170" y2="190" spreadMethod="reflect">
          <stop offset="0" stopColor="#fff0b9" />
          <stop offset="0.3" stopColor="#e2b04a" />
          <stop offset="0.5" stopColor="#fbeab0" />
          <stop offset="0.74" stopColor="#c9963c" />
          <stop offset="1" stopColor="#f6dc8e" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const STAR = 'M12 0.6 L13.9 8.3 L19.6 4.2 L15.9 10.2 L23.4 11.9 L15.8 13.9 L19.8 19.7 L13.8 15.9 L12.1 23.4 L10.3 15.8 L4.3 19.9 L8.1 13.8 L0.6 12.2 L8.2 10.1 L4.1 4.3 L10.2 8.2 Z';

export function Star({ className = '' }: { className?: string }) {
  return (
    <svg className={`fl-star ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={STAR} fill="currentColor" />
    </svg>
  );
}

const ARM = 'M0 0 L0.3 -21 M0.1 -9 L-5.2 -14 M0.1 -9 L5 -14.3 M0.2 -15.5 L-3.4 -19 M0.2 -15.5 L3.6 -18.8';

export function Snowflake({ className = '' }: { className?: string }) {
  return (
    <svg className={`fl-flake ${className}`} viewBox="-24 -24 48 48" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        {[0, 60, 120, 180, 240, 300].map((turn) => <path key={turn} d={ARM} transform={`rotate(${turn})`} />)}
      </g>
    </svg>
  );
}

/** A curved twig with needles. The wobble is fixed, so every print is the same. */
function needles(count: number, length: number, spread: number): string {
  let d = '';
  for (let k = 0; k < count; k++) {
    const t = k / count;
    const x = 6 + 104 * t;
    const y = 46 - 34 * t + 12 * t * t;
    const side = k % 2 ? 1 : -1;
    const long = length * (1 - 0.5 * t) + Math.sin(k * 7.3) * 2;
    const angle = -0.29 + side * (spread + Math.sin(k * 3.1) * 0.12);
    d += `M${x.toFixed(1)} ${y.toFixed(1)}q${(Math.cos(angle) * long * 0.55).toFixed(1)} ${(Math.sin(angle) * long * 0.4).toFixed(1)} ${(Math.cos(angle) * long).toFixed(1)} ${(Math.sin(angle) * long).toFixed(1)}`;
  }
  return d;
}

// Two layers, dark under light, give the twig some depth.
const SHADED_NEEDLES = needles(34, 22, 1.02);
const NEEDLES = needles(40, 17, 0.66);

export function FirSprig({ className = '' }: { className?: string }) {
  return (
    <svg className={`fl-sprig ${className}`} viewBox="0 0 128 72" aria-hidden="true">
      <path d={SHADED_NEEDLES} fill="none" stroke="#163f30" strokeWidth="2.6" strokeLinecap="round" />
      <path d={NEEDLES} fill="none" stroke="#347a55" strokeWidth="2" strokeLinecap="round" />
      <path d="M3 48 Q58 22 112 23" fill="none" stroke="#6b4628" strokeWidth="2.6" strokeLinecap="round" />
      <g fill="#a1222a">
        <circle cx="24" cy="44" r="4.6" />
        <circle cx="33" cy="39" r="4" />
        <circle cx="31" cy="48" r="3.6" />
      </g>
      <g fill="#f4ead3" opacity="0.8">
        <circle cx="22.6" cy="42.4" r="1.2" />
        <circle cx="31.8" cy="37.6" r="1" />
      </g>
    </svg>
  );
}

export function Ribbon({ className = '' }: { className?: string }) {
  return (
    <svg className={`fl-ribbon ${className}`} viewBox="0 0 120 56" aria-hidden="true">
      <g fill="#a1222a" stroke="url(#fl-foil)" strokeWidth="1.2" strokeLinejoin="round">
        <path d="M57 22 C50 26 44 38 34 52 L41 50 L46 55 C50 43 56 33 62 26 Z" />
        <path d="M63 22 C71 27 76 40 88 50 L80 49 L76 55 C70 43 64 34 58 26 Z" />
        <path d="M58 20 C40 2 17 1 16 15 C15 30 40 28 58 22 Z" />
        <path d="M62 20 C80 1 104 3 104 17 C104 31 80 28 62 22 Z" />
        <path d="M53 15 C57 12 64 12 67 16 C68 21 67 25 64 28 C60 30 56 29 53 27 C51 23 51 18 53 15 Z" />
      </g>
      <path d="M52 20 C40 14 30 13 24 16 M68 20 C78 14 89 14 96 18" fill="none" stroke="#6f121a" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** A thin gold rule with a small star in the middle. */
export function Rule({ className = '' }: { className?: string }) {
  return (
    <span className={`fl-rule ${className}`} aria-hidden="true">
      <i />
      <Star />
      <i />
    </span>
  );
}

export function GiftIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 11 L20.3 10.7 L19.6 21.4 L4.6 21.2 Z" fill="#a1222a" />
      <path d="M2.8 7.2 L21.2 6.9 L21 11 L3.1 11.2 Z" fill="#c33a3f" />
      <path d="M10.6 7 L13.6 7 L13.4 21.3 L10.8 21.3 Z M12 7 C8 1 3.5 4.5 7.5 6.8 M12 7 C16 1 20.5 4.5 16.5 6.8" fill="url(#fl-foil)" stroke="url(#fl-foil)" strokeWidth="1.3" />
    </svg>
  );
}

export function CaneIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 22 C9.5 17 9 12 9.3 8 C9.5 2 18 2 17.6 9" fill="none" stroke="#f4ead3" strokeWidth="4" strokeLinecap="round" />
      <path d="M9 22 C9.5 17 9 12 9.3 8 C9.5 2 18 2 17.6 9" fill="none" stroke="#c33a3f" strokeWidth="4" strokeDasharray="3 3.4" />
    </svg>
  );
}
