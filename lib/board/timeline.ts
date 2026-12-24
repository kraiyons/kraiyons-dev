// From how far the page is scrolled to where everything on the board is.
import { along, length } from './geometry.ts';
import type { BallKey, Placed, Scene } from './play.ts';

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const ease = (t: number): number => t * t * (3 - 2 * t);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Where a scene's box is on the page, in page pixels, and its scale. */
export type Box = { left: number; top: number; scale: number };
/** Scroll positions at which a scene starts, has played out, and lets go. */
export type Mark = { from: number; to: number; until: number };

/** Of the way from one scene to the next: hold the last picture, move across, play. */
const HOLD = 0.2;
const MOVE = 0.34;

/** Plan the page: each scene has played out when its pivot reaches mid-screen, in order. */
export function plan(all: readonly Scene[], boxes: readonly Box[], screen: number, page: number): Mark[] {
  const last = Math.max(0, page - screen);
  const marks: Mark[] = [{ from: 0, to: Math.min(last, screen * 0.3), until: Math.min(last, screen * 0.3) }];
  for (let i = 1; i < all.length; i++) {
    const before = marks[i - 1];
    // Never out of order, however short the page or tall the screen.
    const to = Math.min(last, Math.max(before.to, boxes[i].top + all[i].lens.pivot[1] * boxes[i].scale - screen / 2));
    const gap = to - before.to;
    if (i > 1) before.until = before.to + gap * HOLD;
    marks.push({ from: before.until + gap * MOVE, to, until: to });
  }
  marks[marks.length - 1].until = last;
  return marks;
}

/** In scene `i` at `p`, or, when `t` > 0, that far along the way to the next one. */
export type Moment = { i: number; p: number; t: number };

export function momentAt(scroll: number, marks: readonly Mark[]): Moment {
  let i = 0;
  while (i < marks.length - 1 && scroll >= marks[i + 1].from) i++;
  const { from, to, until } = marks[i];
  if (scroll > until && i < marks.length - 1) return { i, p: 1, t: clamp((scroll - until) / Math.max(1, marks[i + 1].from - until)) };
  return { i, p: to > from ? clamp((scroll - from) / (to - from)) : 1, t: 0 };
}

/** How much of a route is drawn at `p`. */
export const drawnAt = ([from, to]: readonly [number, number], p: number): number => ease(clamp((p - from) / (to - from)));

export type Spot = { x: number; y: number; z: number };

/** A piece at moment `p` of its scene. */
export function pieceAt(scene: Scene, piece: Placed, p: number): Spot {
  const { run } = piece;
  if (!run) return piece;
  const t = ease(clamp((p - run.start) / (run.end - run.start)));
  if (t <= 0) return piece;
  return follow(scene, piece, run.route, mix(run.from, run.to, t));
}

/** A piece part of the way along a route, stepping on to it from where it stands. */
export function follow(scene: Scene, piece: Placed, id: string, t: number): Spot {
  const way = scene.routes.find((r) => r.id === id);
  if (!way) return piece;
  const [x, y] = along(way.path, t);
  const on = ease(clamp((t * length(way.path)) / Math.max(1, piece.size * 0.6)));
  return { x: mix(piece.x, x, on), y: mix(piece.y, y, on), z: piece.z };
}

/** The ball at moment `p`. It rests on the board at `ballRadius`. */
export function ballAt(scene: Scene, p: number): Spot {
  const keys = scene.ball;
  let next = keys.findIndex((k) => k.p >= p);
  if (next < 0) next = keys.length - 1;
  const b = keys[next];
  if (next === 0 || p >= b.p) return spotOf(scene, b, p);
  const a = keys[next - 1];
  const t = (p - a.p) / (b.p - a.p);
  const from = spotOf(scene, a, p);
  const to = spotOf(scene, b, p);
  const hop = (b.arc ?? 0) * 4 * t * (1 - t);
  if (b.along) {
    const way = scene.routes.find((r) => r.id === b.along);
    if (way) {
      const [x, y] = along(way.path, ease(t));
      const off = 1 - clamp(t * 6);
      return { x: mix(x, from.x, off), y: mix(y, from.y, off), z: mix(from.z, to.z, t) + hop };
    }
  }
  const e = b.with && a.with ? t : ease(t);
  const bob = b.bounce ? Math.abs(Math.cos(Math.PI * b.bounce * t)) : 1;
  const floor = scene.ballRadius;
  return {
    x: mix(from.x, to.x, e),
    y: mix(from.y, to.y, e),
    z: floor + (mix(from.z, to.z, e) + hop - floor) * bob + (b.bounce ? scene.ballRadius * 1.6 * bob : 0) * Math.sin(Math.PI * Math.min(1, t * 6) * 0.5) * (t > 0.92 ? (1 - t) / 0.08 : 1),
  };
}

function spotOf(scene: Scene, key: BallKey, p: number): Spot {
  if (key.at) return { x: key.at[0], y: key.at[1], z: key.at[2] };
  if (key.along) {
    const way = scene.routes.find((r) => r.id === key.along);
    const [x, y] = way ? along(way.path, 1) : [0, 0];
    return { x, y, z: key.z ?? scene.ballRadius };
  }
  const piece = scene.pieces.find((q) => q.id === key.with);
  if (!piece) return { x: 0, y: 0, z: scene.ballRadius };
  const at = pieceAt(scene, piece, p);
  const [dx, dy] = key.off ?? [0, 0];
  return { x: at.x + dx * piece.size, y: at.y + dy * piece.size, z: key.z ?? at.z };
}
