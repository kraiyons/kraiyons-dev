// The board in three dimensions: builds the pieces once, then moves them. Knows
// nothing about React. Everything is placed in page pixels, y down, z up off the
// board, inside one root whose matrix is the camera's tilt.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute,
  InstancedMesh, LinearFilter, Matrix4, Mesh, Object3D, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry,
  TorusGeometry, Vector2, Vector3, Vector4,
} from 'three';
import type { IUniform, PerspectiveCamera } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { eyeFor, project, rotation, unproject } from '../../lib/board/camera';
import type { Lens, View } from '../../lib/board/camera';
import { along, join, outline, raise } from '../../lib/board/geometry';
import type { Mesh as Drawing } from '../../lib/board/geometry';
import { THICK, UNIT, hoopLines, mark } from '../../lib/board/marks';
import type { Mark } from '../../lib/board/marks';
import { PIECES, markOf, scenes, seedOf } from '../../lib/board/play';
import type { PieceId, Placed, Scene, Shape } from '../../lib/board/play';
import { leanOf, liftOf } from '../../lib/board/pose';
import { ballAt, clamp, drawnAt, ease, follow, mix, momentAt, pieceAt, plan } from '../../lib/board/timeline';
import type { Box, Mark as Span, Spot } from '../../lib/board/timeline';
import { BALL_FRAGMENT, BALL_VERTEX, INK_FRAGMENT, INK_VERTEX, SHADOW_FRAGMENT, SHADOW_VERTEX } from './shaders';

const CALM = 10;
const RAD = Math.PI / 180;
const COLUMNS: Mark[] = ['o', 'x', 'you', 'thirteen'];
const DOT = 4;
/** Seconds to draw a route again when a row asks for it. */
const RERUN = { draw: 0.75, pass: 1.5 };
/** When in the drive the ball leaves the rim, and how it falls. */
const RELEASE = 0.82;

type Rect = { x: number; y: number; w: number; h: number };
/** Where things are on the page, in page pixels. */
export type Layout = {
  shape: Shape;
  width: number;
  height: number;
  /** How far the canvas runs on above and below the screen. */
  spare: number;
  page: number;
  boxes: Box[];
  edges: [firstCourtEnds: number, lastCourtStarts: number];
  calm: Rect[];
  /** Middle of the dot in the title, and half its width. */
  dot: { x: number; y: number; r: number };
};
export type Colours = Record<'mark' | 'side' | 'lines' | 'shadow' | 'quiet' | 'ground', [r: number, g: number, b: number]>;
type State = Spot & { size: number; turn: number; lean: number; on: number };

const vec = () => new Vector3();

export class World {
  readonly root = new Group();
  /** True when the ball is sitting on the title's dot. */
  home = false;

  private layout: Layout | null = null;
  private play: Scene[] = [];
  private spans: Span[] = [];
  /** Where the scenes are drawn, after pinning. */
  private boxes: Box[] = [];
  private shared: Record<string, IUniform> = {
    uEdge: { value: new Vector2() },
    uScreen: { value: new Vector2(1, 1) },
    uCalm: { value: Array.from({ length: CALM }, () => new Vector4(-9e4, -9e4, -9e4, -9e4)) },
  };
  private tones = {
    ink: { uCourt: { value: vec() }, uCourtSide: { value: vec() }, uBoard: { value: vec() }, uBoardSide: { value: vec() } },
    paint: { uCourt: { value: vec() }, uCourtSide: { value: vec() }, uBoard: { value: vec() }, uBoardSide: { value: vec() } },
    lines: { uCourt: { value: vec() }, uCourtSide: { value: vec() }, uBoard: { value: vec() }, uBoardSide: { value: vec() } },
    net: { uCourt: { value: vec() }, uCourtSide: { value: vec() }, uBoard: { value: vec() }, uBoardSide: { value: vec() } },
    glass: { uCourt: { value: vec() }, uCourtSide: { value: vec() }, uBoard: { value: vec() }, uBoardSide: { value: vec() } },
    shadow: { uCourt: { value: vec() }, uBoard: { value: vec() } },
  };
  private pieces = new Map<PieceId, Mesh<BufferGeometry, ShaderMaterial>>();
  private shadows: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private ball: Mesh<SphereGeometry, ShaderMaterial>;
  private sets: { group: Group; routes: Map<string, Mesh<BufferGeometry, ShaderMaterial>>; hoop?: Group; net?: ShaderMaterial }[] = [];
  private kept: { dispose(): void }[] = [];
  private setKept: { dispose(): void }[] = [];
  private lean = new Map<PieceId, Vector2>();
  private lastBall: Vector3 | null = null;
  private scratch = new Object3D();
  private roll = new Quaternion();
  private axis = new Vector3();

