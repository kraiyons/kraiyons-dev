// What to shout about a shot. Pure: given what happened, picks the words.
import { RIM_R } from './physics.ts';
import type { Outcome, Shot } from './physics.ts';

export type CalloutId =
  | 'high-angle' | 'laser'
  | 'net' | 'bank' | 'roll' | 'in-and-out' | 'brick' | 'airball'
  | 'first-try' | 'clutch' | 'teamwork' | 'heating-up' | 'heat-check' | 'lucky-13' | 'streak-beaten';

export type CalloutInfo = {
  /** Read out by screen readers. The drawn lettering is the same words in capitals. */
  text: string;
  /** Japanese sound effect drawn beside it. */
  sound: string;
  /** 1 is modest, 3 is wild. */
  tier: 1 | 2 | 3;
};

export const CALLOUTS: Record<CalloutId, CalloutInfo> = {
  'high-angle': { text: 'Ultra high angle', sound: 'ゴゴゴ', tier: 3 },
  laser: { text: 'Laser beam', sound: 'ビュン', tier: 2 },
  net: { text: 'Nothing but net', sound: 'スパッ', tier: 2 },
  bank: { text: "Bank's open", sound: 'バン', tier: 2 },
  roll: { text: 'Friendly roll', sound: 'コロン', tier: 1 },
  'in-and-out': { text: 'In and out', sound: 'ガン', tier: 1 },
  brick: { text: 'Brick', sound: 'ガン', tier: 1 },
  airball: { text: 'Airball', sound: 'スカッ', tier: 1 },
  'first-try': { text: 'First try', sound: 'ドン', tier: 3 },
  clutch: { text: 'Clutch takeover', sound: 'ドン', tier: 3 },
  teamwork: { text: 'Teamwork', sound: 'バン', tier: 2 },
  'heating-up': { text: 'Heating up', sound: 'ゴゴゴ', tier: 2 },
  'heat-check': { text: 'Heat check', sound: 'ドドド', tier: 3 },
  'lucky-13': { text: 'Lucky 13', sound: 'ドン', tier: 3 },
  'streak-beaten': { text: 'Streak beaten', sound: 'ドドン', tier: 3 },
};

/** Seconds each tier stays up, entrance and exit included. */
export const CALLOUT_TIME = { 1: 1.1, 2: 1.25, 3: 1.4 } as const;

export const HIGH_ANGLE = 68;
export const LASER = { maxAngle: 32, minPower: 0.7 };
/** Heading inside the ring (metres from its centre) when the rim threw it out. */
export const NEARLY_IN = RIM_R;
/** An untouched miss this far off (metres) is a proper airball. */
export const WAY_OFF = 0.9;

export function releaseCallout(shot: Shot): CalloutId | null {
  if (shot.angleDeg >= HIGH_ANGLE) return 'high-angle';
  if (shot.angleDeg <= LASER.maxAngle && shot.power >= LASER.minPower) return 'laser';
  return null;
}

/** The visitor's shooting since the page opened. Agent shots are not counted. */
export type Visit = { shots: number; makes: number; streak: number };

export const NEW_VISIT: Visit = { shots: 0, makes: 0, streak: 0 };

export function tally(visit: Visit, made: boolean): Visit {
  return {
    shots: visit.shots + 1,
    makes: visit.makes + (made ? 1 : 0),
    streak: made ? visit.streak + 1 : 0,
  };
}

export type Result = {
  by: 'agent' | 'user';
  outcome: Outcome;
  /** The visit so far, with this shot already counted if the visitor took it. */
  visit: Visit;
  /** The visitor took over from the agent at this hoop before shooting. */
  tookOver: boolean;
  /** The agent was handed the ball back at this hoop before shooting. */
  handedBack: boolean;
  /** The agent's first guess at a new hoop, which is meant to miss. */
  opening: boolean;
  /** Someone else's streak that the visitor was dared to beat and has not yet. */
  goal?: number | null;
};

export function resultCallout(result: Result): CalloutId | null {
  const { by, visit, tookOver, handedBack, opening, goal } = result;
  const { made, touched, missBy } = result.outcome;

  if (!made) {
    if (touched) return touched === 'rim' && missBy !== null && Math.abs(missBy) <= NEARLY_IN ? 'in-and-out' : 'brick';
    if (by === 'agent' && opening) return null;
    return missBy === null || Math.abs(missBy) >= WAY_OFF ? 'airball' : null;
  }

  if (by === 'user') {
    if (goal && visit.streak > goal) return 'streak-beaten';
    if (visit.makes === 13) return 'lucky-13';
    if (visit.shots === 1) return 'first-try';
    if (tookOver) return 'clutch';
    if (visit.streak >= 3) return 'heat-check';
    if (visit.streak === 2) return 'heating-up';
  } else if (handedBack) {
    return 'teamwork';
  }
  if (touched === 'board') return 'bank';
  return touched === 'rim' ? 'roll' : 'net';
}
