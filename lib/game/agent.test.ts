import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextShot } from './agent.ts';
import type { Attempt } from './agent.ts';
import { HOOP_RANGE, simulate } from './physics.ts';
import type { Hoop } from './physics.ts';

function play(hoop: Hoop): Attempt[] {
  const history: Attempt[] = [];
  while (history.length < 12) {
    const { shot } = nextShot(history);
    const outcome = simulate(shot, hoop);
    history.push({ shot, outcome });
    if (outcome.made) break;
  }
  return history;
}

test('scores within 6 shots anywhere the hoop can be', () => {
  const { minX, maxX, minY, maxY } = HOOP_RANGE;
  for (let i = 0; i <= 160; i++) {
    for (let j = 0; j <= 30; j++) {
      const hoop = { x: minX + ((maxX - minX) * i) / 160, y: minY + ((maxY - minY) * j) / 30 };
      const history = play(hoop);
      const where = `hoop ${hoop.x.toFixed(2)}, ${hoop.y.toFixed(2)}`;
      assert.ok(history[history.length - 1].outcome.made, `never scored: ${where}`);
      assert.ok(history.length <= 6, `${history.length} shots: ${where}`);
    }
  }
});

test('decides from the results alone and is never given the hoop', () => {
  assert.equal(nextShot.length, 1);
  const history = play({ x: 5.4, y: 2.9 });
  for (const a of history) assert.deepEqual(Object.keys(a).sort(), ['outcome', 'shot']);
  for (const a of history) assert.deepEqual(Object.keys(a.outcome).sort(), ['made', 'missBy', 'touched']);
  // Replaying the same observations, with no court at all, gives the same decisions.
  for (let n = 1; n < history.length; n++) {
    assert.deepEqual(nextShot(JSON.parse(JSON.stringify(history.slice(0, n)))).shot, history[n].shot);
  }
});

test('reacts to the sign of the miss', () => {
  const shot = { angleDeg: 52, power: 0.5 };
  const short = nextShot([{ shot, outcome: { made: false, missBy: -0.8, touched: null } }]);
  const long = nextShot([{ shot, outcome: { made: false, missBy: 0.8, touched: null } }]);
  assert.ok(short.shot.power > shot.power);
  assert.ok(long.shot.power < shot.power);
  assert.match(short.note, /0\.8 m short.*Adding power/);
});