  constructor() {
    this.root.matrixAutoUpdate = false;
    for (const id of PIECES) {
      const kind = markOf(id);
      const drawing = raise(mark(kind, UNIT, seedOf(id)), UNIT * THICK);
      const mesh = new Mesh(this.keep(solid(drawing)), this.keep(this.material(kind === 'x' ? 'paint' : 'ink', drawing.length, true)));
      mesh.renderOrder = 4;
      mesh.frustumCulled = false;
      mesh.rotation.order = 'XYZ';
      this.pieces.set(id, mesh);
      this.root.add(mesh);
      if (kind === 'x') this.lean.set(id, new Vector2());
    }

    const plane = this.keep(new PlaneGeometry(1, 1));
    const count = PIECES.length + 2;
    plane.setAttribute('cell', new InstancedBufferAttribute(new Float32Array(count * 3), 3));
    this.shadows = new InstancedMesh(
      plane,
      this.keep(
        new ShaderMaterial({
          defines: { CALM },
          uniforms: { ...this.shared, ...this.tones.shadow, uAlpha: { value: 0.34 }, uSheet: { value: this.keep(sheet()) } },
          vertexShader: SHADOW_VERTEX,
          fragmentShader: SHADOW_FRAGMENT,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          side: DoubleSide,
        }),
      ),
      count,
    );
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 2;
    this.root.add(this.shadows);

    this.ball = new Mesh(
      this.keep(new SphereGeometry(1, 32, 20)),
      this.keep(
        new ShaderMaterial({
          defines: { CALM },
          uniforms: {
            ...this.shared,
            uAlpha: { value: 1 },
            uSkin: { value: new Vector3(0.949, 0.475, 0.169) },
            uSeam: { value: new Vector3(0.063, 0.125, 0.239) },
          },
          vertexShader: BALL_VERTEX,
          fragmentShader: BALL_FRAGMENT,
          transparent: true,
        }),
      ),
    );
    this.ball.renderOrder = 5;
    this.ball.frustumCulled = false;
    this.ball.rotation.set(0.5, 0.35, -0.3);
    this.root.add(this.ball);
  }

  /** Take new measurements of the page. Rebuilds the drawings only if the shape changed. */
  measure(layout: Layout): void {
    if (this.layout?.shape !== layout.shape) this.draw(layout.shape);
    this.layout = layout;
    this.spans = plan(this.play, layout.boxes, layout.height, layout.page);
    this.boxes = layout.boxes.map((box) => ({ ...box }));
  }

  /** Slide each scene over the board so that its pin stays put on the page. */
  private place(layout: Layout, scroll: number, lens: Lens, r: ReturnType<typeof rotation>): void {
    this.play.forEach(({ pin }, k) => {
      const box = layout.boxes[k];
      const to = this.boxes[k];
      let [dx, dy] = [0, 0];
      if (pin) {
        const [x, y] = [box.left + pin.page[0] * box.scale, box.top + pin.page[1] * box.scale];
        // Let go towards the edges of the screen, where the tilt would fling it away.
        const hold = 1 - ease(clamp((Math.abs((y - scroll) / layout.height - 0.5) - 0.42) / 0.4));
        if (hold > 0) {
          const [bx, by] = unproject([x, y], 0, lens, r);
          dx = (bx - box.left - pin.board[0] * box.scale) * hold;
          dy = (by - box.top - pin.board[1] * box.scale) * hold;
        }
      }
      to.left = box.left + dx;
      to.top = box.top + dy;
      const { group } = this.sets[k];
      group.position.set(to.left, to.top, 0);
      group.scale.setScalar(box.scale);
    });
  }

