import assert from 'node:assert/strict';
import { test } from 'node:test';

import { eyeFor, project, unproject } from './camera.ts';
import type { Lens } from './camera.ts';
import { along, arc, brush, dashes, dribble, heading, join, length, outline, raise, resample, slice } from './geometry.ts';
import type { Pt } from './geometry.ts';
import { UNIT, mark, route } from './marks.ts';
import { PIECES, markOf, scenes, seedOf } from './play.ts';
import type { Scene, Shape } from './play.ts';
import { ghosts, still } from './still.ts';
import { ballAt, momentAt, pieceAt, plan } from './timeline.ts';

const near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);
const bend: Pt[] = [[0, 0], [100, 0], [100, 50]];
const SHAPES: Shape[] = ['wide', 'narrow'];

test('resample spaces points evenly and keeps both ends', () => {
  const line = resample(arc(0, 0, 100, 0, Math.PI), 10);
  assert.deepEqual(line[0], [100, 0]);
  near(line.at(-1)![0], -100, 1e-9);
  const gaps = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  near(Math.max(...gaps), Math.min(...gaps), 0.2);
});

test('along and slice measure from the start of the line', () => {
  assert.equal(length(bend), 150);
  assert.deepEqual(along(bend, 0.5), [75, 0]);
  assert.deepEqual(along(bend, 2), [100, 50]);
  near(length(slice(bend, 30, 120)), 90);
  assert.deepEqual(slice(bend, 30, 120)[1], [100, 0]);
});

test('dashes start and end with the line and leave gaps', () => {
  const parts = dashes(bend, 20, 10);
  assert.deepEqual(parts[0][0], [0, 0]);
  assert.deepEqual(parts.at(-1)!.at(-1), [100, 50]);
  assert.ok(parts.length > 3);
  const inked = parts.reduce((n, p) => n + length(p), 0);
  assert.ok(inked < 120 && inked > 80);
});

test('a dribble zigzags to both sides but keeps its ends', () => {
  const line = dribble([[0, 0], [400, 0]], 20, 80);
  assert.deepEqual(line[0], [0, 0]);
  assert.deepEqual(line.at(-1), [400, 0]);
  assert.ok(Math.max(...line.map((p) => p[1])) > 12);
  assert.ok(Math.min(...line.map((p) => p[1])) < -12);
  near(heading(line), 0, 0.2);
});

test('the hand is unsteady, and unsteady the same way every time', () => {
  const pen = { width: 10, seed: 4 };
  const a = brush([[0, 0], [300, 0]], pen);
  assert.deepEqual(a, brush([[0, 0], [300, 0]], pen));
  assert.notDeepEqual(a, brush([[0, 0], [300, 0]], { ...pen, seed: 5 }));
  assert.ok(new Set(a.map((n) => n.half.toFixed(3))).size > 5);
  assert.ok(a.every((n) => Math.abs(n.y) < 3 && n.half > 3 && n.half < 7));
});

test('an outline goes all the way round the stroke', () => {
  const pts = outline(brush([[0, 0], [100, 0]], { width: 10, seed: 1, wobble: 0 }));
  const area = Math.abs(pts.reduce((n, [x, y], i) => {
    const [u, v] = pts[(i + 1) % pts.length];
    return n + (x * v - u * y) / 2;
  }, 0));
  // A bar of 100 by about 10, and two round ends.
  assert.ok(area > 900 && area < 1250, `${area}`);
  assert.ok(Math.min(...pts.map((p) => p[0])) < -3 && Math.max(...pts.map((p) => p[0])) > 103);
});

test('raised meshes are finite, closed over their own points and face up on top', () => {
  for (const id of PIECES) {
    const m = raise(mark(markOf(id), UNIT, seedOf(id)), 10);
    const count = m.position.length / 3;
    assert.ok(m.position.every(Number.isFinite) && m.normal.every(Number.isFinite) && m.ink.every(Number.isFinite));
    assert.ok(m.index.every((i) => i < count));
    assert.ok(m.length > 0);
    for (let i = 0; i < count; i++) assert.ok(m.normal[i * 3 + 2] > -1e-6);
  }
  const one = raise(mark('x', 100, 1), 10);
  const two = join([one, one]);
  assert.equal(two.index.length, one.index.length * 2);
  assert.equal(Math.max(...two.index), (one.position.length / 3) * 2 - 1);
});

test('no two marks of a kind are drawn alike, and all fit their size', () => {
  assert.notDeepEqual(mark('o', 100, 1), mark('o', 100, 2));
  for (const id of PIECES) {
    for (const [x, y] of mark(markOf(id), 100, seedOf(id)).flatMap((s) => outline(s))) assert.ok(Math.hypot(x, y) < 72, `${id} ${x} ${y}`);
  }
});

