// A small closed feedback loop, not a model: shoot, look at the miss, adjust.
// It is only ever given what happened. It never sees where the hoop is.
import type { Outcome, Shot } from './physics';

export type Attempt = { shot: Shot; outcome: Outcome };

/** A deliberately modest first guess. */
const FIRST: Shot = { angleDeg: 52, power: 0.4 };
/** Rough starting belief: how much power one metre of miss is worth. */
const POWER_PER_METRE = 0.085;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const metres = (m: number) => `${Math.abs(m).toFixed(1)} m`;

function describe(n: number, { missBy, touched }: Outcome): string {
  if (missBy === null) return `Shot ${n} never got up to the rim.`;
  const side = missBy < 0 ? 'short' : 'long';
  const size = Math.abs(missBy) < 0.1 ? `a touch ${side}` : `${metres(missBy)} ${side}`;
  if (touched) return `Shot ${n} hit the ${touched === 'rim' ? 'rim' : 'board'}, ${size}.`;
  return `Shot ${n} landed ${size}.`;
}

/** Decide the next shot from the results of the shots so far at this hoop. */
export function nextShot(history: readonly Attempt[]): { shot: Shot; note: string } {
  const last = history[history.length - 1];
  if (!last) return { shot: { ...FIRST }, note: 'Starting with a guess.' };

  const said = describe(history.length, last.outcome);
  const angle = last.shot.angleDeg;
  const { missBy } = last.outcome;

  if (missBy === null) {
    return {
      shot: { angleDeg: angle, power: clamp(last.shot.power + 0.14, 0, 1) },
      note: `${said} Adding power.`,
    };
  }

  // Evidence gathered at this angle: the strongest short shot and the weakest long one.
  const seen = history.filter((a) => a.outcome.missBy !== null && a.shot.angleDeg === angle);
  let short: Attempt | undefined;
  let long: Attempt | undefined;
  for (const a of seen) {
    if ((a.outcome.missBy as number) < 0) {
      if (!short || a.shot.power > short.shot.power) short = a;
    } else if (!long || a.shot.power < long.shot.power) long = a;
  }

  let power: number;
  if (short && long) {
    const gap = long.shot.power - short.shot.power;
    if (gap < 0.012) {
      // Power alone is not getting there, so try a different arc.
      const raised = angle < 64 ? angle + 6 : angle - 9;
      return {
        shot: { angleDeg: raised, power: last.shot.power },
        note: `${said} Trying a ${raised > angle ? 'higher' : 'flatter'} arc.`,
      };
    }
    // Aim between the two, weighted towards whichever came closer.
    const s = -(short.outcome.missBy as number);
    const l = long.outcome.missBy as number;
    power = short.shot.power + gap * clamp(s / (s + l), 0.2, 0.8);
  } else {
    // Only one side so far: learn the gain from the last two shots if possible.
    let gain = POWER_PER_METRE;
    const prev = seen[seen.length - 2];
    if (prev) {
      const moved = missBy - (prev.outcome.missBy as number);
      if (Math.abs(moved) > 0.05) {
        gain = clamp((last.shot.power - prev.shot.power) / moved, 0.04, 0.14);
      }
    }
    // Overshoot a little so the next miss tends to land on the other side.
    const change = Math.max(0.02, Math.abs(missBy) * gain * 1.1);
    power = clamp(last.shot.power + (missBy < 0 ? change : -change), 0, 1);
  }

  const delta = power - last.shot.power;
  const how = Math.abs(delta) < 0.04 ? ' a little' : '';
  return {
    shot: { angleDeg: angle, power },
    note: `${said} ${delta > 0 ? 'Adding' : 'Easing off'}${delta > 0 ? how + ' power' : how}.`,
  };
}