  colour(court: Colours, board: Colours, paint: Colours['mark'], paintSide: Colours['mark']): void {
    const { ink, paint: orange, lines, net, glass, shadow } = this.tones;
    ink.uCourt.value.set(...court.mark);
    ink.uCourtSide.value.set(...court.side);
    ink.uBoard.value.set(...board.mark);
    ink.uBoardSide.value.set(...board.side);
    for (const key of ['uCourt', 'uBoard'] as const) orange[key].value.set(...paint);
    for (const key of ['uCourtSide', 'uBoardSide'] as const) orange[key].value.set(...paintSide);
    for (const [tone, name] of [[lines, 'lines'], [net, 'quiet'], [glass, 'ground']] as const) {
      tone.uCourt.value.set(...court[name]);
      tone.uCourtSide.value.set(...court[name]);
      tone.uBoard.value.set(...board[name]);
      tone.uBoardSide.value.set(...board[name]);
    }
    shadow.uCourt.value.set(...court.shadow);
    shadow.uBoard.value.set(...board.shadow);
  }

  /**
   * Put everything where it belongs. `scroll` is where the page is, `at` how far the
   * play has got (it eases after the page), `look` the pointer from -1 to 1, or null.
   * `runs` holds the seconds since a row asked for its route. Returns true while
   * something is still settling by itself.
   */
  update(
    camera: PerspectiveCamera,
    scroll: number,
    at: number,
    look: { x: number; y: number; on: number },
    pointer: { x: number; y: number } | null,
    runs: ReadonlyMap<string, number>,
    dpr: number,
    dt: number,
  ): boolean {
    const { layout, play } = this;
    if (!layout) return false;
    const { i, p, t } = momentAt(at, this.spans);
    const here = play[i];
    const next = t > 0 ? play[i + 1] : undefined;
    const turn = ease(t);

    // The camera looks at the middle of the screen, wherever the page is.
    const blend = (key: keyof View) => mix(here.lens.view[key], next?.lens.view[key] ?? 0, next ? turn : 0);
    const view: View = {
      pitch: blend('pitch') + look.y * 2.2,
      yaw: blend('yaw') + look.x * 3 + Math.sin(Math.PI * (t || p)) * (i % 2 ? 2.5 : -2.5),
      roll: blend('roll'),
    };
    const eye = eyeFor(layout.height);
    const lens: Lens = { view, pivot: [layout.width / 2, scroll + layout.height / 2], eye };
    const full = layout.height + layout.spare * 2;
    if (camera.position.z !== eye || camera.aspect !== layout.width / full) {
      // The same eye, seeing more above and below when the canvas is longer than the screen.
      camera.fov = (Math.atan(full / 2 / eye) * 2) / RAD;
      camera.aspect = layout.width / full;
      camera.position.set(0, 0, eye);
      camera.near = eye * 0.15;
      camera.far = eye * 5;
      camera.updateProjectionMatrix();
    }
    const r = rotation(view);
    const [px, py] = lens.pivot;
    this.root.matrix.set(
      r[0][0], r[0][1], r[0][2], -r[0][0] * px - r[0][1] * py,
      -r[1][0], -r[1][1], -r[1][2], r[1][0] * px + r[1][1] * py,
      r[2][0], r[2][1], r[2][2], -r[2][0] * px - r[2][1] * py,
      0, 0, 0, 1,
    );
    this.root.matrixWorldNeedsUpdate = true;

    this.words(layout, scroll, dpr);
    this.place(layout, scroll, lens, r);

    // Pieces.
    const states = new Map<PieceId, State>();
    let settling = false;
    const cells = this.shadows.geometry.getAttribute('cell') as InstancedBufferAttribute;
    PIECES.forEach((id, n) => {
      const mesh = this.pieces.get(id)!;
      const state = this.stateOf(id, i, p, t);
      mesh.visible = !!state && state.on > 0;
      if (!state || state.on <= 0) {
        cells.setXYZ(n, 0, 0, 0);
        return;
      }
      const slack = this.lean.get(id);
      if (slack) {
        settling = this.guard(slack, state, pointer, lens, r, dt) || settling;
        state.x += slack.x;
        state.y += slack.y;
      }
      states.set(id, state);
      const lean = leanOf(state.lean, view.pitch);
      mesh.position.set(state.x, state.y, state.z + liftOf(state.size, lean));
      mesh.rotation.set(lean, 0, state.turn * RAD);
      mesh.scale.setScalar(state.size / UNIT);
      mesh.material.uniforms.uDraw.value.x = state.on;
      this.shade(n, COLUMNS.indexOf(markOf(id)), state.x, state.y, state.z, state.size * 1.5, state.turn, state.on, cells);
    });

    // Routes and the hoop.
    this.sets.forEach((set, k) => {
      const { top, scale } = layout.boxes[k];
      const box = play[k].box;
      // Lines run far past the box, so be generous.
      set.group.visible = scroll + layout.height > top - layout.height * 1.2 && scroll < top + box.h * scale + layout.height * 1.2;
      if (!set.group.visible) return;
      const own = k < i ? 1 : k === i ? p : 0;
      // What has been played is wiped, though never quite clean.
      const faint = k < i ? 0.16 : k === i ? mix(1, 0.16, ease(clamp(t * 1.4 - 0.4))) : 1;
      for (const way of play[k].routes) {
        const mesh = set.routes.get(way.id)!;
        const run = runs.get(way.id);
        const drawn = run === undefined ? drawnAt(way.draw, own) : ease(clamp(run / RERUN.draw));
        mesh.visible = drawn > 0;
        mesh.material.uniforms.uDraw.value.x = drawn;
        mesh.material.uniforms.uAlpha.value = run === undefined ? faint : 1;
      }
      if (set.hoop) {
        const up = k === i ? 1 - ease(clamp(t * 2.2 - 0.2)) : k === i + 1 ? ease(clamp(t * 1.5 - 0.35)) : 0;
        set.hoop.visible = up > 0.01;
        set.hoop.scale.z = Math.max(0.01, up);
        for (const part of set.hoop.children) {
          const { uniforms } = (part as Mesh<BufferGeometry, ShaderMaterial>).material;
          uniforms.uAlpha.value = clamp(up * 2) * (part.userData.alpha ?? 1);
        }
      }
    });

    // The ball.
    const ball = this.ballState(i, p, t, states, lens, r, runs);
    this.spin(ball);
    this.ball.position.set(ball.x, ball.y, ball.z);
    this.ball.scale.setScalar(ball.size);
    this.shade(PIECES.length, DOT, ball.x, ball.y, Math.max(0, ball.z - ball.size), ball.size * 2.6, 0, 1, cells);
    this.home = ball.home;

    const work = play.findIndex((s) => s.hoop);
    const set = this.sets[work];
    const hoop = play[work]?.hoop;
    if (set?.net && hoop) {
      const box = this.boxes[work];
      const drop = hoop.z * box.scale - ball.z;
      const near = Math.hypot(ball.x - box.left - hoop.x * box.scale, ball.y - box.top - hoop.y * box.scale) < hoop.r * box.scale;
      set.net.uniforms.uSway.value = near ? Math.sin(Math.PI * clamp(drop / (hoop.r * 2.4 * box.scale))) * 0.5 : 0;
      this.shade(PIECES.length + 1, 0, box.left + hoop.x * box.scale, box.top + hoop.y * box.scale, 90 * box.scale, hoop.r * 2.7 * box.scale, 0, set.hoop?.visible && set.group.visible ? set.hoop.scale.z * 0.7 : 0, cells);
    }
    cells.needsUpdate = true;
    this.shadows.instanceMatrix.needsUpdate = true;
    return settling;
  }

