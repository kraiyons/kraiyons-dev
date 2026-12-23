// Everything painted on the court canvas. Flat, printed-card shapes only.
import { BALL_R, BOARD_ABOVE, BOARD_BELOW, BOARD_GAP, RELEASE, RIM_R } from '../../lib/game/physics.ts';
import type { Hoop } from '../../lib/game/physics.ts';

export type Point = { x: number; y: number };

export type Palette = {
  sky: string;
  court: string;
  paint: string;
  line: string;
  ink: string;
  night: boolean;
  font: string;
};

/** Ball seams and outlines stay navy in both themes. */
const NAVY = '#10203d';
const TAU = Math.PI * 2;

/** The slice of the world that must always be on screen, in metres. */
const VIEW = { left: -1.15, right: 7.25, floor: 0.75, top: 5 };

export type Camera = {
  w: number;
  h: number;
  scale: number;
  originX: number;
  groundY: number;
  x: (m: number) => number;
  y: (m: number) => number;
};

export function makeCamera(w: number, h: number): Camera {
  const width = VIEW.right - VIEW.left;
  const scale = Math.min(w / width, h / (VIEW.floor + VIEW.top));
  const originX = (w - width * scale) / 2 - VIEW.left * scale;
  // Spare height on tall screens goes mostly to the sky, a little to the floor.
  const spare = h - (VIEW.floor + VIEW.top) * scale;
  const groundY = h - VIEW.floor * scale - spare * 0.28;
  return { w, h, scale, originX, groundY, x: (m) => originX + m * scale, y: (m) => groundY - m * scale };
}

export type Scene = {
  hoop: Hoop;
  ball: Point;
  rotation: number;
  /** Net movement, 0 when still, 1 just after a swish. */
  swish: number;
  swishPhase: number;
  /** Where the ball is being pulled from, when it is pulled back. */
  sling: boolean;
  preview: Point[];
  trace: Point[];
  /** Where the last agent miss came down through rim height. */
  mark: number | null;
};

function path(ctx: CanvasRenderingContext2D, points: Array<[number, number]>) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

function backdrop(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette) {
  const { w, h, scale } = cam;
  const horizon = cam.y(0.55);
  ctx.fillStyle = p.sky;
  ctx.fillRect(0, 0, w, h);

  // The number.
  const size = Math.min(w * 0.42, horizon * 0.8);
  ctx.save();
  ctx.font = `900 ${size}px ${p.font}`;
  if ('fontStretch' in ctx) ctx.fontStretch = 'expanded';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = p.line;
  ctx.globalAlpha = p.night ? 0.1 : 0.7;
  ctx.fillText('13', w * 0.4, horizon - Math.min(scale * 1.25, horizon * 0.2));
  ctx.restore();

  // Housing blocks: slabs with long corridors and open void decks underneath.
  // [left edge, width, height] in metres from the left of the canvas.
  const blocks: Array<[number, number, number]> = [
    [-0.3, 1.5, 1.75],
    [1.35, 2.3, 1.2],
    [3.8, 0.95, 2.35],
    [4.9, 2.1, 1.45],
    [7.15, 1.2, 2.0],
    [8.5, 1.9, 1.3],
  ];
  const unit = Math.max(scale, w / 10.2);
  const tone = p.night ? p.court : '#9dbde8';
  for (const [left, width, height] of blocks) {
    const x = left * unit;
    const bw = width * unit;
    const bh = height * unit;
    const top = horizon - bh;
    ctx.fillStyle = tone;
    ctx.fillRect(x, top, bw, bh - unit * 0.22);
    // Rooftop tank and lift housing.
    ctx.fillRect(x + bw * 0.18, top - unit * 0.14, bw * 0.22, unit * 0.14);
    ctx.fillRect(x + bw * 0.66, top - unit * 0.08, bw * 0.14, unit * 0.08);
    // Void deck columns.
    const columns = Math.max(3, Math.round(width * 3));
    for (let i = 0; i < columns; i++) {
      ctx.fillRect(x + ((bw - unit * 0.07) * i) / (columns - 1), horizon - unit * 0.22, unit * 0.07, unit * 0.22);
    }
    // Corridors, broken by one stairwell.
    ctx.fillStyle = p.sky;
    ctx.globalAlpha = p.night ? 0.8 : 0.65;
    const floors = Math.floor((height - 0.3) / 0.2);
    for (let f = 0; f < floors; f++) {
      const y = top + unit * (0.1 + f * 0.2);
      ctx.fillRect(x + unit * 0.06, y, bw * 0.62 - unit * 0.08, unit * 0.055);
      ctx.fillRect(x + bw * 0.62 + unit * 0.1, y, bw * 0.38 - unit * 0.16, unit * 0.055);
    }
    ctx.globalAlpha = 1;
  }
}

