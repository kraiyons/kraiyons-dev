// The guard taking the shots: flat solid shapes, about 1.9 m tall, facing the hoop.
// Everything here is in court metres, with y pointing up.
import { RELEASE } from '../../lib/game/physics.ts';

/** A handful of joints. Elbows and knees are solved from these. */
export type Pose = {
  ballX: number;
  ballY: number;
  hipX: number;
  hipY: number;
  chestX: number;
  chestY: number;
  headX: number;
  headY: number;
  /** Shooting (near) wrist and which way the hand points, in radians. */
  wristX: number;
  wristY: number;
  hand: number;
  /** Guide (far) wrist. */
  guideX: number;
  guideY: number;
  guide: number;
  /** 0 flat footed, 1 up on the toes. */
  heel: number;
};

const mixNumber = (a: number, b: number, t: number) => a + (b - a) * t;

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const out = { ...a };
  for (const key of Object.keys(out) as Array<keyof Pose>) out[key] = mixNumber(a[key], b[key], t);
  return out;
}

export function poseGap(a: Pose, b: Pose): number {
  return Math.max(...(Object.keys(a) as Array<keyof Pose>).map((key) => Math.abs(a[key] - b[key])));
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Ball held at the set point, sinking to the chest as the knees load. */
export function heldPose(load: number): Pose {
  const set: Pose = {
    ballX: RELEASE.x, ballY: RELEASE.y,
    hipX: -0.31, hipY: 0.96, chestX: -0.28, chestY: 1.47, headX: -0.25, headY: 1.735,
    wristX: RELEASE.x - 0.13, wristY: RELEASE.y - 0.19, hand: rad(52),
    guideX: RELEASE.x + 0.09, guideY: RELEASE.y - 0.22, guide: rad(66),
    heel: 0,
  };
  const x = 0.2;
  const y = 1.43;
  const low: Pose = {
    ballX: x, ballY: y,
    hipX: -0.41, hipY: 0.78, chestX: -0.23, chestY: 1.27, headX: -0.16, headY: 1.53,
    wristX: x - 0.22, wristY: y - 0.08, hand: rad(62),
    guideX: x + 0.02, guideY: y - 0.22, guide: rad(48),
    heel: 0,
  };
  return mixPose(set, low, Math.min(1, Math.max(0, load)));
}

/** Legs extended, arm following the ball with the wrist snapped over. */
export function releasePose(angleDeg: number): Pose {
  const reach = rad(Math.min(76, Math.max(54, angleDeg + 12)));
  const chestX = -0.2;
  const chestY = 1.53;
  return {
    ballX: RELEASE.x, ballY: RELEASE.y,
    hipX: -0.25, hipY: 1, chestX, chestY, headX: -0.2, headY: 1.8,
    wristX: chestX + 0.62 * Math.cos(reach), wristY: chestY + 0.62 * Math.sin(reach), hand: rad(-28),
    guideX: chestX + 0.3, guideY: chestY + 0.34, guide: rad(72),
    heel: 1,
  };
}

/** Arms down, waiting for the ball. */
export const restPose: Pose = {
  ballX: 0.14, ballY: 1.3,
  hipX: -0.3, hipY: 0.95, chestX: -0.26, chestY: 1.47, headX: -0.23, headY: 1.735,
  wristX: 0.0, wristY: 1.07, hand: rad(-12),
  guideX: 0.12, guideY: 1.12, guide: rad(-6),
  heel: 0,
};

/** One arm up. Nothing more. */
export const cheerPose: Pose = {
  ...restPose,
  chestX: -0.26, chestY: 1.51, headX: -0.24, headY: 1.785,
  wristX: -0.13, wristY: 2.1, hand: rad(92),
  guideX: -0.3, guideY: 0.93, guide: rad(-95),
  heel: 0.5,
};

export type XY = { x: number; y: number };
type Part = { path: Path2D; fill: string };

const at = (x: number, y: number): XY => ({ x, y });
const lerp = (a: XY, b: XY, t: number) => at(mixNumber(a.x, b.x, t), mixNumber(a.y, b.y, t));

/**
 * Two-bone IK. `side` picks which way the middle joint bends, looking from the
 * root towards the target: 1 to the left (knees), -1 to the right (elbows).
 */
export function bend(root: XY, target: XY, a: number, b: number, side: 1 | -1) {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const d = Math.min(a + b - 0.001, Math.max(Math.abs(a - b) + 0.001, Math.hypot(dx, dy)));
  const base = Math.atan2(dy, dx);
  const turn = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))));
  const joint = at(root.x + a * Math.cos(base + side * turn), root.y + a * Math.sin(base + side * turn));
  const end = Math.atan2(root.y + d * Math.sin(base) - joint.y, root.x + d * Math.cos(base) - joint.x);
  return { joint, end: at(joint.x + b * Math.cos(end), joint.y + b * Math.sin(end)) };
}

