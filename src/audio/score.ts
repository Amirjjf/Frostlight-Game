/**
 * What the music box plays: a lullaby of our own, and "Silent Night" (Franz Xaver Gruber, 1818, in the public domain).
 * Both are in three-four time. Lengths count in beats.
 */

export interface MusicNote {
  /** Seconds from the start of its tune. */
  at: number;
  /** Semitones, 60 is middle C. */
  pitch: number;
  gain: number;
}

export interface Tune {
  notes: readonly MusicNote[];
  /** Seconds until the next tune begins, the quiet after this one included. */
  seconds: number;
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** The last beats slow down, as when the spring runs out. */
const SLOWING = 6;
const SLOWEST = 0.55;

export function pitchOf(name: string): number {
  const [, step, flat, octave] = /^([A-G])(b?)(\d)$/.exec(name)!;
  return 12 * (Number(octave) + 1) + STEPS[step!]! - (flat ? 1 : 0);
}

/** `C5:1.5 D5` and so on, one beat unless it says otherwise. */
const read = (text: string) => text.split(/[\s|]+/).filter(Boolean).map((word) => {
  const [name, beats] = word.split(':');
  return { pitch: pitchOf(name!), beats: Number(beats ?? 1) };
});

function tune(tempo: number, rest: number, melody: string, chords: string): Tune {
  const voices = [{ line: read(melody), gain: 1 }, { line: read(chords), gain: 0.42 }];
  const length = voices[0]!.line.reduce((sum, { beats }) => sum + beats, 0);
  const beat = 60 / tempo;
  const seconds = (at: number) => {
    const late = Math.max(0, at - (length - SLOWING));
    return beat * (at + SLOWEST * late * late / (2 * SLOWING));
  };
  const notes: MusicNote[] = [];
  for (const { line, gain } of voices) {
    let at = 0;
    for (const { pitch, beats } of line) {
      // The first beat of three rocks a little.
      notes.push({ at: seconds(at), pitch, gain: gain * (at % 3 === 0 ? 1 : 0.84) });
      at += beats;
    }
    if (at !== length) throw new Error(`The voices of a tune end at beat ${at} and ${length}`);
  }
  return { notes: notes.sort((a, b) => a.at - b.at), seconds: seconds(length) + rest };
}

const LULLABY = `
  A5:1.5 G5:0.5 F5 | A5 D6:2 | C6 Bb5 G5 | G5:3 | A5:1.5 Bb5:0.5 C6 | E6 C6:2 | D6 Bb5 G5 | F5:3 |
  D6:1.5 C6:0.5 Bb5 | C6 A5:2 | Bb5:1.5 A5:0.5 G5 | E5 G5 C6 | F6:1.5 E6:0.5 C6 | D6 A5:2 | Bb5 G5 E5 | F5:3`;
const LULLABY_CHORDS = `
  F4 C5 A4 | D4 A4 F4 | Bb4 F4 D4 | C4 G4 E4 | F4 C5 A4 | A4 E4 C4 | Bb4 F4 C4 | F4 A4 C5 |
  Bb4 F4 D4 | F4 C5 A4 | G4 D4 Bb4 | C4 G4 E4 | F4 C5 A4 | D4 A4 F4 | G4 D4 C4 | F4 A4 F4`;

const SILENT_NIGHT = `
  G5:1.5 A5:0.5 G5 | E5:3 | G5:1.5 A5:0.5 G5 | E5:3 | D6:2 D6 | B5:3 | C6:2 C6 | G5:3 |
  A5:2 A5 | C6:1.5 B5:0.5 A5 | G5:1.5 A5:0.5 G5 | E5:3 | A5:2 A5 | C6:1.5 B5:0.5 A5 | G5:1.5 A5:0.5 G5 | E5:3 |
  D6:2 D6 | F6:1.5 D6:0.5 B5 | C6:3 | E6:3 | C6 G5 E5 | G5:1.5 F5:0.5 D5 | C5:3 | C5:3`;
const SILENT_NIGHT_CHORDS = `
  C4 G4 E4 | C4 G4 E4 | C4 G4 E4 | C4 G4 E4 | G4 D4 B4 | G4 D4 F4 | C4 G4 E4 | C4 G4 E4 |
  F4 C4 A4 | F4 C4 A4 | C4 G4 E4 | C4 G4 E4 | F4 C4 A4 | F4 C4 A4 | C4 G4 E4 | C4 G4 E4 |
  G4 D4 B4 | G4 D4 F4 | C4 G4 E4 | C4 G4 E4 | C4 G4 E4 | G4 D4 B4 | C4 E4 G4 | E4 G4 C4`;

export const TUNES: readonly Tune[] = [
  tune(84, 9, LULLABY, LULLABY_CHORDS),
  tune(92, 16, SILENT_NIGHT, SILENT_NIGHT_CHORDS),
];