function floor(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, hoop: Hoop) {
  const { w, h, scale } = cam;
  const far = cam.y(0.55);
  const depth = h - far;
  ctx.fillStyle = p.court;
  ctx.fillRect(0, far, w, depth);

  const top = far + depth * 0.16;
  const bottom = far + depth * 0.84;
  const mid = (top + bottom) / 2;
  const half = (bottom - top) / 2;
  const baseline = cam.x(hoop.x + 0.85);
  const lean = (scale * 0.35) / half;

  // Draw the markings square, then lean them all by the same amount.
  ctx.save();
  ctx.transform(1, 0, -lean, 1, lean * mid, 0);
  ctx.strokeStyle = p.line;
  ctx.lineWidth = Math.max(1.5, scale * 0.035);
  ctx.lineJoin = 'round';

  // Painted key and free-throw circle.
  const key = half * 0.5;
  const keyStart = cam.x(hoop.x - 1.5);
  ctx.fillStyle = p.paint;
  ctx.fillRect(keyStart, mid - key, baseline - keyStart, key * 2);
  ctx.strokeRect(keyStart, mid - key, baseline - keyStart, key * 2);
  ctx.beginPath();
  ctx.ellipse(keyStart, mid, scale * 0.7, key, 0, Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();

  // Three-point line: two straight corners and the arc between them.
  const corner = baseline - scale * 1.2;
  const reach = half * 0.82;
  ctx.beginPath();
  ctx.moveTo(baseline, mid - reach);
  ctx.lineTo(corner, mid - reach);
  ctx.ellipse(corner, mid, scale * 3.2, reach, 0, Math.PI * 1.5, Math.PI / 2, true);
  ctx.lineTo(baseline, mid + reach);
  ctx.stroke();

  // Sidelines and baseline.
  path(ctx, [
    [-scale, top],
    [baseline, top],
    [baseline, bottom],
    [-scale, bottom],
  ]);
  ctx.stroke();
  ctx.restore();
}

function hoopBack(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, hoop: Hoop) {
  const { scale } = cam;
  const boardX = hoop.x + BOARD_GAP;
  const poleX = cam.x(boardX + 0.42);

  // Pole and arm.
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = scale * 0.11;
  ctx.lineCap = 'butt';
  path(ctx, [
    [poleX, cam.y(0)],
    [poleX, cam.y(hoop.y - 0.35)],
    [cam.x(boardX + 0.08), cam.y(hoop.y + 0.4)],
  ]);
  ctx.stroke();
  ctx.fillStyle = p.paint;
  ctx.fillRect(poleX - scale * 0.12, cam.y(1.25), scale * 0.24, scale * 1.25);

  // Backboard, turned slightly towards us.
  path(ctx, [
    [cam.x(boardX), cam.y(hoop.y - BOARD_BELOW)],
    [cam.x(boardX + 0.17), cam.y(hoop.y - BOARD_BELOW + 0.1)],
    [cam.x(boardX + 0.17), cam.y(hoop.y + BOARD_ABOVE + 0.1)],
    [cam.x(boardX), cam.y(hoop.y + BOARD_ABOVE)],
  ]);
  ctx.closePath();
  ctx.fillStyle = '#f7faff';
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = Math.max(1.5, scale * 0.04);
  ctx.lineJoin = 'round';
  ctx.fill();
  ctx.stroke();
  path(ctx, [
    [cam.x(boardX + 0.05), cam.y(hoop.y + 0.13)],
    [cam.x(boardX + 0.12), cam.y(hoop.y + 0.17)],
    [cam.x(boardX + 0.12), cam.y(hoop.y + 0.5)],
    [cam.x(boardX + 0.05), cam.y(hoop.y + 0.46)],
  ]);
  ctx.closePath();
  ctx.strokeStyle = p.paint;
  ctx.stroke();

  // Bracket.
  ctx.strokeStyle = p.paint;
  ctx.lineWidth = scale * 0.07;
  path(ctx, [
    [cam.x(hoop.x + RIM_R), cam.y(hoop.y)],
    [cam.x(boardX), cam.y(hoop.y)],
  ]);
  ctx.stroke();
}

/** Half of the rim and net: the far half goes behind the ball, the near half in front. */
function hoopHalf(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, scene: Scene, front: boolean) {
  const { scale } = cam;
  const { hoop, swish, swishPhase } = scene;
  const cx = cam.x(hoop.x);
  const cy = cam.y(hoop.y);
  const rx = RIM_R * scale;
  const ry = rx * 0.2;
  const dir = front ? 1 : -1;
  const depth = scale * 0.58 * (1 + 0.28 * swish * Math.abs(Math.sin(swishPhase * 0.5)));
  const sway = scale * 0.13 * swish * Math.sin(swishPhase);

  const ring = (level: number, angle: number): [number, number] => {
    const radius = rx * (1 - 0.4 * level) * (1 + 0.18 * swish * Math.sin(swishPhase + level * 3) * level);
    return [
      cx + Math.cos(angle) * radius + sway * level,
      cy + level * depth + dir * Math.sin(angle) * radius * 0.2,
    ];
  };

  ctx.strokeStyle = '#f7faff';
  ctx.globalAlpha = front ? 1 : 0.6;
  ctx.lineWidth = Math.max(1, scale * 0.022);
  const strands = 5;
  const step = Math.PI / strands;
  for (let i = 0; i < strands; i++) {
    const a = i * step;
    path(ctx, [ring(0, a), ring(0.34, a + step / 2), ring(0.67, a + step), ring(1, a + step / 2)]);
    ctx.stroke();
    path(ctx, [ring(0, a + step), ring(0.34, a + step / 2), ring(0.67, a), ring(1, a + step / 2)]);
    ctx.stroke();
  }
  path(ctx, Array.from({ length: strands * 2 + 1 }, (_, i) => ring(1, (i * step) / 2)));
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : TAU);
  ctx.strokeStyle = p.paint;
  ctx.lineWidth = Math.max(2.5, scale * 0.075);
  ctx.lineCap = 'round';
  ctx.stroke();
}

