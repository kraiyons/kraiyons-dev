// Everything that stands still around the guard: the floor, the hoop and the estate
// behind it. Metres, y up, z towards us, with the ball's plane at z = 0.
import { BufferAttribute, BufferGeometry, PlaneGeometry, TorusGeometry } from 'three';
import { BOARD_ABOVE, BOARD_BELOW, BOARD_GAP, RIM_R } from '../../lib/game/physics.ts';
import { bar, box, cast, egg, fuse, loft } from './solids.ts';
import type { P3, Tone } from './solids.ts';

const TAU = Math.PI * 2;
/** The hoop is built for a rim at this height; the post stretches for the rest. */
export const RIM_Y = 3;
type XZ = readonly [x: number, z: number];

/** A painted line on the floor. */
function stripe(points: readonly XZ[], width: number, tone: Tone = 'line', y = 0.006): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  points.forEach(([x, z], i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    // Mitred, so corners keep their width.
    const turn = (p: XZ, q: XZ) => Math.atan2(q[1] - p[1], q[0] - p[0]);
    const [before, after] = [turn(i ? a : [x, z], i ? [x, z] : b), turn(i < points.length - 1 ? [x, z] : a, i < points.length - 1 ? b : [x, z])];
    const half = (after - before) / 2;
    const reach = width / 2 / Math.max(0.5, Math.cos(half));
    const angle = before + half + Math.PI / 2;
    position.push(x + Math.cos(angle) * reach, y, z + Math.sin(angle) * reach, x - Math.cos(angle) * reach, y, z - Math.sin(angle) * reach);
    if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1);
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  shape.setIndex(index);
  return cast(shape, tone);
}

const arc = (cx: number, r: number, from: number, to: number, count = 48): XZ[] =>
  Array.from({ length: count + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / count;
    return [cx + Math.cos(a) * r, Math.sin(a) * r] as const;
  });

/** Half the width of the court, of the key, and of the three-point line. */
const [WIDE, KEY, THREE] = [3.1, 1.05, 2.62];
/** From the middle of the rim. */
const [BASE, FREE] = [0.78, -1.75];

/** Ground that goes on for ever. */
export const ground = (): BufferGeometry =>
  cast(new PlaneGeometry(90, 50).rotateX(-Math.PI / 2).translate(3, -0.01, -21), 'ground');

/** The painted half court. Moves with the hoop. */
export function floor(): BufferGeometry {
  const slab = cast(new PlaneGeometry(16, WIDE * 2 + 2.4).rotateX(-Math.PI / 2).translate(BASE + 0.75 - 8, 0, 0.7), 'court');
  const key = cast(new PlaneGeometry(BASE - FREE, KEY * 2).rotateX(-Math.PI / 2).translate((BASE + FREE) / 2, 0.003, 0), 'trim');
  const bend = Math.asin(THREE / 3.05);
  return fuse([
    slab,
    key,
    stripe([[BASE, -KEY], [FREE, -KEY], [FREE, KEY], [BASE, KEY]], 0.06),
    stripe(arc(FREE, KEY, Math.PI / 2, Math.PI * 1.5), 0.06),
    stripe([[BASE, THREE], ...arc(0, 3.05, Math.PI - bend, Math.PI + bend).filter(([, z]) => Math.abs(z) < THREE), [BASE, -THREE]], 0.06),
    stripe([[-14, -WIDE], [BASE, -WIDE], [BASE, WIDE + 1]], 0.075),
  ]);
}

/** The post, from the floor up to where the arm leaves it. */
export function post(): BufferGeometry {
  const x = BOARD_GAP + 0.42;
  return fuse([
    bar([x, 0, 0], [x, RIM_Y - 0.5, 0], 0.062, 'steel', 14),
    loft([[0, 0.2, 0.24], [0.05, 0.2, 0.24], [0.07, 0.17, 0.21]], 'steel', 5, 32).translate(x, 0, 0),
    // Padding, up to the height of a head.
    loft([[0.1, 0.095, 0.115], [0.13, 0.115, 0.135], [1.42, 0.115, 0.135], [1.45, 0.095, 0.115]], 'trim', 5, 32).translate(x, 0, 0),
  ]);
}

const [LOW, HIGH, HALF] = [-BOARD_BELOW, BOARD_ABOVE, 0.86];
const face = (x: number, half: number, low: number, high: number): P3[] => [[x, low, -half], [x, high, -half], [x, high, half], [x, low, half], [x, low, -half]];
const frame = (points: P3[], radius: number, tone: Tone) => points.slice(1).map((p, i) => bar(points[i], p, radius, tone));