  dispose(): void {
    for (const thing of [...this.kept, ...this.setKept]) thing.dispose();
    this.shadows.dispose();
    this.root.clear();
  }

  /** A piece at this moment, on the page. */
  private stateOf(id: PieceId, i: number, p: number, t: number): State | null {
    const here = this.play[i];
    const a = here.pieces.find((q) => q.id === id);
    const next = t > 0 ? this.play[i + 1] : undefined;
    const b = next?.pieces.find((q) => q.id === id);
    if (!next) return a ? this.put(i, a, pieceAt(here, a, p), 1) : null;
    if (a && !b) return this.put(i, a, pieceAt(here, a, 1), 1 - clamp(t * 2.4));
    if (!a && b) return this.put(i + 1, b, pieceAt(next, b, 0), clamp((t - 0.45) * 1.9));
    if (!a || !b) return null;
    if (next.afresh.includes(id)) {
      return t < 0.5 ? this.put(i, a, pieceAt(here, a, 1), 1 - clamp(t * 2.4)) : this.put(i + 1, b, pieceAt(next, b, 0), clamp((t - 0.55) * 2.3));
    }

    const exit = here.exits[id];
    const from = this.put(i, a, exit ? follow(here, a, exit, ease(clamp(t / 0.55))) : pieceAt(here, a, 1), 1);
    const to = this.put(i + 1, b, pieceAt(next, b, 0), 1);
    const e = ease(exit ? clamp((t - 0.45) / 0.55) : t);
    const v = (key: keyof State) => mix(from[key], to[key], e);
    return { x: v('x'), y: v('y'), z: v('z') + Math.sin(Math.PI * e) * v('size') * 0.35, size: v('size'), turn: v('turn'), lean: v('lean'), on: 1 };
  }

