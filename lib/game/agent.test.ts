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

test('takes over from whatever a person tried, within 8 shots of its own', () => {
  const { minX, maxX, minY, maxY } = HOOP_RANGE;
  const user = (angleDeg: number, power: number) => ({ angleDeg, power });
  const histories = [
    [user(52, 0.3)], [user(52, 0.9)], [user(15, 0.05)], [user(15, 1)], [user(80, 0.05)], [user(80, 1)],
    [user(47.3, 0.62)], [user(65.8, 0.2)], [user(40.1, 1)],
    [user(52, 0.05), user(52, 1)], [user(52, 1), user(52, 0.05)], [user(30, 0.8), user(70, 0.4), user(55, 0.7)],
    [user(15, 0.5), user(80, 0.5)], [user(60, 0.9), user(60, 0.85), user(60, 0.2)],
  ];
  // A spread of pseudo-random people, the same every run.
  let seed = 13;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 80; i++) {
    histories.push(Array.from({ length: 1 + (i % 5) }, () => user(15 + 65 * random(), random())));
  }
  let worst = 0;
  for (let i = 0; i <= 24; i++) {
    for (let j = 0; j <= 6; j++) {
      const hoop = { x: minX + ((maxX - minX) * i) / 24, y: minY + ((maxY - minY) * j) / 6 };
      for (const shots of histories) {
        const history: Attempt[] = shots.map((shot) => ({ shot, outcome: simulate(shot, hoop), by: 'user' }));
        // A person who already scored has nothing left to hand over.
        if (history.some((a) => a.outcome.made)) continue;
        let own = 0;
        let made = false;
        while (!made && own < 9) {
          const { shot } = nextShot(history);
          const outcome = simulate(shot, hoop);
          history.push({ shot, outcome, by: 'agent' });
          made = outcome.made;
          own++;
        }
        worst = Math.max(worst, own);
        assert.ok(made && own <= 8, `${own} shots at ${hoop.x}, ${hoop.y} after ${JSON.stringify(shots)}`);
      }
    }
  }
});

test('says whose shot it is reacting to', () => {
  const outcome = { made: false, missBy: 0.4, touched: null };
  const shot = { angleDeg: 52, power: 0.6 };
  assert.match(nextShot([{ shot, outcome, by: 'user' }]).note, /^Your last shot was 0\.4 m long\. Easing off/);
  assert.match(nextShot([{ shot, outcome, by: 'agent' }]).note, /^Shot 1 landed 0\.4 m long/);
});

test('reacts to the sign of the miss', () => {
  const shot = { angleDeg: 52, power: 0.5 };
  const short = nextShot([{ shot, outcome: { made: false, missBy: -0.8, touched: null } }]);
  const long = nextShot([{ shot, outcome: { made: false, missBy: 0.8, touched: null } }]);
  assert.ok(short.shot.power > shot.power);
  assert.ok(long.shot.power < shot.power);
  assert.match(short.note, /0\.8 m short.*Adding power/);
});
