import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assist, BALL_R, BOARD_ABOVE, BOARD_BELOW, BOARD_GAP, DT, HOOP_RANGE, MAX_ANGLE, MIN_ANGLE,
  RIM_R, RIM_TUBE, launch, nextHoop, simulate, step,
} from './physics.ts';
import type { Ball, Hoop, Shot } from './physics.ts';

const hoop: Hoop = { x: 5, y: 3 };
const at = (power: number, angleDeg = 52): Shot => ({ angleDeg, power });
const powers = Array.from({ length: 401 }, (_, i) => i / 400);

test('some shots go in and some miss', () => {
  const results = powers.map((p) => simulate(at(p), hoop));
  assert.ok(results.some((r) => r.made));
  assert.ok(results.some((r) => !r.made));
});

test('missBy is negative when short, positive when long, null below the rim', () => {
  assert.ok((simulate(at(0.45), hoop).missBy as number) < -0.3);
  assert.ok((simulate(at(0.8), hoop).missBy as number) > 0.3);
  assert.equal(simulate(at(0.05), hoop).missBy, null);
});

test('a shot off the board still reads as long', () => {
  const boardShots = powers.map((p) => simulate(at(p), hoop)).filter((r) => r.touched === 'board' && !r.made);
  assert.ok(boardShots.length > 0);
  for (const r of boardShots) assert.ok((r.missBy as number) > 0);
});

test('the ball never passes through the rim or the board', () => {
  const boardX = hoop.x + BOARD_GAP;
  const check = (before: Ball, after: Ball) => {
    for (const rimX of [hoop.x - RIM_R, hoop.x + RIM_R]) {
      assert.ok(Math.hypot(after.x - rimX, after.y - hoop.y) > BALL_R + RIM_TUBE - 0.02, 'inside rim');
    }
    if (after.y > hoop.y - BOARD_BELOW && after.y < hoop.y + BOARD_ABOVE) {
      assert.ok(!(before.x < boardX && after.x >= boardX), 'crossed the board');
    }
  };
  for (let angle = MIN_ANGLE; angle <= MAX_ANGLE; angle += 5) {
    for (let p = 0; p <= 1; p += 0.01) {
      let b = launch(at(p, angle));
      while (!b.done && !b.made) {
        const next = step(b, hoop, DT);
        if (!next.made) check(b, next);
        b = next;
      }
    }
  }
});

test('the same shot gives the same result', () => {
  for (const p of [0.3, 0.55, 0.62, 0.9]) assert.deepEqual(simulate(at(p), hoop), simulate(at(p), hoop));
});

test('step does not change the ball it is given', () => {
  const b = launch(at(0.5));
  const copy = { ...b };
  step(b, hoop);
  assert.deepEqual(b, copy);
});

test('the helping hand widens the range of pulls that score', () => {
  const plain = powers.filter((p) => simulate(at(p), hoop).made).length;
  const helped = powers.filter((p) => simulate(assist(at(p), hoop), hoop).made).length;
  assert.ok(helped > plain * 1.1, `${plain} -> ${helped}`);
  for (const p of powers) {
    if (simulate(at(p), hoop).made) assert.ok(simulate(assist(at(p), hoop), hoop).made);
  }
});

test('a new hoop is in range and has moved', () => {
  let h = hoop;
  for (let i = 0; i < 200; i++) {
    const n = nextHoop(h);
    assert.ok(n.x >= HOOP_RANGE.minX && n.x <= HOOP_RANGE.maxX);
    assert.ok(n.y >= HOOP_RANGE.minY && n.y <= HOOP_RANGE.maxY);
    assert.ok(Math.abs(n.x - h.x) > 0.6);
    h = n;
  }
});