  private put(i: number, piece: Placed, spot: Spot, on: number): State {
    const { left, top, scale } = this.boxes[i];
    return {
      x: left + spot.x * scale, y: top + spot.y * scale, z: spot.z * scale,
      size: piece.size * scale, turn: piece.turn, lean: piece.lean, on,
    };
  }

  private ballState(
    i: number, p: number, t: number, states: Map<PieceId, State>, lens: Lens, r: ReturnType<typeof rotation>, runs: ReadonlyMap<string, number>,
  ): Spot & { size: number; home: boolean } {
    const at = (k: number, q: number): Spot & { size: number; home: boolean } => {
      const scene = this.play[k];
      const { left, top, scale } = this.boxes[k];
      const spot = ballAt(scene, q);
      const out = { x: left + spot.x * scale, y: top + spot.y * scale, z: spot.z * scale, size: scene.ballRadius * scale, home: false };
      const run = scene.id === 'services' ? runs.get('row2') : undefined;
      if (run !== undefined && run < RERUN.pass) {
        // Out to the row along the pass, and back.
        const way = scene.routes.find((w) => w.id === 'row2')!;
        const f = run / RERUN.pass;
        const g = ease(f < 0.5 ? f * 2 : 2 - f * 2);
        const [x, y] = along(way.path, g * 0.9);
        const on = clamp(g * 5);
        out.x = mix(out.x, left + x * scale, on);
        out.y = mix(out.y, top + y * scale, on);
        out.z += Math.sin(Math.PI * g) * 26 * scale;
      }
      if (scene.hoop && q > RELEASE) {
        // Straight down through the net, then on to the dot.
        const { dot } = this.layout!;
        const f = (q - RELEASE) / (1 - RELEASE);
        const size = dot.r;
        const [dx, dy, dz] = unproject([dot.x, dot.y], size * 0.4, lens, r);
        const under = (scene.hoop.z - scene.hoop.r * 1.9) * scale;
        if (f < 0.5) out.z = mix(out.z, under, (f * 2) ** 1.5);
        else {
          const g = (f - 0.5) * 2;
          out.x = mix(out.x, dx, g);
          out.y = mix(out.y, dy, g);
          out.z = mix(under, dz, g * g);
          out.size = mix(out.size, size, g);
          out.home = f >= 0.985;
        }
      }
      return out;
    };
    if (t <= 0) return at(i, p);
    const from = at(i, 1);
    const to = at(i + 1, 0);
    const [a, b] = [this.play[i].ball.at(-1)!, this.play[i + 1].ball[0]];
    const e = ease(t);
    if (a.with && a.with === b.with) {
      // Carried: stays on its player, bouncing.
      const player = states.get(a.with);
      if (player) {
        const [dx, dy] = b.off ?? [0, 0];
        const size = mix(from.size, to.size, e);
        const bob = Math.abs(Math.cos(Math.PI * 3 * t));
        return { x: player.x + dx * player.size, y: player.y + dy * player.size, z: size + (mix(from.z, to.z, e) - size) * bob + Math.sin(Math.PI * t) * size * 1.4 * bob, size, home: false };
      }
    }
    return {
      x: mix(from.x, to.x, e), y: mix(from.y, to.y, e),
      z: mix(from.z, to.z, e) + Math.sin(Math.PI * t) * from.size * 5, size: mix(from.size, to.size, clamp(e * 3)), home: false,
    };
  }

