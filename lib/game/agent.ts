// A small closed feedback loop, not a model: shoot, look at the miss, adjust.
// It is only ever given what happened. It never sees where the hoop is.
import type { Outcome, Shot } from './physics';

export type Attempt = {
  shot: Shot;
  outcome: Outcome;
  /** Who took it. A person's shots count as evidence too. */
  by?: 'agent' | 'user';
};

export type Decision = {
  shot: Shot;
  note: string;
  /** What the shot is for, to finish the sentence "The agent was about to ...". */
  plan: string;
};

/** A deliberately modest first guess. */
const FIRST: Shot = { angleDeg: 52, power: 0.34 };
/** Arcs worth working with. Anything flatter or steeper gets replaced. */
const ARC = { min: 40, max: 66, usual: 52 };
/** Rough starting belief: how much power one metre of miss is worth. */
const POWER_PER_METRE = 0.085;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const metres = (m: number) => `${Math.abs(m).toFixed(1)} m`;

/** Put the result of one attempt into words. `n` is its number at this hoop. */
export function describe(attempt: Attempt, n: number): string {
  const { missBy, touched } = attempt.outcome;
  const mine = attempt.by !== 'user';
  const who = mine ? `Shot ${n}` : 'Your last shot';
  if (missBy === null) return `${who} never got up to the rim.`;
  const side = missBy < 0 ? 'short' : 'long';
  const size = Math.abs(missBy) < 0.1 ? `a touch ${side}` : `${metres(missBy)} ${side}`;
  if (touched) return `${who} hit the ${touched === 'rim' ? 'rim' : 'board'}, ${size}.`;
  return `${who} ${mine ? 'landed' : 'was'} ${size}.`;
}

/** The strongest short shot and the weakest long one among attempts on a similar arc. */
function evidence(history: readonly Attempt[], angle: number) {
  const seen = history.filter((a) => Math.abs(a.shot.angleDeg - angle) <= 3);
  let short: Attempt | undefined;
  let long: Attempt | undefined;
  for (const a of seen) {
    const { missBy } = a.outcome;
    if (missBy === null || missBy < 0) {
      if (!short || a.shot.power > short.shot.power) short = a;
    } else if (!long || a.shot.power < long.shot.power) long = a;
  }
  return { seen, short, long };
}

/** Aim between a short shot and a long one, weighted towards whichever came closer. */
function between(short: Attempt, long: Attempt): number {
  const gap = long.shot.power - short.shot.power;
  const l = long.outcome.missBy as number;
  const s = short.outcome.missBy;
  return short.shot.power + gap * (s === null ? 0.5 : clamp(-s / (-s + l), 0.2, 0.8));
}

/** Decide the next shot from the results of the shots so far at this hoop. */
export function nextShot(history: readonly Attempt[]): Decision {
  const last = history[history.length - 1];
  if (!last) return { shot: { ...FIRST }, note: 'Starting with a guess.', plan: 'take its first guess' };

  const said = describe(last, history.length);
  const angle = last.shot.angleDeg;
  const { missBy } = last.outcome;

  const arc = (to: number, power: number): Decision => {
    const word = to > angle ? 'higher' : 'flatter';
    return {
      shot: { angleDeg: to, power },
      note: `${said} Trying a ${word} arc.`,
      plan: `try a ${word} arc`,
    };
  };

  if (angle < ARC.min || angle > ARC.max) {
    const { short, long } = evidence(history, ARC.usual);
    let power = 0.48;
    if (short && long) power = between(short, long);
    else if (short) power = clamp(short.shot.power + 0.12, 0, 1);
    else if (long) power = clamp(long.shot.power - 0.12, 0, 1);
    return arc(ARC.usual, power);
  }

  const { seen, short, long } = evidence(history, angle);
  let power: number;
  if (short && long) {
    // Power alone is not getting there, so try a different arc.
    if (long.shot.power - short.shot.power < 0.012) {
      return arc(angle <= 58 ? angle + 6 : angle - 9, last.shot.power);
    }
    power = between(short, long);
  } else if (missBy === null) {
    power = clamp(last.shot.power + 0.14, 0, 1);
  } else {
    // Only one side so far: learn the gain from the last two shots if possible.
    let gain = POWER_PER_METRE;
    const prev = seen[seen.length - 2];
    if (prev && prev.outcome.missBy !== null) {
      const moved = missBy - prev.outcome.missBy;
      if (Math.abs(moved) > 0.05) {
        gain = clamp((last.shot.power - prev.shot.power) / moved, 0.04, 0.14);
      }
    }
    // Overshoot a little so the next miss tends to land on the other side.
    const change = clamp(Math.abs(missBy) * gain * 1.1, 0.02, 0.22);
    power = clamp(last.shot.power + (missBy < 0 ? change : -change), 0, 1);
  }

  const delta = power - last.shot.power;
  const how = Math.abs(delta) < 0.04 ? ' a little' : '';
  return {
    shot: { angleDeg: angle, power },
    note: delta > 0 ? `${said} Adding${how} power.` : `${said} Easing off${how}.`,
    plan: delta > 0 ? `add${how} power` : `ease off${how}`,
  };
}
