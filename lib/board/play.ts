// The play: one possession, drawn in six scenes that follow the page. This is the
// only place positions, routes and camera angles are set. Points are given where
// they should appear on the page (in the scene's own box) and turned into board
// positions here, so the tilt of the board can change without redrawing the play.
import { eyeFor, unproject } from './camera.ts';
import type { Lens, View } from './camera.ts';
import { along } from './geometry.ts';
import type { Pt, Stroke } from './geometry.ts';
import { circle, paint, route } from './marks.ts';
import type { Hoop, Mark, RouteKind } from './marks.ts';

export type SceneId = 'hero' | 'about' | 'services' | 'work' | 'next' | 'contact';
export type Shape = 'wide' | 'narrow';
export type PieceId = '13' | 'o2' | 'o3' | 'o4' | 'o5' | 'x1' | 'x2' | 'x3' | 'x4' | 'x5' | 'you';
type P3 = readonly [number, number, number];

export type Placed = {
  id: PieceId;
  mark: Mark;
  /** On the board, with `z` the height it floats at. */
  x: number;
  y: number;
  z: number;
  size: number;
  /** Degrees on the board, and how far it stands up to face the reader (0 to 1). */
  turn: number;
  lean: number;
  /** Runs its route during the scene. */
  run?: { route: string; from: number; to: number; start: number; end: number };
};

export type Route = {
  id: string;
  kind: RouteKind;
  /** Orange for what 13 does with the ball, ink for everyone else. */
  tone: 'ink' | 'paint';
  strokes: Stroke[];
  path: Pt[];
  /** The part of the scene over which it is drawn. */
  draw: [number, number];
};

/** Where the ball is at moments of a scene: in the air at a spot, or with a player. */
export type BallKey = {
  p: number;
  at?: P3;
  with?: PieceId;
  /** Offset from the player, in player sizes. */
  off?: Pt;
  z?: number;
  /** How it gets here from the key before: along a route, or in an arc this high. */
  along?: string;
  arc?: number;
  /** Dribbles on the way here. */
  bounce?: number;
};

export type Scene = {
  id: SceneId;
  box: { w: number; h: number };
  lens: Lens;
  lines: Stroke[];
  pieces: Placed[];
  routes: Route[];
  /** Routes that players run on their way to the next scene. */
  exits: Partial<Record<PieceId, string>>;
  /** Rubbed out and drawn afresh here, not moved from the scene before. */
  afresh: PieceId[];
  ball: BallKey[];
  ballRadius: number;
  hoop?: Hoop;
  /**
   * A point that must stay over the same spot of the page however the board is
   * tilted, because words sit next to it: on the page, then on the board.
   */
  pin?: { page: Pt; board: Pt };
  /** Parts of the box where the still version leaves the court lines out, for words. */
  calm: { x: number; y: number; w: number; h: number }[];
  /** Moment of the scene that the still version shows. Routes are always complete. */
  still: number;
};

const MARK: Record<PieceId, Mark> = {
  '13': 'thirteen', o2: 'o', o3: 'o', o4: 'o', o5: 'o', x1: 'x', x2: 'x', x3: 'x', x4: 'x', x5: 'x', you: 'you',
};
export const PIECES = Object.keys(MARK) as PieceId[];
export const markOf = (id: PieceId): Mark => MARK[id];
export const seedOf = (id: PieceId): number => PIECES.indexOf(id) + 1;

type Spot = [id: PieceId, x: number, y: number, size: number, z?: number, turn?: number, run?: Placed['run']];
type Way = {
  id: string;
  kind: RouteKind;
  tone?: 'ink' | 'paint';
  through: Pt[];
  draw: [number, number];
  width?: number;
  wave?: number;
  swing?: number;
};

type Sketch = {
  id: SceneId;
  box: [w: number, h: number];
  view: View;
  /** The point of the box at mid-screen when the scene has played out. */
  pivot: Pt;
  screen: number;
  lean: number;
  lines: (on: (x: number, y: number) => Pt, across: Across) => Stroke[];
  spots: Spot[];
  ways: Way[];
  exits?: Scene['exits'];
  afresh?: PieceId[];
  ball: BallKey[];
  ballRadius: number;
  hoop?: { x: number; y: number; z: number; r: number };
  still?: number;
  calm?: Scene['calm'];
  pin?: Pt;
};
/** Straight paint between two points on the page. */
type Across = (a: Pt, b: Pt, width: number) => Stroke;

