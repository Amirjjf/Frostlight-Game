/**
 * Where the seats of the carousel in Merry Market are at a moment, for those who ride on it. The same turning and
 * rising as the world gives its animals (`world/market.ts`); a test holds the two together, so that a change there
 * cannot leave riders hanging in the air.
 */
import { CAROUSEL } from '../world/marketPlan';
import { DECK, SADDLE, SEATS } from '../world/parts/carousel';

/** Radians per second, and rises and falls per second. */
const TURN = 0.155;
const GALLOP = 0.24;

export interface SeatPlace {
  x: number;
  /** Height of the saddle above the ground of the market. */
  y: number;
  z: number;
  /** The way the animal faces. */
  heading: number;
  /** Where it is round the middle, for whoever waits for it to pass. */
  angle: number;
}

export const seatPlace = (): SeatPlace => ({ x: 0, y: 0, z: 0, heading: 0, angle: 0 });

/** Writes the saddle of `seat` at `time` into `out`. `back` sits that far behind its middle, out of the pole's way. */
export function seatAt(seat: number, time: number, back: number, out: SeatPlace): SeatPlace {
  const { angle, radius, kind, scale, phase, travel } = SEATS[seat]!;
  const turned = angle + ((time * TURN) % (Math.PI * 2));
  const sin = Math.sin(turned);
  const cos = Math.cos(turned);
  const rise = travel ? 0.06 + travel * (1 + Math.sin((time * GALLOP + phase) * Math.PI * 2)) : 0;
  out.x = CAROUSEL.x + sin * radius - cos * back;
  out.y = DECK.floor + rise + SADDLE[kind] * scale;
  out.z = CAROUSEL.z + cos * radius + sin * back;
  out.heading = turned + Math.PI / 2;
  out.angle = Math.atan2(sin, cos);
  return out;
}
