// Side-on basketball physics. Pure: no DOM. Metres, seconds, y points up.

export type Shot = { angleDeg: number; power: number };
/** x, y is the centre of the rim opening. */
export type Hoop = { x: number; y: number };
export type Surface = 'rim' | 'board';
export type Outcome = {
  made: boolean;
  /**
   * Where the ball was heading when it came down to rim height, measured from the
   * centre of the rim: positive is long, negative is short. After a bounce off the
   * rim or board this is the unobstructed path from just before the first touch.
   * Null if the ball never got up to rim height.
   */
  missBy: number | null;
  touched: Surface | null;
};

export type Ball = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  made: boolean;
  missBy: number | null;
  touched: Surface | null;
  /** Went up through the hoop from underneath, so it cannot count. */
  spoiled: boolean;
  /** The result (made, missBy) is final. The ball may still be moving. */
  done: boolean;
};

export const GRAVITY = 9.81;
export const DT = 1 / 240;
export const BALL_R = 0.2;
export const RIM_R = 0.43;
export const RIM_TUBE = 0.03;
/** Backboard face, measured from the rim centre. */
export const BOARD_GAP = RIM_R + 0.08;
export const BOARD_BELOW = 0.12;
export const BOARD_ABOVE = 0.95;
/** The set point of a 1.9 m player: just above and in front of the forehead. */
export const RELEASE = { x: 0, y: 2.15 };
export const HOOP_RANGE = { minX: 3.6, maxX: 5.6, minY: 2.9, maxY: 3.25 };
export const MIN_SPEED = 4;
export const MAX_SPEED = 11;
export const MIN_ANGLE = 15;
export const MAX_ANGLE = 80;

const RIM_BOUNCE = 0.5;
const BOARD_BOUNCE = 0.55;
const FLOOR_BOUNCE = 0.62;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function velocity(shot: Shot): { vx: number; vy: number } {
  const speed = MIN_SPEED + clamp(shot.power, 0, 1) * (MAX_SPEED - MIN_SPEED);
  const a = (clamp(shot.angleDeg, MIN_ANGLE, MAX_ANGLE) * Math.PI) / 180;
  return { vx: speed * Math.cos(a), vy: speed * Math.sin(a) };
}

export function launch(shot: Shot): Ball {
  return {
    x: RELEASE.x,
    y: RELEASE.y,
    ...velocity(shot),
    t: 0,
    made: false,
    missBy: null,
    touched: null,
    spoiled: false,
    done: false,
  };
}

/** Horizontal position where a free-flying ball comes down through `height`. */
function descendingX(x: number, y: number, vx: number, vy: number, height: number): number | null {
  const disc = vy * vy + 2 * GRAVITY * (y - height);
  if (disc < 0) return null;
  const t = (vy + Math.sqrt(disc)) / GRAVITY;
  return t < 0 ? null : x + vx * t;
}

/** missBy for a shot as if nothing were in the way. */
export function freeMiss(shot: Shot, hoop: Hoop): number | null {
  const { vx, vy } = velocity(shot);
  const x = descendingX(RELEASE.x, RELEASE.y, vx, vy, hoop.y);
  return x === null ? null : x - hoop.x;
}

/** Bounce the ball off the nearest point (px, py) if it overlaps. */
function bounce(b: Ball, px: number, py: number, radius: number, restitution: number): boolean {
  const dx = b.x - px;
  const dy = b.y - py;
  const dist = Math.hypot(dx, dy);
  const min = BALL_R + radius;
  if (dist >= min || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  b.x = px + nx * min;
  b.y = py + ny * min;
  const along = b.vx * nx + b.vy * ny;
  if (along < 0) {
    b.vx -= (1 + restitution) * along * nx;
    b.vy -= (1 + restitution) * along * ny;
  }
  return true;
}

/** Advance one fixed timestep. Returns a new ball; the input is not changed. */
export function step(ball: Ball, hoop: Hoop, dt: number = DT): Ball {
  const b: Ball = { ...ball };
  b.vy -= GRAVITY * dt;
  b.x += ball.vx * dt;
  b.y += (ball.vy + b.vy) * 0.5 * dt;
  b.t += dt;

  // Collisions. A made ball is inside the net and only feels the floor.
  if (!b.made) {
    const before = { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
    const boardX = hoop.x + BOARD_GAP;
    const boardY = clamp(b.y, hoop.y - BOARD_BELOW, hoop.y + BOARD_ABOVE);
    let hit: Surface | null = null;
    if (bounce(b, boardX, boardY, 0, BOARD_BOUNCE)) hit = 'board';
    if (bounce(b, hoop.x - RIM_R, hoop.y, RIM_TUBE, RIM_BOUNCE)) hit = 'rim';
    if (bounce(b, hoop.x + RIM_R, hoop.y, RIM_TUBE, RIM_BOUNCE)) hit = 'rim';
    if (hit && !b.touched) {
      b.touched = hit;
      if (b.missBy === null) {
        const x = descendingX(before.x, before.y, before.vx, before.vy, hoop.y);
        if (x !== null) b.missBy = x - hoop.x;
      }
    }
  }

  const inside = Math.abs(b.x - hoop.x) < RIM_R;
  if (ball.y < hoop.y && b.y >= hoop.y && inside) b.spoiled = true;
  if (ball.y >= hoop.y && b.y < hoop.y) {
    if (b.missBy === null) b.missBy = b.x - hoop.x;
    if (inside && !b.spoiled) {
      b.made = true;
      b.done = true;
    }
  }

  // The net catches the ball and lets it fall more or less straight.
  if (b.made && b.y > hoop.y - 0.6) {
    b.vx = b.vx * 0.9 + (hoop.x - b.x) * 0.6;
    b.vy = Math.max(b.vy, -3);
  }

  if (b.y < BALL_R) {
    b.y = BALL_R;
    b.vy = Math.abs(b.vy) * FLOOR_BOUNCE;
    b.vx *= 0.85;
    b.done = true;
  }
  if (b.t > 6 || b.x > 12 || b.x < -4) b.done = true;
  return b;
}

/** Run a shot to its result. */
export function simulate(shot: Shot, hoop: Hoop): Outcome {
  let b = launch(shot);
  while (!b.done) b = step(b, hoop);
  return { made: b.made, missBy: b.missBy, touched: b.touched };
}

/**
 * A helping hand for people (never for the agent): if a shot is close, and a small
 * change of power would drop it, make that change. It never turns a make into a miss.
 */
export function assist(shot: Shot, hoop: Hoop): Shot {
  const raw = freeMiss(shot, hoop);
  if (raw === null || Math.abs(raw) > 0.7 || simulate(shot, hoop).made) return shot;
  const target = raw * 0.2;
  let lo = clamp(shot.power - 0.2, 0, 1);
  let hi = clamp(shot.power + 0.2, 0, 1);
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const miss = freeMiss({ angleDeg: shot.angleDeg, power: mid }, hoop);
    if (miss === null || miss < target) lo = mid;
    else hi = mid;
  }
  const helped = { angleDeg: shot.angleDeg, power: (lo + hi) / 2 };
  return simulate(helped, hoop).made ? helped : shot;
}

/** A new hoop position, noticeably different from the previous one. */
export function nextHoop(previous: Hoop, random: () => number = Math.random): Hoop {
  const { minX, maxX, minY, maxY } = HOOP_RANGE;
  const span = maxX - minX;
  // Shift along the range by 35% to 65% of it, wrapping around.
  const x = minX + ((previous.x - minX + span * (0.35 + 0.3 * random())) % span);
  return { x, y: minY + (maxY - minY) * random() };
}