function build(s: Sketch): Scene {
  const lens: Lens = { view: s.view, pivot: s.pivot, eye: eyeFor(s.screen) };
  const on = (x: number, y: number, z = 0) => unproject([x, y], z, lens);
  const flat = (x: number, y: number): Pt => {
    const [bx, by] = on(x, y);
    return [bx, by];
  };
  const across: Across = (a, b, width) => {
    const [p, q] = [flat(...a), flat(...b)];
    return paint(Array.from({ length: 9 }, (_, i) => along([p, q], i / 8)), width);
  };
  return {
    id: s.id,
    box: { w: s.box[0], h: s.box[1] },
    lens,
    lines: s.lines(flat, across),
    pieces: s.spots.map(([id, x, y, size, z = 10, turn = 0, run]) => {
      const [bx, by] = on(x, y, z);
      return { id, mark: MARK[id], x: bx, y: by, z, size, turn, lean: s.lean, run };
    }),
    routes: s.ways.map((w, i) => ({
      id: w.id,
      kind: w.kind,
      tone: w.tone ?? 'ink',
      draw: w.draw,
      ...route(w.kind, w.through.map(([x, y]) => flat(x, y)), w.width ?? 9, i + s.id.length * 7, w.wave, w.swing),
    })),
    exits: s.exits ?? {},
    afresh: s.afresh ?? [],
    ball: s.ball.map((k) => (k.at ? { ...k, at: on(...k.at) } : k)),
    ballRadius: s.ballRadius,
    hoop: s.hoop && { ...s.hoop, x: flat(s.hoop.x, s.hoop.y)[0], y: flat(s.hoop.x, s.hoop.y)[1] },
    pin: s.pin && { page: s.pin, board: flat(...s.pin) },
    still: s.still ?? 1,
    calm: s.calm ?? [],
  };
}

const BY_HAND: Pt = [0.5, 0.42];

