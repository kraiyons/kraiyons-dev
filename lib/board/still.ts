// A scene as SVG markup, seen through the same camera as the WebGL version. Runs
// on the server only. Colours are classes, so the page's theme sets them.
import { project, rotation } from './camera.ts';
import type { Vec } from './camera.ts';
import { outline, random } from './geometry.ts';
import type { Pt, Stroke } from './geometry.ts';
import { THICK, UNIT, hoopLines, mark, route } from './marks.ts';
import { seedOf } from './play.ts';
import { leanOf, liftOf } from './pose.ts';
import type { Placed, Scene } from './play.ts';
import { ballAt, pieceAt } from './timeline.ts';

const RAD = Math.PI / 180;
const n = (v: number) => String(Math.round(v * 10) / 10);
const line = (pts: readonly Pt[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
/**
 * A closed outline, curving through the middle of each edge. Whole numbers in tenths
 * of a pixel, each measured from the last, because the page carries hundreds of these.
 */
const loop = (pts: readonly Pt[]) => {
  let [px, py] = [0, 0];
  const to = (x: number, y: number, move = true): string => {
    const [ix, iy] = [Math.round(x * 10), Math.round(y * 10)];
    const text = `${ix - px} ${iy - py}`.replace(' -', '-');
    if (move) [px, py] = [ix, iy];
    return text;
  };
  const mid = (i: number): Pt => {
    const [a, b] = [pts[i % pts.length], pts[(i + 1) % pts.length]];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const start = `M${to(...mid(pts.length - 1))}`;
  // Subpaths follow one another, so each starts from 0, 0.
  const curves = pts.map(([x, y], i) => `${to(x, y, false)} ${to(...mid(i))}`.replace(/ -/g, '-'));
  return `${start}q${curves.join(' ').replace(/ -/g, '-')}z`;
};
/** Fewer points along a stroke: the curve makes up for them. */
const few = (stroke: Stroke, keep = 2): Stroke => stroke.filter((_, i) => i % keep === 0 || i === stroke.length - 1 || stroke.length < 7);
const FINE = 'transform="scale(.1)"';

export function still(scene: Scene): string {
  const { lens } = scene;
  const r = rotation(lens.view);
  const see = (p: Vec): Pt => {
    const { x, y } = project(p, lens, r);
    return [x, y];
  };
  const flat = (pts: readonly Pt[], z = 0) => pts.map(([x, y]) => see([x, y, z]));
  const out: string[] = [];

  const mask = `calm-${scene.id}-${scene.box.w}`;
  if (scene.calm.length) {
    const rects = scene.calm.map((c) => `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}"/>`).join('');
    out.push(`<mask id="${mask}" maskUnits="userSpaceOnUse" x="-200" y="-200" width="${scene.box.w + 400}" height="${scene.box.h + 400}"><path fill="#fff" d="M-200-200h${scene.box.w + 400}v${scene.box.h + 400}h-${scene.box.w + 400}z"/>${rects}</mask>`);
  }
  if (scene.lines.length) out.push(`<g${scene.calm.length ? ` mask="url(#${mask})"` : ''}><path class="lines" ${FINE} d="${scene.lines.map((s) => loop(flat(outline(few(s, 3), 2)))).join('')}"/></g>`);

  for (const tone of ['ink', 'paint'] as const) {
    const strokes = scene.routes.filter((w) => w.tone === tone).flatMap((w) => w.strokes);
    if (strokes.length) out.push(`<path class="route ${tone}" ${FINE} d="${strokes.map((s) => loop(flat(outline(few(s), 3)))).join('')}"/>`);
  }

  const placed = scene.pieces
    .map((piece) => ({ piece, at: pieceAt(scene, piece, scene.still) }))
    .sort((a, b) => a.at.y - b.at.y);
  const ball = ballAt(scene, scene.still);
  const shade = placed.map(({ piece, at }) => shadow(piece, at.x, at.y, at.z)).join('');
  out.push(`<g class="shadow">${shade}${spot(ball.x, ball.y, ball.z, scene.ballRadius)}</g>`);

  if (scene.hoop) out.push(hoop());
  for (const { piece, at } of placed) out.push(raised(piece, at.x, at.y, at.z));
  out.push(sphere());

  return out.join('');

  function shadow(piece: Placed, x: number, y: number, z: number): string {
    const strokes = mark(piece.mark, UNIT, seedOf(piece.id));
    const c = (Math.cos(piece.turn * RAD) * piece.size) / UNIT;
    const s = (Math.sin(piece.turn * RAD) * piece.size) / UNIT;
    const d = strokes
      .map((stroke) =>
        line(
          stroke
            .filter((_, i) => i % 2 === 0 || i === stroke.length - 1)
            .map((p) => see([x + p.x * c - p.y * s + z * 0.3 + 4, y + p.x * s + p.y * c + z * 0.5 + 6, 0])),
        ),
      )
      .join('');
    return `<path d="${d}" stroke-width="${n(piece.size * 0.15)}"/>`;
  }

  function spot(x: number, y: number, z: number, radius: number): string {
    const p = project([x + z * 0.3, y + z * 0.5, 0], lens, r);
    return `<ellipse cx="${n(p.x)}" cy="${n(p.y)}" rx="${n(radius * 0.8 * p.k)}" ry="${n(radius * 0.8 * p.k * r[1][1])}"/>`;
  }

  function raised(piece: Placed, x: number, y: number, z: number): string {
    const lean = leanOf(piece.lean, lens.view.pitch);
    const lift = z + liftOf(piece.size, lean);
    const [c, s] = [Math.cos(piece.turn * RAD), Math.sin(piece.turn * RAD)].map((v) => (v * piece.size) / UNIT);
    const [cl, sl] = [Math.cos(lean), Math.sin(lean)];
    const put = (px: number, py: number, h: number): Pt => {
      const [u, v] = [px * c - py * s, px * s + py * c];
      return see([x + u, y + v * cl - h * sl, lift + v * sl + h * cl]);
    };
    const thick = piece.size * THICK;
    const d = mark(piece.mark, UNIT, seedOf(piece.id))
      .map((stroke) => loop(outline(few(stroke), 4).map(([px, py]) => put(px, py, thick))))
      .join('');
    const [top, base] = [put(0, 0, thick), put(0, 0, 0)];
    const id = `${scene.id[0]}${scene.box.w}${piece.id}`;
    const layers = [1, 0.75, 0.5, 0.25]
      .map((k) => `<use href="#${id}" x="${n((base[0] - top[0]) * k)}" y="${n((base[1] - top[1]) * k)}"/>`)
      .join('');
    const tone = piece.mark === 'x' ? 'paint' : 'ink';
    return `<g class="mark ${tone}"><g class="side">${layers}</g><path id="${id}" ${FINE} d="${d}"/></g>`;
  }

  function sphere(): string {
    const p = project([ball.x, ball.y, ball.z], lens, r);
    return `<g class="ball" transform="translate(${n(p.x)} ${n(p.y)}) scale(${Math.round(scene.ballRadius * p.k * 10) / 100}) rotate(-18)">${BALL}</g>`;
  }

  function hoop(): string {
    const h = hoopLines(scene.hoop!);
    const path = (pts: readonly Vec[]) => line(pts.map(see));
    const k = scene.hoop!.r / 66;
    const w = (v: number) => `stroke-width="${n(v * k)}"`;
    return (
      `<g class="hoop"><path class="pole" ${w(13)} d="${path(h.pole)}"/><path class="glass" ${w(8)} d="${path(h.board)}"/>` +
      `<path class="target" ${w(6)} d="${path(h.target)}"/><path class="net" ${w(2.4)} d="${h.net.map((e) => path(e)).join('')}"/>` +
      `<path class="rim" ${w(9)} d="${path(h.neck)}${path(h.rim)}"/></g>`
    );
  }
}

/** A ball ten units in radius. */
export const BALL =
  '<circle class="skin" r="10"/><path class="shine" d="M-7.4 -3.6A8.2 8.2 0 0 1 -1.2 -8.1"/>' +
  '<path class="seam" d="M0 -10V10M-10 0H10M-6.6 -7.5C-1.6 -4 -1.6 4 -6.6 7.5M6.6 -7.5C1.6 -4 1.6 4 6.6 7.5"/><circle class="edge" r="10"/>';

/** Old plays, wiped but still faintly there, with the sweeps of the eraser over them. */
export function ghosts(): string {
  const old = (x: string, y: string, turn: number, body: string) =>
    `<svg x="${x}" y="${y}" overflow="visible"><g transform="rotate(${turn})">${body}</g></svg>`;
  const shape = (kind: 'o' | 'x', size: number, seed: number, dx: number, dy: number) =>
    `<path class="old" ${FINE} d="${mark(kind, size, seed)
      .map((s) => loop(outline(few(s), 3).map(([x, y]) => [x + dx, y + dy])))
      .join('')}"/>`;
  const run = (kind: 'cut' | 'pass' | 'dribble' | 'screen', pts: Pt[], seed: number) =>
    `<path class="old" ${FINE} d="${route(kind, pts, 8, seed).strokes.map((s) => loop(outline(few(s), 3))).join('')}"/>`;
  // An eraser goes back and forth without lifting.
  const wipe = (w: number, h: number, passes: number, seed: number) => {
    const rnd = random(seed);
    const pts: Pt[] = Array.from({ length: passes }, (_, i) => [
      (i % 2 ? w : 0) + (rnd() - 0.5) * 60,
      (h * i) / (passes - 1) + (rnd() - 0.5) * 20,
    ]);
    const d = pts.map(([x, y], i) => {
      if (!i) return `M${n(x)} ${n(y)}`;
      const [px, py] = pts[i - 1];
      return `Q${n((px + x) / 2 + 20)} ${n((py + y) / 2 - 46)} ${n(x)} ${n(y)}`;
    });
    return `<path class="wipe" d="${d.join('')}"/><path class="streak" d="${d.join('')}"/>`;
  };
  return [
    old('44%', '1.5%', -6, shape('o', 90, 21, 0, 0) + run('cut', [[60, 10], [200, -20], [330, 60]], 5) + shape('x', 80, 22, 250, 110) + wipe(420, 170, 6, 3)),
    old('62%', '17%', 4, wipe(520, 210, 7, 8)),
    old('8%', '30%', -8, shape('x', 84, 23, 40, 60) + run('screen', [[90, 60], [210, 90]], 9) + wipe(330, 200, 6, 5)),
    old('70%', '46%', -5, shape('o', 100, 24, 260, 120) + run('pass', [[190, 120], [60, 60], [-90, 90]], 7) + wipe(420, 220, 7, 11)),
    old('12%', '66%', 5, wipe(480, 190, 6, 14)),
    old('52%', '76%', -7, shape('x', 90, 25, 60, 30) + run('dribble', [[120, 30], [300, 60]], 11) + wipe(430, 180, 6, 17)),
  ].join('');
}
