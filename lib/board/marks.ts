// The marks a coach puts on a board: X, O, the number 13, and the four lines.
import {
  arc, arrowhead, brush, crossbar, dashes, dribble, heading, length, random, slice, smooth,
} from './geometry.ts';
import type { Pt, Stroke } from './geometry.ts';

export type Mark = 'o' | 'x' | 'you' | 'thirteen';
export type RouteKind = 'cut' | 'pass' | 'dribble' | 'screen';

/** How thick the ink stands, as a fraction of the mark's size. */
export const THICK = 0.1;
/** Both versions draw marks at this size, then scale them. */
export const UNIT = 100;

const TAU = Math.PI * 2;

/** A mark of the given size, centred on 0, 0. No two seeds come out alike. */
export function mark(kind: Mark, size: number, seed: number): Stroke[] {
  const rnd = random(seed * 977 + 13);
  const jig = (amount: number) => (rnd() * 2 - 1) * amount;
  const scale = (pts: readonly Pt[]): Pt[] => pts.map(([x, y]) => [x * size, y * size]);
  const draw = (pts: readonly Pt[], width: number, taper = 0.84) =>
    brush(scale(pts), { width: width * size, seed: seed * 31 + Math.round(width * 1000), taper, wobble: size * 0.008 });

  if (kind === 'x') {
    const [a, b, c, d] = [jig(0.03), jig(0.03), jig(0.03), jig(0.03)];
    return [
      draw(smooth([[-0.38 + a, -0.42 + b], [-0.03 + c, -0.03], [0.39 + d, 0.41 + a]]), 0.19, 0.78),
      draw(smooth([[0.4 + b, -0.4 + c], [0.05, 0.0 + d], [-0.4 + c, 0.42 + b]]), 0.185, 0.72),
    ];
  }

  // One turn and a bit: the pen passes its start, slightly inside it.
  const begin = -Math.PI * 0.62 + jig(0.25);
  const sweep = -TAU * (1.07 + rnd() * 0.03);
  const squash = 0.95 + jig(0.03);
  const ring: Pt[] = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const a = begin + sweep * t;
    const r = 0.425 + 0.012 * Math.sin(a * 2 + seed) - 0.045 * Math.max(0, (t - 0.84) / 0.16) + 0.015 * (1 - t);
    return [Math.cos(a) * r, Math.sin(a) * r * squash];
  });

  if (kind === 'you') {
    // Not there yet: an open spot, dashed.
    return dashes(scale(ring.slice(0, 39)), size * 0.2, size * 0.13).map((line, i) =>
      brush(line, { width: size * 0.115, seed: seed + i, taper: 0.9, wobble: 0, step: size * 0.05 }),
    ).concat(YOU.map((line, i) => brush(scale(line), { width: size * 0.062, seed: seed + 40 + i, wobble: 0, step: size * 0.035 })));
  }
  const o = draw(ring, kind === 'thirteen' ? 0.13 : 0.15);
  if (kind === 'o') return [o];
  return [
    o,
    ...THIRTEEN.map((line, i) => brush(scale(line), { width: size * 0.078, seed: seed + 60 + i, wobble: 0, step: size * 0.045 })),
  ];
}

const THIRTEEN: Pt[][] = [
  smooth([[-0.2, -0.11], [-0.14, -0.16], [-0.105, -0.2], [-0.1, -0.05], [-0.11, 0.19]], 5),
  smooth([[0.015, -0.16], [0.09, -0.2], [0.165, -0.145], [0.13, -0.05], [0.06, -0.015], [0.15, 0.01], [0.19, 0.095], [0.12, 0.185], [0.005, 0.165]], 5),
];

const YOU: Pt[][] = [
  smooth([[-0.27, -0.14], [-0.225, -0.06], [-0.175, -0.01]], 5),
  smooth([[-0.1, -0.15], [-0.16, -0.02], [-0.225, 0.14]], 5),
  smooth([[0.02, -0.035], [-0.045, -0.01], [-0.06, 0.06], [-0.01, 0.11], [0.05, 0.06], [0.045, -0.01], [0.015, -0.035]], 5),
  smooth([[0.115, -0.035], [0.105, 0.05], [0.14, 0.105], [0.2, 0.07], [0.225, -0.03]], 5),
  smooth([[0.228, -0.035], [0.225, 0.04], [0.25, 0.105]], 5),
];