const wide = (): Sketch[] => [
  {
    // Tip-off: five on five around the card, the ball already up.
    id: 'hero',
    box: [1440, 820],
    pivot: [720, 370],
    screen: 900,
    view: { pitch: 44, yaw: 0, roll: -8 },
    lean: 0.3,
    lines: (on, across) => {
      const [cx, cy] = on(1000, 330);
      return [
        paint(circle(cx, cy, 432), 11),
        across([650, -87], [1480, 947], 11),
      ];
    },
    spots: [
      ['13', 638, 552, 146, 26, -6],
      ['x1', 634, 196, 150, 40, 8],
      ['o2', 330, 36, 130, 14, 12],
      ['x2', 508, 62, 110, 8, -10],
      ['o3', 118, 752, 215, 60, 10],
      ['x3', 366, 730, 158, 24, -14],
      ['o4', 1352, 356, 140, 30, 0],
      ['x4', 1366, 126, 125, 12, 14],
      ['x5', 1362, 610, 170, 70, -8],
      ['o5', 606, 772, 128, 12, 20],
    ],
    ways: [],
    calm: [{ x: 690, y: 585, w: 600, h: 210 }],
    ball: [{ p: 0, at: [628, 372, 150] }, { p: 1, with: '13', off: BY_HAND, z: 34, arc: 40 }],
    ballRadius: 27,
    still: 0,
  },
  {
    // Isolation: 13 against one defender, and the way past him.
    id: 'about',
    box: [576, 860],
    pivot: [720, 430],
    pin: [262, 575],
    screen: 900,
    view: { pitch: 24, yaw: 0, roll: 5 },
    lean: 0.25,
    lines: (on) => {
      const [cx, cy] = on(60, 520);
      return [paint(circle(cx, cy, 470, -Math.PI / 2, Math.PI * 0.24), 6)];
    },
    spots: [
      ['13', 168, 330, 205, 26, -5],
      ['x1', 262, 575, 170, 22, 6],
    ],
    ways: [
      { id: 'iso', kind: 'dribble', tone: 'paint', through: [[262, 408], [395, 480], [445, 610], [360, 740], [200, 815]], draw: [0.05, 0.95], width: 11, wave: 96, swing: 32 },
    ],
    exits: { '13': 'iso' },
    ball: [{ p: 0, with: '13', off: BY_HAND, z: 34 }, { p: 1, with: '13', off: BY_HAND, z: 34, bounce: 3 }],
    ballRadius: 27,
  },
  {
    // Three options, each ending at its own row. The box is as tall as the list.
    id: 'services',
    box: [600, 640],
    pivot: [690, 320],
    pin: [590, 320],
    screen: 900,
    view: { pitch: 9, yaw: 0, roll: 0 },
    lean: 0.4,
    lines: () => [],
    spots: [
      ['13', 118, 318, 180, 26, -5],
      ['o2', 300, 168, 118, 16, 10],
      ['o3', 508, 318, 104, 16, -8],
      ['o4', 268, 500, 122, 20, 4],
    ],
    ways: [
      { id: 'row1', kind: 'cut', through: [[338, 116], [380, 62], [455, 44], [572, 78]], draw: [0.05, 0.35], width: 10 },
      { id: 'row2', kind: 'pass', tone: 'paint', through: [[236, 330], [330, 340], [438, 324]], draw: [0.35, 0.65], width: 10 },
      { id: 'row3', kind: 'screen', through: [[330, 528], [420, 566], [556, 548]], draw: [0.65, 0.95], width: 10 },
    ],
    ball: [{ p: 0, with: '13', off: BY_HAND, z: 34 }, { p: 1, with: '13', off: BY_HAND, z: 34, bounce: 2 }],
    ballRadius: 25,
  },
  {
    // The drive: past three defenders to the rim. The ball drops onto the title.
    id: 'work',
    box: [1440, 600],
    pivot: [720, 385],
    screen: 900,
    view: { pitch: 60, yaw: 0, roll: 0 },
    lean: 0.45,
    lines: (on) => {
      const [cx, cy] = on(1006, 344);
      const key = (x: number, y: number): Pt => [cx + x, cy + y];
      return [
        paint([key(-190, -140), key(-190, 420), key(190, 420), key(190, -140)], 6),
        paint(circle(cx, cy + 420, 150), 6),
        paint([key(-640, -140), key(-640, 120), ...circle(cx, cy, 650, Math.PI * 0.94, Math.PI * 0.06), key(640, 120), key(640, -140)], 6),
        paint([key(-1900, -140), key(1300, -140)], 6),
      ];
    },
    spots: [
      ['13', 158, 400, 190, 20, -5, { route: 'drive', from: 0, to: 1, start: 0.3, end: 0.62 }],
      ['x1', 335, 300, 165, 20, 8],
      ['x2', 520, 478, 170, 24, -10],
      ['x3', 742, 292, 150, 16, 4],
    ],
    ways: [
      { id: 'drive', kind: 'dribble', tone: 'paint', through: [[246, 424], [360, 440], [470, 360], [620, 350], [740, 430], [880, 420]], draw: [0, 0.34], width: 11, wave: 110, swing: 34 },
    ],
    hoop: { x: 1006, y: 344, z: 200, r: 66 },
    ball: [
      { p: 0, with: '13', off: BY_HAND, z: 34 },
      { p: 0.62, with: '13', off: BY_HAND, z: 34, bounce: 4 },
      { p: 0.82, at: [1006, 176, 285], arc: 60 },
    ],
    ballRadius: 33,
    still: 0,
  },
  {
    // The break: five lanes, one per goal, everyone running up the floor.
    id: 'next',
    box: [1440, 520],
    pivot: [720, 330],
    pin: [720, 540],
    screen: 900,
    view: { pitch: 56, yaw: 0, roll: 0 },
    lean: 0.45,
    afresh: ['13'],
    lines: (_, across) => [
      ...[0, 1, 2, 3, 4, 5].map((i) => across([48 + i * 268.8 - 14, 545], [430 + i * 116, 20], 6)),
      across([-200, 84], [1640, 84], 6),
    ],
    spots: ([['o2', 0.2], ['o3', 0.27], ['13', 0.36], ['o4', 0.29], ['o5', 0.22]] as const).map(([id, reach], i): Spot => [
      id, lane(i, 452)[0], 452, id === '13' ? 172 : 145, 18, [8, -10, -4, 12, -8][i], { route: `lane${i}`, from: 0, to: reach, start: 0.12 + i * 0.02, end: 1 },
    ]),
    ways: [0, 1, 2, 3, 4].map((i): Way => ({
      id: `lane${i}`, kind: 'cut', tone: i === 2 ? 'paint' : 'ink', through: [lane(i, 392), lane(i, [252, 212, 158, 204, 246][i])], draw: [0, 0.5], width: 11,
    })),
    ball: [{ p: 0, with: '13', off: BY_HAND, z: 34 }, { p: 1, with: '13', off: BY_HAND, z: 34, bounce: 4 }],
    ballRadius: 28,
    still: 0,
  },
  {
    // The defence has collapsed on 13, so the open player gets the ball. The box
    // starts at the right-hand edge of the email button.
    id: 'contact',
    box: [1180, 720],
    pivot: [450, 330],
    pin: [156, 450],
    screen: 900,
    view: { pitch: 26, yaw: 0, roll: -6 },
    lean: 0.3,
    lines: (on) => {
      const [cx, cy] = on(900, 250);
      return [paint(circle(cx, cy, 330), 11), paint([[cx, cy - 1500], [cx, cy + 900]], 11)];
    },
    spots: [
      ['you', 156, 450, 178, 20, -4],
      ['13', 905, 176, 190, 34, -6],
      ['x1', 742, 118, 150, 24, 10],
      ['x2', 1040, 90, 145, 14, -8],
      ['x3', 1068, 268, 165, 40, 14],
      ['x4', 800, 320, 155, 28, -12],
    ],
    ways: [{ id: 'dish', kind: 'pass', tone: 'ink', through: [[850, 258], [690, 330], [500, 470], [262, 456]], draw: [0.05, 0.6], width: 11 }],
    ball: [
      { p: 0, with: '13', off: BY_HAND, z: 34 },
      { p: 0.4, with: '13', off: BY_HAND, z: 34, bounce: 1 },
      { p: 1, along: 'dish', z: 40, arc: 40 },
    ],
    ballRadius: 28,
    still: 0.86,
  },
];

