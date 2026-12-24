// Marker strokes as numbers. Everything on the board, flat or raised, is one or
// more strokes, and both the SVG and the WebGL versions are built from these.
// Pure and deterministic. Units are pixels on the board, y points down.

export type Pt = readonly [x: number, y: number];

/** A point along a drawn stroke: where, how wide, and how far from its start. */
export type Nib = { x: number; y: number; half: number; s: number };
export type Stroke = Nib[];

export type BrushOptions = {
  width: number;
  seed: number;
  /** Sideways drift of the hand, in pixels. */
  wobble?: number;
  /** Distance between points. Defaults to a fraction of the width. */
  step?: number;
  /** Width at the end of the stroke, relative to the start. */
  taper?: number;
};

/** A repeatable random number generator (mulberry32). */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const length = (pts: readonly Pt[]): number => {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) sum += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return sum;
};

/** A smooth curve through every control point (centripetal enough for our use). */
export function smooth(control: readonly Pt[], per = 14): Pt[] {
  if (control.length < 3) return [...control];
  const out: Pt[] = [];
  const at = (i: number) => control[Math.min(control.length - 1, Math.max(0, i))];
  for (let i = 0; i < control.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const mix = (k: 0 | 1) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      out.push([mix(0), mix(1)]);
    }
  }
  out.push(control[control.length - 1]);
  return out;
}

/** The same line with evenly spaced points. Always keeps both ends. */
export function resample(pts: readonly Pt[], step: number): Pt[] {
  const total = length(pts);
  if (pts.length < 2 || total === 0) return [...pts];
  const count = Math.max(1, Math.round(total / step));
  const out: Pt[] = [];
  for (let i = 0; i <= count; i++) out.push(along(pts, i / count));
  return out;
}

/** The point a fraction `t` of the way along a line. */
export function along(pts: readonly Pt[], t: number): Pt {
  let left = length(pts) * Math.min(1, Math.max(0, t));
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const d = Math.hypot(bx - ax, by - ay);
    if (left <= d && d > 0) return [ax + ((bx - ax) * left) / d, ay + ((by - ay) * left) / d];
    left -= d;
  }
  return pts[pts.length - 1];
}

/** The piece of a line between two distances from its start. */
export function slice(pts: readonly Pt[], from: number, to: number): Pt[] {
  const total = length(pts);
  const a = Math.max(0, from);
  const b = Math.min(total, to);
  const out: Pt[] = [along(pts, a / total)];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (s > a + 0.01 && s < b - 0.01) out.push(pts[i]);
  }
  out.push(along(pts, b / total));
  return out;
}

/** Unit normals to a line, pointing to its right-hand side on screen. */
export function normals(pts: readonly Pt[]): Pt[] {
  return pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
  });
}

/** Slow noise between -1 and 1 along a stroke. */
function drift(seed: number, period: number): (s: number) => number {
  const rnd = random(seed);
  const values = Array.from({ length: 64 }, () => rnd() * 2 - 1);
  return (s) => {
    const x = Math.max(0, s / period);
    const i = Math.floor(x);
    const f = x - i;
    const e = f * f * (3 - 2 * f);
    return values[i % 64] * (1 - e) + values[(i + 1) % 64] * e;
  };
}

/** Draw a line by hand: a little off course, and never quite the same width. */
export function brush(pts: readonly Pt[], options: BrushOptions): Stroke {
  const { width, seed, wobble = width * 0.12, taper = 0.82, step = Math.max(1.5, width * 0.45) } = options;
  const line = resample(pts, step);
  const total = length(line) || 1;
  const side = normals(line);
  const off = drift(seed, width * 5 + 12);
  const press = drift(seed + 101, width * 3 + 8);
  let s = 0;
  return line.map(([x, y], i) => {
    if (i) s += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]);
    const t = s / total;
    const d = off(s) * wobble;
    const half = (width / 2) * (1 + press(s) * 0.11) * (1.05 + (taper - 1.05) * t * t);
    return { x: x + side[i][0] * d, y: y + side[i][1] * d, half, s };
  });
}