/** Rim, board and arm, around the middle of the rim. */
export function basket(): BufferGeometry {
  const back = BOARD_GAP + 0.035;
  return fuse([
    cast(new TorusGeometry(RIM_R, 0.036, 12, 56).rotateX(Math.PI / 2), 'trim'),
    // Bracket, frame, and the square to aim at.
    ...[-0.1, 0.1].map((z) => bar([RIM_R * 0.97, 0, z], [back, -0.02, z], 0.026, 'trim')),
    box([back - 0.05, -0.1, -0.15], [0.05, 0.16, 0.3], 'trim'),
    ...frame(face(back, HALF, LOW, HIGH), 0.036, 'white'),
    ...frame(face(back - 0.012, 0.3, 0.12, 0.55), 0.019, 'trim'),
    bar([back + 0.04, 0.42, 0], [BOARD_GAP + 0.42, -0.5, 0], 0.055, 'steel', 14),
    bar([back + 0.04, 0.05, 0], [BOARD_GAP + 0.42, -0.62, 0], 0.035, 'steel', 10),
  ]);
}

export const glass = (): BufferGeometry =>
  new PlaneGeometry(HALF * 2, HIGH - LOW).rotateY(-Math.PI / 2).translate(BOARD_GAP + 0.035, (HIGH + LOW) / 2, 0);

/** Hangs from the rim; sways in the vertex shader. */
export function net(): BufferGeometry {
  const COLS = 12;
  const ROWS = [[0, 1], [0.17, 0.86], [0.33, 0.73], [0.48, 0.64], [0.62, 0.61]] as const;
  const knot = (row: number, i: number): P3 => {
    const a = ((i + row / 2) / COLS) * TAU;
    const [drop, r] = ROWS[row];
    return [Math.cos(a) * RIM_R * r, -drop * 0.95, Math.sin(a) * RIM_R * r];
  };
  const strands: BufferGeometry[] = [];
  for (let row = 0; row < ROWS.length - 1; row++) {
    for (let i = 0; i < COLS; i++) {
      strands.push(bar(knot(row, i), knot(row + 1, i), 0.0125, 'white', 5), bar(knot(row, i), knot(row + 1, i - 1), 0.0125, 'white', 5));
    }
  }
  return fuse(strands);
}

/** Left edge, width, height and distance of each block of flats. */
const NEAR = [[-5.4, 3.4, 2.7, 8], [-0.9, 2.7, 1.65, 7.2], [2.9, 1.7, 3.1, 8.4], [5.7, 3.7, 1.95, 7.4], [10.6, 3, 2.9, 8.6]] as const;
const FAR = [[-9, 4, 2.6, 15], [-3.4, 2.2, 3.4, 16], [0.4, 4.4, 1.9, 14.5], [6.6, 2, 3.7, 16.5], [9.8, 5, 2.4, 15], [15.6, 3, 3.6, 16]] as const;

/** Slabs with long corridors, a stair and an open void deck underneath. */
export function estate(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const DECK = 0.42;
  const FLOOR = 0.36;
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [row, body, trim] of [[NEAR, 'near', 'nearTrim'], [FAR, 'far', 'farTrim']] as const) {
    for (const [x, w, h, away] of row) {
      const deep = 1.5;
      const z = -away;
      parts.push(box([x, DECK, z - deep], [w, h - DECK, deep], body), box([x + 0.1, 0, z - deep], [w - 0.2, DECK, 0.5], 'shade'));
      const columns = Math.max(3, Math.round(w * 1.6));
      for (let i = 0; i < columns; i++) parts.push(box([x + ((w - 0.14) * i) / (columns - 1), 0, z - 0.2], [0.14, DECK, 0.18], body));
      // Tank and lift housing on the roof.
      parts.push(box([x + w * 0.16, h, z - 1.1], [w * 0.24, 0.32, 0.8], body), box([x + w * 0.66, h, z - 1], [w * 0.14, 0.2, 0.6], body));
      const stair = x + w * 0.62;
      for (let y = DECK + 0.14; y < h - 0.22; y += FLOOR) {
        // A parapet, and the dark of the corridor above it. Some are still up.
        for (const [from, to] of [[x + 0.08, stair - 0.06], [stair + 0.16, x + w - 0.08]]) {
          parts.push(box([from, y, z], [to - from, 0.13, 0.07], trim));
          const bays = Math.max(1, Math.round((to - from) / 0.34));
          for (let i = 0; i < bays; i++) {
            if (chance() < 0.24) parts.push(box([from + ((to - from) * i) / bays + 0.04, y + 0.14, z - 0.01], [(to - from) / bays - 0.1, 0.13, 0.02], 'lit'));
          }
        }
      }
    }
  }
  // Rain trees along the fence, clipped into balls.
  for (const [x, z, r] of [[-3.6, -5.6, 0.62], [-2.5, -6, 0.46], [1.9, -6, 0.5], [2.75, -5.7, 0.36], [8.3, -5.5, 0.6], [9.5, -5.9, 0.44]] as const) {
    parts.push(bar([x, 0, z], [x, r * 1.3, z], 0.06, 'shade', 6), egg([x, r * 1.75, z], [r, r * 0.86, r], 'nearTrim', 16));
  }
  return fuse(parts);
}