test('routes follow coaching notation', () => {
  const pts: Pt[] = [[0, 0], [150, 20], [300, 0]];
  assert.equal(route('cut', pts, 10, 1).strokes.length, 3, 'a line and an arrowhead');
  assert.equal(route('screen', pts, 10, 1).strokes.length, 2, 'a line and a bar');
  assert.ok(route('pass', pts, 10, 1).strokes.length > 5, 'dashes and an arrowhead');
  assert.ok(length(route('dribble', pts, 10, 1).path) > length(route('cut', pts, 10, 1).path) * 1.1, 'a zigzag');
});

test('at no tilt the board is the page, and unproject undoes project', () => {
  const flat: Lens = { view: { pitch: 0, yaw: 0, roll: 0 }, pivot: [700, 400], eye: eyeFor(900) };
  assert.deepEqual(project([123, 456, 0], flat), { x: 123, y: 456, k: 1 });
  const lens: Lens = { ...flat, view: { pitch: 52, yaw: 6, roll: -9 } };
  for (const [x, y, z] of [[100, 90, 0], [1300, 700, 80], [700, 400, 200]] as const) {
    const at = project([x, y, z], lens);
    const back = unproject([at.x, at.y], z, lens);
    near(back[0], x, 1e-6);
    near(back[1], y, 1e-6);
  }
  assert.ok(project([700, 0, 0], lens).k < project([700, 800, 0], lens).k, 'the top of the board is further away');
  assert.ok(project([700, 400, 100], lens).y < 400, 'up off the board is up the screen');
});

for (const shape of SHAPES) {
  test(`the ${shape} play is complete`, () => {
    const all = scenes(shape);
    assert.deepEqual(all.map((s) => s.id), ['hero', 'about', 'services', 'work', 'next', 'contact']);
    for (const s of all) {
      const has = (id: string) => s.routes.some((r) => r.id === id);
      assert.ok(s.pieces.some((p) => p.id === '13'), `13 is in ${s.id}`);
      assert.equal(new Set(s.pieces.map((p) => p.id)).size, s.pieces.length);
      for (const p of s.pieces) if (p.run) assert.ok(has(p.run.route), p.run.route);
      for (const id of Object.values(s.exits)) assert.ok(has(id));
      for (const k of s.ball) {
        assert.ok(k.at || k.along ? !k.along || has(k.along) : s.pieces.some((p) => p.id === k.with));
      }
      for (let p = 0; p <= 1; p += 0.05) {
        for (const v of Object.values(ballAt(s, p)).filter((q) => typeof q === 'number')) assert.ok(Number.isFinite(v));
        for (const piece of s.pieces) assert.ok(Number.isFinite(pieceAt(s, piece, p).x));
      }
    }
    assert.ok(all.at(-1)!.pieces.some((p) => p.id === 'you'), 'the last pass has someone to go to');
  });

  test(`the ball never jumps within a ${shape} scene`, () => {
    for (const s of scenes(shape)) {
      let last = ballAt(s, 0);
      for (let p = 0.005; p <= 1; p += 0.005) {
        const at = ballAt(s, p);
        const step = Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z);
        assert.ok(step < s.box.w * 0.08, `${s.id} at ${p.toFixed(3)}: ${step.toFixed(1)}`);
        last = at;
      }
    }
  });

  test(`the ${shape} still version is sound markup`, () => {
    for (const s of scenes(shape)) {
      const svg = still(s);
      assert.ok(!/NaN|undefined|Infinity/.test(svg), s.id);
      assert.equal(svg, still(s));
      assert.equal(svg.match(/<g[ >]/g)!.length, svg.match(/<\/g>/g)!.length);
    }
  });
}

test('wiped plays are sound markup too', () => assert.ok(!/NaN|undefined/.test(ghosts())));

const stacked = (all: readonly Scene[], gap: number) => all.map((_, i) => ({ left: 0, top: i * gap, scale: 1 }));

test('scenes play in order on long pages, short pages and tall screens', () => {
  const all = scenes('wide');
  for (const [gap, screen] of [[950, 900], [950, 2400], [120, 900], [500, 700]]) {
    const page = gap * 6 + 300;
    const marks = plan(all, stacked(all, gap), screen, page);
    let before = 0;
    for (const m of marks) {
      assert.ok(m.from >= before - 1e-6 && m.to >= m.from && m.until >= m.to, JSON.stringify(marks));
      before = m.until;
    }
    assert.ok(before <= Math.max(0, page - screen) + 1e-6, 'the last scene can be reached');
    const end = momentAt(Math.max(0, page - screen), marks);
    assert.deepEqual([end.i, end.p, end.t], [5, 1, 0]);
  }
});

test('scrolling runs the play forwards without skipping', () => {
  const all = scenes('wide');
  const marks = plan(all, stacked(all, 950), 900, 6000);
  assert.deepEqual(momentAt(0, marks), { i: 0, p: 0, t: 0 });
  let last = 0;
  for (let y = 0; y <= 5100; y += 5) {
    const { i, p, t } = momentAt(y, marks);
    const at = i * 2 + p + t;
    assert.ok(at >= last - 1e-9 && at - last < 0.2, `${y}: ${last} to ${at}`);
    last = at;
  }
  assert.equal(last, 11);
});