export type Line = { strokes: Stroke[]; path: Pt[] };

/** Draw a route through the given points. `path` is the line the player or ball follows. */
export function route(kind: RouteKind, points: readonly Pt[], width: number, seed: number, wave = 78, amplitude = 24): Line {
  const base = smooth(points, 18);
  const head = width * 4.4;
  const line = kind === 'dribble' ? dribble(base, amplitude, wave, wave * 0.55) : base;
  const angle = heading(line, head * 0.7);
  const tip = line[line.length - 1];
  const pen = (pts: readonly Pt[], i: number, w = width) => brush(pts, { width: w, seed: seed * 17 + i, taper: 0.9, step: Math.max(4, width * 0.8) });

  if (kind === 'pass') {
    const parts = dashes(slice(line, 0, length(line) - width * 0.4), width * 4.2, width * 2.9);
    return { path: line, strokes: [...parts.map((p, i) => pen(p, i)), ...arrowhead(tip, angle, head).map((p, i) => pen(p, 90 + i))] };
  }
  if (kind === 'screen') return { path: line, strokes: [pen(line, 0), pen(crossbar(tip, angle, width * 9), 1, width * 1.2)] };
  return { path: line, strokes: [pen(line, 0), ...arrowhead(tip, angle, head).map((p, i) => pen(p, 90 + i))] };
}

/** Straight-edged court paint: no wobble, no pen pressure. */
export function paint(pts: readonly Pt[], width: number): Stroke {
  let s = 0;
  return pts.map(([x, y], i) => {
    if (i) s += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    return { x, y, half: width / 2, s };
  });
}

export const circle = (cx: number, cy: number, r: number, from = 0, to = TAU): Pt[] => arc(cx, cy, r, from, to);

export type Hoop = {
  x: number;
  y: number;
  /** Rim height and radius. */
  z: number;
  r: number;
};

/** The hoop as lines in space, for the SVG to project and WebGL to give body to. */
export function hoopLines({ x, y, z, r }: Hoop) {
  type P = readonly [number, number, number];
  const back = y - r * 1.45;
  const [w, low, high] = [r * 2.05, z - r * 0.35, z + r * 2.35];
  const loop = (radius: number, height: number, turn = 0, count = 28): P[] =>
    Array.from({ length: count + 1 }, (_, i) => {
      const a = ((i + turn) / count) * TAU;
      return [x + Math.cos(a) * radius, y + Math.sin(a) * radius, height] as const;
    });
  const COLS = 10;
  const ROWS = [1, 0.8, 0.64, 0.55, 0.56];
  const knot = (row: number, i: number): P => {
    const a = ((i + row / 2) / COLS) * TAU;
    return [x + Math.cos(a) * r * ROWS[row], y + Math.sin(a) * r * ROWS[row], z - row * r * 0.4];
  };
  const net: [P, P][] = [];
  for (let row = 0; row < ROWS.length - 1; row++) {
    for (let i = 0; i < COLS; i++) net.push([knot(row, i), knot(row + 1, i)], [knot(row, i), knot(row + 1, i - 1)]);
  }
  const box = (hw: number, lo: number, hi: number): P[] => [
    [x - hw, back, lo], [x + hw, back, lo], [x + hw, back, hi], [x - hw, back, hi], [x - hw, back, lo],
  ];
  return {
    rim: loop(r, z),
    net,
    board: box(w, low, high),
    target: box(r * 0.72, z + r * 0.2, z + r * 1.25),
    neck: [[x, back, z], [x, y - r, z]] as P[],
    pole: [[x, back - r * 2.1, 0], [x, back - r * 2.1, z * 0.62], [x, back - r * 0.1, z + r * 0.5]] as P[],
  };
}
