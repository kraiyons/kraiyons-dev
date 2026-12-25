// The agent's loop, step by step, in the few words there is room for. Only says what
// the agent really did and saw.
import type { Outcome, Shot } from './physics';

export type Step = 'plan' | 'shoot' | 'measure' | 'adjust';
export const STEPS: readonly Step[] = ['plan', 'shoot', 'measure', 'adjust'];

/** One agent shot. `n` counts every shot at this hoop, as the notes do. */
export type LoopMark = { n: number; outcome: Outcome };
export type Loop = {
  /** Null while the agent does not have the ball. */
  step: Step | null;
  plan: Shot | null;
  /** The result of the last shot, and what it changed because of it. Empty while a new one flies. */
  outcome: Outcome | null;
  change: { from: Shot; to: Shot } | null;
  marks: readonly LoopMark[];
};
export const NO_LOOP: Loop = { step: null, plan: null, outcome: null, change: null, marks: [] };

/** Metres from the rim to the end of the line. Bigger misses stop there. */
export const REACH = 2;

const percent = (power: number) => Math.round(power * 100);
const signed = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);

export const planWords = ({ angleDeg, power }: Shot): string => `${Math.round(angleDeg)}°, power ${percent(power)}`;

export function missWords({ made, missBy, touched }: Outcome): string {
  if (made) return 'in';
  if (missBy === null) return 'below the rim';
  const side = missBy < 0 ? 'short' : 'long';
  const size = Math.abs(missBy) < 0.1 ? `a touch ${side}` : `${Math.abs(missBy).toFixed(1)} m ${side}`;
  return touched ? `hit ${touched}, ${size}` : size;
}

/** The difference between the two plans as shown, so that the sums add up. */
export function changeWords(from: Shot, to: Shot): string {
  const arc = Math.round(to.angleDeg) - Math.round(from.angleDeg);
  const power = percent(to.power) - percent(from.power);
  const parts = [arc && `arc ${signed(arc)}°`, power && `power ${signed(power)}`].filter(Boolean);
  if (parts.length) return parts.join(', ');
  return to.power === from.power ? 'no change' : `a hair ${to.power > from.power ? 'more' : 'less'} power`;
}

/** Where a shot goes on the line, from 0 (short) to 1 (long). Null if nobody knows. */
export function placeOf({ made, missBy }: Outcome): number | null {
  if (made) return 0.5;
  return missBy === null ? null : 0.5 + Math.min(1, Math.max(-1, missBy / REACH)) / 2;
}

/** For screen readers, which do not get the picture. */
export const spoken = ({ angleDeg, power }: Shot): string => `Next: ${Math.round(angleDeg)} degrees, power ${percent(power)}.`;