/** The outline of a stroke with round ends, as one closed polygon. */
export function outline(stroke: Stroke, cap = 5): Pt[] {
  const side = normals(stroke.map((n) => [n.x, n.y] as const));
  const left: Pt[] = [];
  const right: Pt[] = [];
  stroke.forEach((n, i) => {
    right.push([n.x + side[i][0] * n.half, n.y + side[i][1] * n.half]);
    left.push([n.x - side[i][0] * n.half, n.y - side[i][1] * n.half]);
  });
  const end = (i: number, turn: number): Pt[] => {
    const n = stroke[i];
    const from = Math.atan2(side[i][1], side[i][0]) + (turn > 0 ? 0 : Math.PI);
    return Array.from({ length: cap - 1 }, (_, j) => {
      const a = from - (Math.PI * (j + 1)) / cap;
      return [n.x + Math.cos(a) * n.half, n.y + Math.sin(a) * n.half] as const;
    });
  };
  const last = stroke.length - 1;
  return [...right, ...end(last, 1), ...left.reverse(), ...end(0, -1)];
}

/** Cut a line into dashes. The first and last dash always touch the ends. */
export function dashes(pts: readonly Pt[], dash: number, gap: number): Pt[][] {
  const total = length(pts);
  const count = Math.max(1, Math.round((total + gap) / (dash + gap)));
  const unit = (total + gap) / count;
  const on = unit - gap;
  return Array.from({ length: count }, (_, i) => slice(pts, i * unit, i * unit + on));
}

/** Turn a path into a dribble: a zigzag that settles for its last stretch. */
export function dribble(pts: readonly Pt[], amplitude: number, wave: number, runOut = wave): Pt[] {
  const total = length(pts);
  const zig = Math.max(0, total - runOut * 2);
  const half = Math.max(2, Math.round(zig / (wave / 2)));
  const out: Pt[] = [pts[0]];
  const fine = resample(pts, Math.max(1, total / 400));
  const side = normals(fine);
  const put = (s: number, d: number) => {
    const i = Math.min(fine.length - 1, Math.round((s / total) * (fine.length - 1)));
    out.push([fine[i][0] + side[i][0] * d, fine[i][1] + side[i][1] * d]);
  };
  put(runOut * 0.8, 0);
  for (let i = 0; i < half; i++) put(runOut + ((i + 0.5) / half) * zig, i % 2 ? amplitude : -amplitude);
  put(total - runOut * 0.8, 0);
  out.push(pts[pts.length - 1]);
  // Round the corners a touch: a marker does not turn on a point.
  return out.flatMap((p, i): Pt[] => {
    if (i === 0 || i === out.length - 1) return [p];
    const [a, b] = [out[i - 1], out[i + 1]];
    const r = 0.13;
    const q: Pt = [p[0] + (a[0] - p[0]) * r, p[1] + (a[1] - p[1]) * r];
    const w: Pt = [p[0] + (b[0] - p[0]) * r, p[1] + (b[1] - p[1]) * r];
    return [q, [(q[0] + w[0] + p[0] * 2) / 4, (q[1] + w[1] + p[1] * 2) / 4], w];
  });
}

/** Direction of travel at the end of a line, in radians. */
export function heading(pts: readonly Pt[], back = 12): number {
  const end = pts[pts.length - 1];
  const from = along(pts, 1 - back / Math.max(back, length(pts)));
  return Math.atan2(end[1] - from[1], end[0] - from[0]);
}

/** The two barbs of an arrowhead, each drawn in from its outer end. */
export function arrowhead(tip: Pt, angle: number, size: number): Pt[][] {
  const barb = (turn: number): Pt[] => {
    const a = angle + Math.PI - turn;
    const bow = angle + Math.PI - turn * 0.82;
    return [
      [tip[0] + Math.cos(a) * size, tip[1] + Math.sin(a) * size],
      [tip[0] + Math.cos(bow) * size * 0.5, tip[1] + Math.sin(bow) * size * 0.5],
      tip,
    ];
  };
  return [barb(0.6), barb(-0.55)];
}

/** The bar that ends a screen, square to the line. */
export function crossbar(tip: Pt, angle: number, size: number): Pt[] {
  const [x, y] = [Math.cos(angle + Math.PI / 2), Math.sin(angle + Math.PI / 2)];
  return [
    [tip[0] - (x * size) / 2, tip[1] - (y * size) / 2],
    [tip[0] + (x * size) / 2, tip[1] + (y * size) / 2],
  ];
}

export function arc(cx: number, cy: number, r: number, from: number, to: number, ry = r): Pt[] {
  const count = Math.max(6, Math.ceil(Math.abs(to - from) / 0.07));
  return Array.from({ length: count + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / count;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry] as const;
  });
}

export type Mesh = {
  position: Float32Array;
  normal: Float32Array;
  /** Distance from the start of the drawing, signed distance across, half width. */
  ink: Float32Array;
  index: Uint32Array;
  /** Total length to draw, for all strokes one after the other. */
  length: number;
};