/** A tapered limb segment with rounded ends. */
function limb(a: XY, b: XY, ra: number, rb: number): Path2D {
  const path = new Path2D();
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 0.001;
  const off = Math.acos(Math.min(1, Math.max(-1, (ra - rb) / d)));
  path.arc(a.x, a.y, ra, angle + off, angle + Math.PI * 2 - off);
  path.arc(b.x, b.y, rb, angle - off, angle + off);
  path.closePath();
  return path;
}

/** Points measured from `origin` along `angle` (first) and to its left (second). */
function shape(origin: XY, angle: number, draw: (p: Path2D, to: (u: number, v: number) => [number, number]) => void) {
  const path = new Path2D();
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  draw(path, (u, v) => [origin.x + u * cos - v * sin, origin.y + u * sin + v * cos]);
  path.closePath();
  return path;
}

function hand(wrist: XY, angle: number): Path2D {
  return shape(wrist, angle, (p, to) => {
    p.moveTo(...to(-0.01, 0.03));
    p.quadraticCurveTo(...to(0.07, 0.055), ...to(0.145, 0.022));
    p.quadraticCurveTo(...to(0.165, -0.004), ...to(0.135, -0.018));
    p.lineTo(...to(0.082, -0.026));
    // Thumb.
    p.quadraticCurveTo(...to(0.075, -0.07), ...to(0.045, -0.068));
    p.quadraticCurveTo(...to(0.022, -0.045), ...to(-0.01, -0.028));
  });
}

function shoe(ankle: XY, heel: number): Path2D {
  // Pivots at the ankle, so the sock always ends inside it.
  return shape(ankle, -heel * 0.55, (p, to) => {
    p.moveTo(...to(-0.085, -0.09));
    p.lineTo(...to(0.165, -0.09));
    p.quadraticCurveTo(...to(0.215, -0.085), ...to(0.19, -0.035));
    p.quadraticCurveTo(...to(0.13, -0.005), ...to(0.06, 0.02));
    p.lineTo(...to(0.045, 0.06));
    p.lineTo(...to(-0.07, 0.055));
    p.quadraticCurveTo(...to(-0.1, -0.02), ...to(-0.085, -0.09));
  });
}

function sole(ankle: XY, heel: number): { from: XY; to: XY } {
  const cos = Math.cos(-heel * 0.55);
  const sin = Math.sin(-heel * 0.55);
  const on = (u: number, v: number) => at(ankle.x + u * cos - v * sin, ankle.y + u * sin + v * cos);
  return { from: on(-0.07, -0.066), to: on(0.175, -0.066) };
}

export type Look = {
  jersey: string;
  trim: string;
  outline: string;
  /** A light rim behind the whole figure, for the night court. */
  halo: string | null;
  font: string;
};

const SKIN = { near: '#c68b62', far: '#a36c4a' };
const HAIR = '#1b1620';
const WHITE = { near: '#f7faff', far: '#ccd8ee' };

export type Figure = {
  /** Everything that sits behind the ball. */
  behind: (ctx: CanvasRenderingContext2D) => void;
  /** The shooting arm, which goes in front of it. */
  front: (ctx: CanvasRenderingContext2D) => void;
};

/**
 * Build the figure for a pose. `px` is the size of one screen pixel in metres,
 * `lift` raises the whole body off the floor.
 */
