import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALLOUTS, CALLOUT_TIME, NEW_VISIT, releaseCallout, resultCallout, tally } from './callouts.ts';
import type { Result } from './callouts.ts';
import type { Surface } from './physics.ts';

const outcome = (made: boolean, touched: Surface | null = null, missBy: number | null = 0) => ({ made, touched, missBy });
/** A visitor's shot with no story to it: one earlier miss, nobody took over. */
const shot = (over: Partial<Result> = {}): Result => ({
  by: 'user',
  outcome: outcome(true),
  visit: { shots: 2, makes: 1, streak: 1 },
  tookOver: false,
  handedBack: false,
  opening: false,
  ...over,
});

test('release: only truly steep or flat and fast shots get a shout', () => {
  assert.equal(releaseCallout({ angleDeg: 68, power: 0.6 }), 'high-angle');
  assert.equal(releaseCallout({ angleDeg: 67.9, power: 0.6 }), null);
  assert.equal(releaseCallout({ angleDeg: 25, power: 0.9 }), 'laser');
  assert.equal(releaseCallout({ angleDeg: 25, power: 0.4 }), null);
  assert.equal(releaseCallout({ angleDeg: 52, power: 0.9 }), null);
});

test('makes are named after what the ball touched', () => {
  assert.equal(resultCallout(shot()), 'net');
  assert.equal(resultCallout(shot({ outcome: outcome(true, 'board') })), 'bank');
  assert.equal(resultCallout(shot({ outcome: outcome(true, 'rim') })), 'roll');
});

test('misses are named after how they missed', () => {
  const miss = (touched: Surface | null, missBy: number | null) =>
    resultCallout(shot({ outcome: outcome(false, touched, missBy), visit: { shots: 2, makes: 0, streak: 0 } }));
  assert.equal(miss('rim', -0.25), 'in-and-out');
  assert.equal(miss('rim', 0.5), 'brick');
  assert.equal(miss('board', 0.25), 'brick');
  assert.equal(miss(null, 1.4), 'airball');
  assert.equal(miss(null, null), 'airball');
  assert.equal(miss(null, -0.7), null);
});

test("the agent's opening guess is never an airball, but later shots can be", () => {
  const miss = outcome(false, null, -2);
  assert.equal(resultCallout(shot({ by: 'agent', opening: true, outcome: miss })), null);
  assert.equal(resultCallout(shot({ by: 'agent', outcome: miss })), 'airball');
});

test('story beats the ordinary result, most special first', () => {
  const visit = (shots: number, makes: number, streak: number) => ({ visit: { shots, makes, streak } });
  assert.equal(resultCallout(shot(visit(1, 1, 1))), 'first-try');
  assert.equal(resultCallout(shot(visit(3, 2, 2))), 'heating-up');
  assert.equal(resultCallout(shot(visit(4, 3, 3))), 'heat-check');
  assert.equal(resultCallout(shot(visit(9, 7, 7))), 'heat-check');
  assert.equal(resultCallout(shot({ ...visit(4, 3, 3), tookOver: true })), 'clutch');
  assert.equal(resultCallout(shot({ ...visit(1, 1, 1), tookOver: true })), 'first-try');
  assert.equal(resultCallout(shot({ ...visit(20, 13, 5), tookOver: true })), 'lucky-13');
  assert.equal(resultCallout(shot(visit(21, 14, 1))), 'net');
});

test("the visitor's story never lands on the agent, nor the other way round", () => {
  const hot = { shots: 13, makes: 13, streak: 13 };
  assert.equal(resultCallout(shot({ by: 'agent', visit: hot, tookOver: true })), 'net');
  assert.equal(resultCallout(shot({ by: 'agent', visit: hot, handedBack: true })), 'teamwork');
  assert.equal(resultCallout(shot({ handedBack: true })), 'net');
  assert.equal(resultCallout(shot({ handedBack: true, outcome: outcome(false, 'rim', 0.5) })), 'brick');
});

test('passing the streak on the link beats every other story', () => {
  const visit = { shots: 13, makes: 13, streak: 13 };
  assert.equal(resultCallout(shot({ visit, goal: 12 })), 'streak-beaten');
  assert.equal(resultCallout(shot({ visit, goal: 13 })), 'lucky-13');
  assert.equal(resultCallout(shot({ visit, goal: null })), 'lucky-13');
  assert.equal(resultCallout(shot({ visit, goal: 12, by: 'agent' })), 'net');
});

test('a miss ends the streak but keeps the totals', () => {
  const visit = [true, true, false, true].reduce(tally, NEW_VISIT);
  assert.deepEqual(visit, { shots: 4, makes: 3, streak: 1 });
});

test('every callout is on screen for 1.1 to 1.4 seconds', () => {
  for (const { tier } of Object.values(CALLOUTS)) {
    assert.ok(CALLOUT_TIME[tier] >= 1.1 && CALLOUT_TIME[tier] <= 1.4);
  }
});