  /** Help defence: an X slides towards the pointer, but never leaves its man. */
  private guard(slack: Vector2, state: State, pointer: { x: number; y: number } | null, lens: Lens, r: ReturnType<typeof rotation>, dt: number): boolean {
    let [wx, wy] = [0, 0];
    if (pointer) {
      const seen = project([state.x, state.y, state.z], lens, r);
      const [dx, dy] = [pointer.x - seen.x, pointer.y + lens.pivot[1] - this.layout!.height / 2 - seen.y];
      const d = Math.hypot(dx, dy) || 1;
      const reach = state.size * 0.34 * clamp(1.25 - d / (state.size * 5)) * clamp(d / 60);
      [wx, wy] = [(dx / d) * reach, (dy / d) * reach];
    }
    const k = 1 - Math.exp(-7 * dt);
    slack.x += (wx - slack.x) * k;
    slack.y += (wy - slack.y) * k;
    if (Math.hypot(wx - slack.x, wy - slack.y) > 0.15) return true;
    slack.set(wx, wy);
    return false;
  }

  private spin(to: Spot & { size: number }): void {
    if (this.lastBall) {
      const [dx, dy] = [to.x - this.lastBall.x, to.y - this.lastBall.y];
      const d = Math.hypot(dx, dy);
      if (d > 0.01) {
        this.axis.set(-dy / d, dx / d, 0);
        this.ball.quaternion.premultiply(this.roll.setFromAxisAngle(this.axis, Math.min(0.5, (d / to.size) * 0.35)));
      }
    }
    (this.lastBall ??= vec()).set(to.x, to.y, to.z);
  }

  private shade(n: number, column: number, x: number, y: number, z: number, size: number, turn: number, strength: number, cells: InstancedBufferAttribute): void {
    const o = this.scratch;
    o.position.set(x + z * 0.3 + 3, y + z * 0.5 + 5, 0);
    o.rotation.set(0, 0, turn * RAD);
    o.scale.set(size, size, 1);
    o.updateMatrix();
    this.shadows.setMatrixAt(n, o.matrix);
    cells.setXYZ(n, column, clamp(z / (size * 0.4 + 1)), strength * (1 - clamp(z / (size * 4)) * 0.6));
  }

  /** Which ground and which words are where on the screen now. */
  private words(layout: Layout, scroll: number, dpr: number): void {
    const { uEdge, uScreen, uCalm } = this.shared;
    // From the top of the canvas.
    const top = scroll - layout.spare;
    const full = layout.height + layout.spare * 2;
    uEdge.value.set(layout.edges[0] - top, layout.edges[1] - top);
    uScreen.value.set(full, dpr);
    const seen = layout.calm.filter((c) => c.y + c.h > top - 20 && c.y < top + full + 20).slice(0, CALM);
    (uCalm.value as Vector4[]).forEach((v, k) => {
      const c = seen[k];
      if (c) v.set(c.x, c.y - top, c.x + c.w, c.y + c.h - top);
      else v.set(-9e4, -9e4, -9e4, -9e4);
    });
  }

  private material(tone: 'ink' | 'paint' | 'lines' | 'net' | 'glass', drawn: number, raised: boolean, defines: Record<string, number> = {}): ShaderMaterial {
    return new ShaderMaterial({
      defines: { CALM, ...(raised ? { RAISED: 1 } : {}), ...defines },
      uniforms: { ...this.shared, ...this.tones[tone], uAlpha: { value: 1 }, uDraw: { value: new Vector2(1, drawn) } },
      vertexShader: INK_VERTEX,
      fragmentShader: INK_FRAGMENT,
      transparent: true,
      depthWrite: raised,
      side: DoubleSide,
    });
  }

  private keep<T extends { dispose(): void }>(thing: T, forSet = false): T {
    (forSet ? this.setKept : this.kept).push(thing);
    return thing;
  }

  /** Lines, routes and hoop for one shape of the page. */
  private draw(shape: Shape): void {
    for (const { group } of this.sets) this.root.remove(group);
    for (const thing of this.setKept.splice(0)) thing.dispose();
    this.play = scenes(shape);
    this.sets = this.play.map((scene) => {
      const group = new Group();
      const add = (drawing: Drawing, tone: 'ink' | 'paint' | 'lines', order: number) => {
        const mesh = new Mesh(this.keep(solid(drawing), true), this.keep(this.material(tone, drawing.length, false), true));
        mesh.renderOrder = order;
        mesh.frustumCulled = false;
        mesh.material.depthTest = false;
        group.add(mesh);
        return mesh;
      };
      if (scene.lines.length) add(join(scene.lines.map((s) => raise([s], 0))), 'lines', 0);
      const routes = new Map(scene.routes.map((way) => [way.id, add(raise(way.strokes, 0), way.tone, 1)]));
      const made = scene.hoop && this.hoop(scene);
      if (made) group.add(made.hoop);
      this.root.add(group);
      return { group, routes, ...made };
    });
  }