export function figure(pose: Pose, lift: number, look: Look, px: number): Figure {
  const line = Math.max(1.1 * px, 0.016);
  const up = (x: number, y: number) => at(x, y + lift);
  const hip = up(pose.hipX, pose.hipY);
  const chest = up(pose.chestX, pose.chestY);
  const head = up(pose.headX, pose.headY);
  const spine = Math.atan2(chest.y - hip.y, chest.x - hip.x);
  const tall = Math.hypot(chest.x - hip.x, chest.y - hip.y);
  /** A point on the torso: `u` up the spine from the hip, `v` forwards. */
  const torsoPoint = (u: number, v: number) =>
    at(hip.x + u * Math.cos(spine) + v * Math.sin(spine), hip.y + u * Math.sin(spine) - v * Math.cos(spine));

  const leg = (near: boolean) => {
    const root = torsoPoint(0.02, near ? 0.03 : -0.06);
    const ankle = up(near ? -0.14 : -0.46, 0.1 + pose.heel * 0.07);
    const { joint: knee, end } = bend(root, ankle, 0.46, 0.45, 1);
    const tone = near ? 'near' : 'far';
    const sockTop = lerp(end, knee, 0.42);
    const calf = lerp(knee, end, 0.28);
    const hem = lerp(root, knee, 0.78);
    const along = Math.atan2(hem.y - root.y, hem.x - root.x);
    const length = Math.hypot(hem.x - root.x, hem.y - root.y);
    const shorts = shape(root, along, (p, to) => {
      p.moveTo(...to(-0.08, 0.085));
      p.quadraticCurveTo(...to(0.14, 0.125), ...to(length, 0.092));
      p.lineTo(...to(length + 0.012, -0.088));
      p.quadraticCurveTo(...to(0.14, -0.125), ...to(-0.08, -0.095));
    });
    const stripe = shape(root, along, (p, to) => {
      p.moveTo(...to(-0.02, 0.012));
      p.lineTo(...to(length + 0.003, 0.018));
      p.lineTo(...to(length + 0.005, -0.025));
      p.lineTo(...to(-0.02, -0.02));
    });
    const base = sole(end, pose.heel);
    return {
      skin: [
        { path: limb(root, knee, 0.098, 0.062), fill: SKIN[tone] },
        { path: limb(knee, calf, 0.06, 0.072), fill: SKIN[tone] },
        { path: limb(calf, end, 0.072, 0.038), fill: SKIN[tone] },
      ],
      sock: [{ path: limb(sockTop, end, 0.058, 0.043), fill: WHITE[tone] }],
      shoe: [{ path: shoe(end, pose.heel), fill: WHITE[tone] }],
      sole: base,
      shorts: [{ path: shorts, fill: look.jersey }],
      stripe,
    };
  };

  const arm = (near: boolean) => {
    const root = torsoPoint(tall - 0.045, near ? -0.05 : 0.07);
    const target = near ? up(pose.wristX, pose.wristY) : up(pose.guideX, pose.guideY);
    const { joint: elbow, end } = bend(root, target, 0.34, 0.31, -1);
    const tone = near ? 'near' : 'far';
    const belly = lerp(root, elbow, 0.38);
    const forearm = lerp(elbow, end, 0.25);
    return [
      { path: limb(root, belly, 0.078, 0.064), fill: SKIN[tone] },
      { path: limb(belly, elbow, 0.064, 0.044), fill: SKIN[tone] },
      { path: limb(elbow, forearm, 0.045, 0.053), fill: SKIN[tone] },
      { path: limb(forearm, end, 0.053, 0.029), fill: SKIN[tone] },
      { path: hand(end, near ? pose.hand : pose.guide), fill: SKIN[tone] },
    ] satisfies Part[];
  };

  const far = leg(false);
  const near = leg(true);
  const farArm = arm(false);
  const nearArm = arm(true);

  const torso = shape(hip, spine, (p, to) => {
    // u up the spine, v to the left of it, which is the player's back.
    p.moveTo(...to(-0.02, 0.135));
    p.quadraticCurveTo(...to(tall * 0.35, 0.105), ...to(tall * 0.62, 0.16));
    p.quadraticCurveTo(...to(tall * 0.92, 0.2), ...to(tall + 0.035, 0.085));
    p.lineTo(...to(tall + 0.045, -0.07));
    p.quadraticCurveTo(...to(tall * 0.92, -0.17), ...to(tall * 0.66, -0.17));
    p.quadraticCurveTo(...to(tall * 0.35, -0.125), ...to(-0.02, -0.13));
  });
  const seat = shape(hip, spine, (p, to) => {
    p.moveTo(...to(0.1, 0.14));
    p.quadraticCurveTo(...to(-0.06, 0.175), ...to(-0.13, 0.06));
    p.lineTo(...to(-0.11, -0.11));
    p.lineTo(...to(0.1, -0.135));
  });

  const neck = limb(torsoPoint(tall - 0.01, 0.01), lerp(chest, head, 0.85), 0.07, 0.058);
  const skull = new Path2D();
  // Face turned to the hoop: brow, nose, mouth, chin, jaw.
  skull.moveTo(head.x - 0.125, head.y + 0.01);
  skull.bezierCurveTo(head.x - 0.125, head.y + 0.17, head.x + 0.105, head.y + 0.18, head.x + 0.112, head.y + 0.035);
  skull.lineTo(head.x + 0.145, head.y - 0.028);
  skull.lineTo(head.x + 0.112, head.y - 0.042);
  skull.quadraticCurveTo(head.x + 0.115, head.y - 0.122, head.x + 0.048, head.y - 0.128);
  skull.quadraticCurveTo(head.x - 0.02, head.y - 0.12, head.x - 0.055, head.y - 0.085);
  skull.quadraticCurveTo(head.x - 0.125, head.y - 0.07, head.x - 0.125, head.y + 0.01);
  skull.closePath();
  const hair = new Path2D();
  hair.moveTo(head.x + 0.108, head.y + 0.06);
  hair.bezierCurveTo(head.x + 0.13, head.y + 0.17, head.x + 0.02, head.y + 0.19, head.x - 0.06, head.y + 0.165);
  hair.bezierCurveTo(head.x - 0.15, head.y + 0.135, head.x - 0.165, head.y + 0.01, head.x - 0.105, head.y - 0.055);
  hair.quadraticCurveTo(head.x - 0.07, head.y - 0.01, head.x - 0.035, head.y + 0.005);
  hair.quadraticCurveTo(head.x - 0.01, head.y + 0.07, head.x + 0.108, head.y + 0.06);
  hair.closePath();

  const trace = (ctx: CanvasRenderingContext2D, paths: Path2D[], color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    for (const path of paths) ctx.stroke(path);
  };
  /** Outline then fill a set of overlapping shapes, so only the silhouette is lined. */
  const paint = (ctx: CanvasRenderingContext2D, parts: Part[]) => {
    trace(ctx, parts.map((part) => part.path), look.outline, line * 2);
    for (const part of parts) {
      ctx.fillStyle = part.fill;
      ctx.fill(part.path);
    }
  };
  const fill = (ctx: CanvasRenderingContext2D, path: Path2D, color: string) => {
    ctx.fillStyle = color;
    ctx.fill(path);
  };
  const stroke = (ctx: CanvasRenderingContext2D, points: XY[], color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    points.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
  };

  const drawLeg = (ctx: CanvasRenderingContext2D, side: ReturnType<typeof leg>) => {
    paint(ctx, side.skin);
    paint(ctx, side.sock);
    paint(ctx, side.shoe);
    stroke(ctx, [side.sole.from, side.sole.to], look.trim, 0.034);
  };

  const number = (ctx: CanvasRenderingContext2D) => {
    const centre = torsoPoint(tall * 0.56, 0.005);
    ctx.save();
    ctx.translate(centre.x, centre.y);
    ctx.rotate(spine - Math.PI / 2);
    // Text is drawn with y down, at a size the font can render cleanly.
    ctx.scale(0.0025, -0.0025);
    ctx.font = `900 96px ${look.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = 12;
    ctx.strokeText('13', 0, 4, 108);
    ctx.fillStyle = WHITE.near;
    ctx.fillText('13', 0, 4, 108);
    ctx.restore();
  };

  return {
    behind(ctx) {
      if (look.halo) {
        const all = [farArm, far.skin, far.shoe, far.shorts, near.skin, near.shoe, near.shorts, nearArm].flatMap(
          (parts) => parts.map((part) => part.path),
        );
        trace(ctx, [...all, torso, seat, neck, skull, hair], look.halo, line * 2 + Math.max(2.4 * px, 0.04));
      }
      paint(ctx, farArm);
      drawLeg(ctx, far);
      paint(ctx, far.shorts);
      drawLeg(ctx, near);
      paint(ctx, [{ path: seat, fill: look.jersey }, ...near.shorts]);
      fill(ctx, near.stripe, look.trim);

      paint(ctx, [{ path: neck, fill: SKIN.near }]);
      paint(ctx, [{ path: torso, fill: look.jersey }]);
      // Trim: neckline, armhole and waistband.
      const collar = [torsoPoint(tall + 0.038, -0.07), torsoPoint(tall - 0.035, -0.015), torsoPoint(tall + 0.035, 0.05)];
      stroke(ctx, collar, look.trim, 0.028);
      stroke(ctx, [torsoPoint(0.02, -0.122), torsoPoint(0.045, 0), torsoPoint(0.02, 0.125)], look.trim, 0.036);
      number(ctx);

      paint(ctx, [{ path: skull, fill: SKIN.near }]);
      fill(ctx, hair, HAIR);
      // Headband, ear, eye, brow.
      ctx.save();
      ctx.clip(skull);
      stroke(ctx, [at(head.x - 0.15, head.y + 0.045), at(head.x + 0.14, head.y + 0.085)], look.trim, 0.038);
      ctx.restore();
      ctx.fillStyle = SKIN.far;
      ctx.beginPath();
      ctx.ellipse(head.x - 0.04, head.y - 0.012, 0.024, 0.036, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = HAIR;
      ctx.beginPath();
      ctx.arc(head.x + 0.066, head.y + 0.012, 0.015, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, [at(head.x + 0.042, head.y + 0.043), at(head.x + 0.096, head.y + 0.045)], HAIR, 0.015);
    },
    front(ctx) {
      paint(ctx, nearArm);
      // The jersey strap crosses the top of the shooting shoulder.
      stroke(ctx, [torsoPoint(tall + 0.035, -0.03), torsoPoint(tall - 0.085, -0.005)], look.trim, 0.03);
    },
  };
}
