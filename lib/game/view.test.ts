import assert from 'node:assert/strict';
import { test } from 'node:test';

import { frustum, makeCamera } from './view.ts';

/** The pixel a point lands on, the way a graphics card works it out. */
function pixel(cam: ReturnType<typeof makeCamera>, eye: { x: number; y: number; z: number }, x: number, y: number, z = 0) {
  const near = 0.5;
  const f = frustum(cam, eye, near);
  const k = near / (eye.z - z);
  const [u, v] = [(x - eye.x) * k, (y - eye.y) * k];
  return { x: ((u - f.left) / (f.right - f.left)) * cam.w, y: ((f.top - v) / (f.top - f.bottom)) * cam.h };
}

test('the plane of the ball stays on the same pixels wherever the eye is', () => {
  for (const [w, h] of [[334, 282], [529, 396], [300, 700]]) {
    const cam = makeCamera(w, h);
    for (const eye of [{ x: 1, y: 4.5, z: 9 }, { x: 2.4, y: 3.9, z: 9 }, { x: -3, y: 9, z: 5 }]) {
      for (const [x, y] of [[0, 2.15], [4.8, 3.05], [6.5, 0], [-0.8, 4.6]]) {
        const at = pixel(cam, eye, x, y);
        assert.ok(Math.abs(at.x - cam.x(x)) < 1e-6 && Math.abs(at.y - cam.y(y)) < 1e-6);
      }
    }
  }
});

test('what is behind that plane moves with the eye, and the floor rises with distance', () => {
  const cam = makeCamera(529, 396);
  const eye = { x: 1, y: 4.5, z: 9 };
  assert.ok(pixel(cam, { ...eye, x: 2 }, 3, 1, -5).x > pixel(cam, eye, 3, 1, -5).x);
  assert.ok(pixel(cam, eye, 1, 0, -4).y < cam.y(0));
  assert.ok(pixel(cam, eye, 1, 0, 1).y > cam.y(0));
});