  private hoop(scene: Scene): { hoop: Group; net: ShaderMaterial } {
    const spec = scene.hoop!;
    const h = hoopLines(spec);
    const k = spec.r / 66;
    const hoop = new Group();
    const add = (parts: BufferGeometry[], tone: 'ink' | 'paint' | 'net' | 'glass' | 'lines', order: number, defines = {}) => {
      const geometry = this.keep(mergeGeometries(parts)!, true);
      for (const part of parts) part.dispose();
      geometry.setAttribute('ink', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3));
      const mesh = new Mesh(geometry, this.keep(this.material(tone, 1, true, defines), true));
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      hoop.add(mesh);
      return mesh.material;
    };
    const path = (pts: readonly (readonly [number, number, number])[], radius: number, sides = 8) =>
      pts.slice(1).map((b, i) => rod(pts[i], b, radius, sides));
    add(path(h.pole, 6 * k), 'lines', 3);
    const [a, , c] = h.board;
    const pane = new PlaneGeometry(c[0] - a[0], c[2] - a[2]).rotateX(Math.PI / 2).translate(spec.x, a[1] - 1, (a[2] + c[2]) / 2);
    add([pane], 'glass', 3).depthWrite = false;
    hoop.children[hoop.children.length - 1].userData.alpha = 0.72;
    add(path(h.board, 4.5 * k), 'ink', 4);
    const rim = new TorusGeometry(spec.r, 4.6 * k, 10, 44).translate(spec.x, spec.y, spec.z);
    add([rim, ...path(h.neck, 6 * k), ...path(h.target, 3 * k)], 'paint', 4);
    const net = add(h.net.flatMap(([p, q]) => path([p, q], 1.3 * k, 4)), 'net', 4, { SWAY: 1 });
    net.uniforms.uSway = { value: 0 };
    net.uniforms.uRing = { value: new Vector4(spec.x, spec.y, spec.z, spec.r) };
    return { hoop, net };
  }
}

function solid(m: Drawing): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3));
  g.setAttribute('normal', new BufferAttribute(m.normal, 3));
  g.setAttribute('ink', new BufferAttribute(m.ink, 3));
  g.setIndex(new BufferAttribute(m.index, 1));
  return g;
}

function rod(a: readonly [number, number, number], b: readonly [number, number, number], radius: number, sides: number): BufferGeometry {
  const [from, to] = [new Vector3(...a), new Vector3(...b)];
  const way = to.clone().sub(from);
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way.clone().normalize());
  return new CylinderGeometry(radius, radius, way.length() + radius, sides, 1)
    .applyMatrix4(new Matrix4().compose(from.add(to).multiplyScalar(0.5), turn, new Vector3(1, 1, 1)));
}

/** Blurred outlines of every kind of mark, and a ball: sharp in the top row, soft below. */
function sheet(): CanvasTexture {
  const CELL = 128;
  const canvas = document.createElement('canvas');
  canvas.width = CELL * 5;
  canvas.height = CELL * 2;
  const ctx = canvas.getContext('2d')!;
  // Draw off the canvas and keep only the shadow: works where ctx.filter does not.
  const AWAY = 4000;
  ctx.shadowColor = '#000';
  ctx.shadowOffsetX = AWAY;
  for (const [row, blur] of [[0, 6], [1, 16]]) {
    ctx.shadowBlur = blur;
    for (let column = 0; column <= DOT; column++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(column * CELL, row * CELL, CELL, CELL);
      ctx.clip();
      ctx.translate((column + 0.5) * CELL - AWAY, (row + 0.5) * CELL);
      ctx.beginPath();
      if (column === DOT) ctx.arc(0, 0, CELL * 0.3, 0, Math.PI * 2);
      else {
        for (const stroke of mark(COLUMNS[column], CELL / 1.5, 1)) {
          outline(stroke).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
        }
      }
      ctx.fill();
      ctx.restore();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.flipY = true;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}