function ball(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, at: Point, rotation: number) {
  const r = BALL_R * cam.scale;
  ctx.save();
  ctx.translate(cam.x(at.x), cam.y(at.y));
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = p.paint;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = Math.max(1, r * 0.1);
  path(ctx, [
    [-r, 0],
    [r, 0],
  ]);
  ctx.stroke();
  path(ctx, [
    [0, -r],
    [0, r],
  ]);
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 1.35, 0, r * 1.05, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.stroke();
  ctx.restore();
}

function dots(ctx: CanvasRenderingContext2D, cam: Camera, points: Point[], color: string, radius: number, fade: boolean) {
  ctx.fillStyle = color;
  points.forEach((point, i) => {
    ctx.globalAlpha = fade ? 1 - (i / points.length) * 0.75 : 0.55;
    ctx.beginPath();
    ctx.arc(cam.x(point.x), cam.y(point.y), radius, 0, TAU);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

export function draw(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, scene: Scene) {
  const { scale } = cam;
  backdrop(ctx, cam, p);
  floor(ctx, cam, p, scene.hoop);

  // Flat shadow and the little stand the ball is shot from.
  ctx.fillStyle = NAVY;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  const size = BALL_R * scale * Math.max(0.45, 1.15 - scene.ball.y * 0.14);
  ctx.ellipse(cam.x(scene.ball.x), cam.y(0), size, size * 0.26, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  const standTop = cam.y(RELEASE.y - BALL_R);
  ctx.strokeStyle = p.line;
  ctx.lineWidth = Math.max(2, scale * 0.06);
  ctx.lineCap = 'round';
  path(ctx, [
    [cam.x(RELEASE.x - 0.3), cam.y(0)],
    [cam.x(RELEASE.x), cam.y(0.25)],
    [cam.x(RELEASE.x + 0.3), cam.y(0)],
  ]);
  ctx.stroke();
  path(ctx, [
    [cam.x(RELEASE.x), cam.y(0.25)],
    [cam.x(RELEASE.x), standTop],
  ]);
  ctx.stroke();
  path(ctx, [
    [cam.x(RELEASE.x - 0.13), standTop - scale * 0.04],
    [cam.x(RELEASE.x), standTop],
    [cam.x(RELEASE.x + 0.13), standTop - scale * 0.04],
  ]);
  ctx.stroke();

  hoopBack(ctx, cam, p, scene.hoop);
  hoopHalf(ctx, cam, p, scene, false);

  const dot = Math.max(1.5, scale * 0.035);
  dots(ctx, cam, scene.trace, p.night ? p.line : NAVY, dot * 0.8, false);
  if (scene.mark !== null) {
    const x = Math.min(cam.w - 8, Math.max(8, cam.x(scene.hoop.x + scene.mark)));
    const y = cam.y(scene.hoop.y);
    const arm = Math.max(4, scale * 0.11);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = Math.max(2, scale * 0.045);
    path(ctx, [
      [x - arm, y - arm],
      [x + arm, y + arm],
    ]);
    ctx.stroke();
    path(ctx, [
      [x + arm, y - arm],
      [x - arm, y + arm],
    ]);
    ctx.stroke();
  }

  if (scene.sling) {
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = Math.max(1.5, scale * 0.03);
    for (const side of [-0.13, 0.13]) {
      path(ctx, [
        [cam.x(RELEASE.x + side), standTop - scale * 0.04],
        [cam.x(scene.ball.x), cam.y(scene.ball.y)],
      ]);
      ctx.stroke();
    }
  }
  dots(ctx, cam, scene.preview, p.night ? p.line : NAVY, dot * 1.2, true);

  ball(ctx, cam, p, scene.ball, scene.rotation);
  hoopHalf(ctx, cam, p, scene, true);
}
