// The one camera both versions of the board use. At no tilt a pixel on the board
// is a pixel on the page, so what is drawn lines up with the text around it.
import type { Pt } from './geometry.ts';

/** Degrees. `pitch` leans the far end of the board away, `roll` turns the view. */
export type View = { pitch: number; yaw: number; roll: number };
export type Vec = readonly [x: number, y: number, z: number];
export type Lens = {
  view: View;
  /** Point on the board that stays put: the middle of the screen. */
  pivot: Pt;
  /** Distance from the eye to the pivot. */
  eye: number;
};

export const FIELD = 35;
const RAD = Math.PI / 180;

export const eyeFor = (screenHeight: number): number => screenHeight / 2 / Math.tan((FIELD / 2) * RAD);

/** Rows of the rotation matrix: yaw, then pitch, then roll. y is down, z is up off the board. */
export function rotation({ pitch, yaw, roll }: View): [Vec, Vec, Vec] {
  const [cp, sp] = [Math.cos(pitch * RAD), Math.sin(pitch * RAD)];
  const [cy, sy] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD)];
  const [cr, sr] = [Math.cos(roll * RAD), Math.sin(roll * RAD)];
  // After yaw: x' = cy x + sy z, z' = -sy x + cy z.
  // After pitch: y'' = cp y - sp z', z'' = sp y + cp z'.
  const x: Vec = [cy, 0, sy];
  const y: Vec = [sp * sy, cp, -sp * cy];
  const z: Vec = [-cp * sy, sp, cp * cy];
  const mix = (a: number, b: number): Vec => [a * x[0] + b * y[0], a * x[1] + b * y[1], a * x[2] + b * y[2]];
  return [mix(cr, -sr), mix(sr, cr), z];
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Where a point on or above the board lands on the page, and how much it is enlarged. */
export function project([x, y, z]: Vec, lens: Lens, r = rotation(lens.view)): { x: number; y: number; k: number } {
  const p: Vec = [x - lens.pivot[0], y - lens.pivot[1], z];
  const k = lens.eye / Math.max(1, lens.eye - dot(r[2], p));
  return { x: lens.pivot[0] + dot(r[0], p) * k, y: lens.pivot[1] + dot(r[1], p) * k, k };
}

/** The reverse: the board point at height `z` seen at a spot on the page. */
export function unproject([sx, sy]: Pt, z: number, lens: Lens, r = rotation(lens.view)): Vec {
  // The ray from the eye through the page, turned back into board space.
  const eye: Vec = [r[2][0] * lens.eye, r[2][1] * lens.eye, r[2][2] * lens.eye];
  const [dx, dy] = [sx - lens.pivot[0], sy - lens.pivot[1]];
  const ray = [0, 1, 2].map((i) => r[0][i] * dx + r[1][i] * dy - r[2][i] * lens.eye);
  const t = (z - eye[2]) / ray[2];
  return [lens.pivot[0] + eye[0] + ray[0] * t, lens.pivot[1] + eye[1] + ray[1] * t, z];
}