function lane(i: number, y: number): Pt {
  const t = (545 - y) / 525;
  const near = 48 + (i + 0.5) * 268.8 - 14;
  const far = 430 + (i + 0.5) * 116;
  return [near + (far - near) * t, y];
}

const narrow = (): Sketch[] => [
  {
    // Around the card: the box starts just above it.
    id: 'hero',
    box: [390, 560],
    pivot: [195, 200],
    screen: 844,
    view: { pitch: 40, yaw: 0, roll: -8 },
    lean: 0.3,
    lines: (on, across) => {
      const [cx, cy] = on(195, 270);
      return [paint(circle(cx, cy, 245), 6), across([-40, 42], [430, -4], 6)];
    },
    spots: [
      ['o2', 46, 34, 62, 8, 12],
      ['x2', 116, 30, 56, 6, -10],
      ['13', 196, 26, 72, 16, -4],
      ['x1', 292, 26, 60, 20, 8],
      ['o5', 356, 20, 56, 8, 0],
    ],
    ways: [],
    ball: [{ p: 0, at: [246, 2, 30] }, { p: 1, with: '13', off: BY_HAND, z: 16, arc: 20 }],
    ballRadius: 11,
    still: 0,
  },
  {
    id: 'about',
    box: [390, 300],
    pivot: [195, 330],
    pin: [206, 168],
    screen: 844,
    view: { pitch: 26, yaw: 0, roll: 4 },
    lean: 0.25,
    lines: () => [],
    spots: [
      ['13', 76, 96, 118, 14, -5],
      ['x1', 206, 168, 96, 12, 6],
    ],
    ways: [
      { id: 'iso', kind: 'dribble', tone: 'paint', through: [[136, 80], [220, 72], [296, 120], [308, 200], [250, 268]], draw: [0.05, 0.95], width: 7, wave: 52, swing: 15 },
    ],
    exits: { '13': 'iso' },
    ball: [{ p: 0, with: '13', off: BY_HAND, z: 16 }, { p: 1, with: '13', off: BY_HAND, z: 16, bounce: 3 }],
    ballRadius: 15,
  },
  {
    // One option beside each heading. The box is the list's height, at its right.
    id: 'services',
    box: [170, 735],
    pivot: [-9, 368],
    pin: [20, 368],
    screen: 844,
    view: { pitch: 6, yaw: 0, roll: 0 },
    lean: 0.4,
    lines: () => [],
    spots: [
      ['o2', 128, 78, 74, 8, 10],
      ['13', 120, 322, 88, 12, -5],
      ['o4', 128, 568, 74, 8, 4],
    ],
    ways: [
      { id: 'row1', kind: 'cut', through: [[90, 92], [66, 98], [38, 82], [6, 44]], draw: [0.05, 0.3], width: 6 },
      { id: 'row2', kind: 'pass', tone: 'paint', through: [[72, 306], [40, 297], [2, 297]], draw: [0.35, 0.6], width: 6 },
      { id: 'row3', kind: 'screen', through: [[88, 556], [62, 548], [34, 550]], draw: [0.68, 0.95], width: 6 },
    ],
    ball: [{ p: 0, with: '13', off: BY_HAND, z: 14 }, { p: 1, with: '13', off: BY_HAND, z: 14, bounce: 2 }],
    ballRadius: 11,
  },
  {
    id: 'work',
    box: [390, 330],
    pivot: [195, 260],
    pin: [195, 250],
    screen: 844,
    view: { pitch: 58, yaw: 0, roll: 0 },
    lean: 0.45,
    lines: (on) => {
      const [cx, cy] = on(271, 206);
      const key = (x: number, y: number): Pt => [cx + x, cy + y];
      return [
        paint([key(-84, -50), key(-84, 170), key(84, 170), key(84, -50)], 4),
        paint(circle(cx, cy, 262, Math.PI, 0), 4),
        paint([key(-600, -50), key(400, -50)], 4),
      ];
    },
    spots: [
      ['13', 52, 262, 92, 10, -5, { route: 'drive', from: 0, to: 1, start: 0.3, end: 0.62 }],
      ['x1', 96, 178, 74, 10, 8],
      ['x2', 176, 288, 78, 12, -10],
    ],
    ways: [
      { id: 'drive', kind: 'dribble', tone: 'paint', through: [[94, 252], [130, 230], [180, 220], [236, 262]], draw: [0, 0.34], width: 6, wave: 50, swing: 15 },
    ],
    hoop: { x: 271, y: 206, z: 118, r: 36 },
    ball: [
      { p: 0, with: '13', off: BY_HAND, z: 16 },
      { p: 0.62, with: '13', off: BY_HAND, z: 16, bounce: 3 },
      { p: 0.82, at: [271, 70, 160], arc: 30 },
    ],
    ballRadius: 17,
    still: 0,
  },
  {
    id: 'next',
    box: [390, 300],
    pivot: [195, 330],
    pin: [195, 306],
    screen: 844,
    view: { pitch: 50, yaw: 0, roll: 0 },
    lean: 0.45,
    afresh: ['13'],
    lines: (_, across) => [0, 1, 2, 3, 4, 5].map((i) => across([10 + i * 74, 310], [100 + i * 38, 10], 3.5)),
    spots: ([['o2', 0.36], ['o3', 0.42], ['13', 0.52], ['o4', 0.44], ['o5', 0.38]] as const).map(([id, reach], i): Spot => [
      id, thin(i, 258)[0], 258, id === '13' ? 66 : 56, 8, [8, -10, -4, 12, -8][i], { route: `lane${i}`, from: 0, to: reach, start: 0.12 + i * 0.02, end: 1 },
    ]),
    ways: [0, 1, 2, 3, 4].map((i): Way => ({
      id: `lane${i}`, kind: 'cut', tone: i === 2 ? 'paint' : 'ink', through: [thin(i, 228), thin(i, [140, 116, 78, 108, 134][i])], draw: [0, 0.5], width: 5.5,
    })),
    ball: [{ p: 0, with: '13', off: BY_HAND, z: 14 }, { p: 1, with: '13', off: BY_HAND, z: 14, bounce: 4 }],
    ballRadius: 11,
    still: 0,
  },
  {
    id: 'contact',
    box: [390, 340],
    pivot: [195, 60],
    pin: [84, 82],
    screen: 844,
    view: { pitch: 24, yaw: 0, roll: -6 },
    lean: 0.3,
    lines: (on) => {
      const [cx, cy] = on(290, 236);
      return [paint(circle(cx, cy, 128), 6), paint([[cx, cy - 128], [cx, cy + 500]], 6)];
    },
    spots: [
      ['you', 84, 82, 124, 12, -4],
      ['13', 292, 214, 92, 16, -6],
      ['x1', 214, 262, 70, 12, 10],
      ['x2', 346, 152, 66, 10, -8],
      ['x3', 352, 278, 74, 18, 14],
    ],
    ways: [{ id: 'dish', kind: 'pass', tone: 'ink', through: [[250, 182], [208, 140], [156, 104]], draw: [0.05, 0.6], width: 7 }],
    ball: [
      { p: 0, with: '13', off: BY_HAND, z: 14 },
      { p: 0.4, with: '13', off: BY_HAND, z: 14, bounce: 1 },
      { p: 1, along: 'dish', z: 18, arc: 18 },
    ],
    ballRadius: 15,
    still: 0.8,
  },
];

function thin(i: number, y: number): Pt {
  const t = (310 - y) / 300;
  const near = 10 + (i + 0.5) * 74;
  const far = 100 + (i + 0.5) * 38;
  return [near + (far - near) * t, y];
}

const drawn: Partial<Record<Shape, Scene[]>> = {};
/** All six scenes, in page order. Built once per shape. */
export const scenes = (shape: Shape): Scene[] => (drawn[shape] ??= (shape === 'wide' ? wide() : narrow()).map(build));