/** Cross-section of raised ink: across (-1 to 1) and up (0 to 1). */
const PROFILE: readonly Pt[] = [
  [-1, 0], [-0.97, 0.5], [-0.8, 0.88], [-0.45, 1], [0.45, 1], [0.8, 0.88], [0.97, 0.5], [1, 0],
];

/** Raise strokes off the board into one mesh. `height` of 0 leaves them flat. */
export function raise(strokes: readonly Stroke[], height: number, lift = 0): Mesh {
  const profile: readonly Pt[] = height > 0 ? PROFILE : [[-1, 0], [1, 0]];
  const ring = profile.length;
  const position: number[] = [];
  const normal: number[] = [];
  const ink: number[] = [];
  const index: number[] = [];
  let start = 0;

  for (const drawn of strokes) {
    const stroke = rounded(drawn);
    const side = normals(stroke.map((n) => [n.x, n.y] as const));
    const base = position.length / 3;
    const total = drawn[drawn.length - 1].s;
    stroke.forEach((n, i) => {
      const full = n.half / n.cap || 0;
      const rise = height * Math.min(1, 0.25 + 0.75 * n.cap);
      // Later ink lies over earlier ink where a stroke crosses itself.
      const over = lift + (height * 0.12 * (start + n.s)) / (start + total + 1);
      profile.forEach(([v, up], j) => {
        position.push(n.x + side[i][0] * v * n.half, n.y + side[i][1] * v * n.half, up * rise + over);
        const a = profile[Math.max(0, j - 1)];
        const b = profile[Math.min(ring - 1, j + 1)];
        let nv = -(b[1] - a[1]) * height;
        let nu = (b[0] - a[0]) * Math.max(n.half, 0.01);
        const d = Math.hypot(nv, nu) || 1;
        nv /= d;
        nu /= d;
        normal.push(side[i][0] * nv, side[i][1] * nv, nu);
        ink.push(start + n.s, v * n.half, full);
      });
    });
    for (let i = 0; i < stroke.length - 1; i++) {
      for (let j = 0; j < ring - 1; j++) {
        const a = base + i * ring + j;
        // Counter-clockwise seen from above, with y pointing down.
        index.push(a, a + ring, a + 1, a + 1, a + ring, a + ring + 1);
      }
    }
    start += total;
  }
  return {
    position: new Float32Array(position),
    normal: new Float32Array(normal),
    ink: new Float32Array(ink),
    index: new Uint32Array(index),
    length: start,
  };
}

/** Add round ends, by narrowing a few extra points past each end. */
function rounded(stroke: Stroke): (Nib & { cap: number })[] {
  const STEPS = [1, 0.92, 0.7, 0.38];
  const last = stroke.length - 1;
  if (last < 1) return stroke.map((n) => ({ ...n, cap: 1 }));
  const beyond = (i: number, from: number, k: number): Nib & { cap: number } => {
    const n = stroke[i];
    const p = stroke[from];
    const d = Math.hypot(n.x - p.x, n.y - p.y) || 1;
    const cap = Math.max(0.05, Math.sqrt(1 - k * k));
    return {
      x: n.x + ((n.x - p.x) / d) * n.half * k,
      y: n.y + ((n.y - p.y) / d) * n.half * k,
      half: n.half * cap,
      s: n.s,
      cap,
    };
  };
  return [
    ...STEPS.map((k) => beyond(0, 1, k)),
    ...stroke.map((n) => ({ ...n, cap: 1 })),
    ...[...STEPS].reverse().map((k) => beyond(last, last - 1, k)),
  ];
}

/** Join meshes that share a drawing order, so they can go out in one call. */
export function join(meshes: readonly Mesh[]): Mesh {
  const size = (key: 'position' | 'normal' | 'ink') => meshes.reduce((n, m) => n + m[key].length, 0);
  const out: Mesh = {
    position: new Float32Array(size('position')),
    normal: new Float32Array(size('normal')),
    ink: new Float32Array(size('ink')),
    index: new Uint32Array(meshes.reduce((n, m) => n + m.index.length, 0)),
    length: 0,
  };
  let v = 0;
  let k = 0;
  for (const m of meshes) {
    out.position.set(m.position, v * 3);
    out.normal.set(m.normal, v * 3);
    out.ink.set(m.ink, v * 3);
    for (let i = 0; i < m.index.length; i++) out.index[k + i] = m.index[i] + v;
    v += m.position.length / 3;
    k += m.index.length;
    out.length = Math.max(out.length, m.length);
  }
  return out;
}
