// The court as a small stage set behind the card's window. Takes the same scene as
// draw.ts and puts the ball and the hoop on the same pixels; everything in front of
// or behind them shifts a little as the eye moves. Knows nothing about React.
import {
  AlwaysDepth, CanvasTexture, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearSRGBColorSpace,
  Matrix4, Mesh,
  Object3D, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Quaternion, Scene as Stage, ShaderMaterial, SphereGeometry, Vector3,
  Vector4, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import type { BufferGeometry } from 'three';
import { BALL_R } from '../../lib/game/physics.ts';
import { frustum } from '../../lib/game/view.ts';
import type { Camera } from '../../lib/game/view.ts';
import type { Palette, Scene } from './draw.ts';
import { Figurine } from './figurine.ts';
import { RIM_Y, basket, estate, floor, glass, ground, net, post } from './set.ts';
import { TONES, ballMaterial, bar, cast, caster, fuse, toy, uniforms } from './solids.ts';
import type { Tone } from './solids.ts';

/** Where the eye rests, and how far it follows the pointer and the ball. */
const EYE = { x: 1.5, y: 4.7, z: 10 };
const DRIFT = { x: 1.1, y: 0.5, ball: 0.24 };
const [NEAR, FAR] = [1, 70];
const DOTS = 90;
const CASTS = 1;

type RGB = [r: number, g: number, b: number];
const rgb = (value: string): RGB => {
  const { r, g, b } = new Color().setStyle(value, 'srgb-linear');
  return [r, g, b];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;

export class Court3D {
  /** The canvas on the page. Browsers flicker when a WebGL canvas turns over with the card, so ours stays off the page and is copied. */
  private holder: HTMLCanvasElement;
  private canvas = document.createElement('canvas');
  private renderer: WebGLRenderer;
  private stage = new Stage();
  private camera = new PerspectiveCamera();
  private above = new OrthographicCamera();
  private shadows = new WebGLRenderTarget(320, 192, { depthBuffer: false, minFilter: LinearFilter });
  private caster = caster();
  private shared = uniforms();
  private swish = { value: { x: 0, y: 0 } };
  private half = new Group();
  private basket = new Group();
  private post: Mesh;
  private ball: Mesh;
  private guard: Figurine;
  private dots: InstancedMesh;
  private miss: Mesh;
  private glass: ShaderMaterial;
  private number: { mesh: InstancedMesh; face: ShaderMaterial };
  private kept: { dispose(): void }[] = [];

  private view: Camera | null = null;
  private scene: Scene | null = null;
  private eye = { ...EYE };
  private pointer = { x: 0, y: 0 };
  /** The hoop slides to its next spot. */
  private hoopAt: { x: number; y: number } | null = null;
  private seen = true;
  private queued = false;
  private frame = 0;
  private last = 0;
  /** How far it has faded in over the flat court, from 0 to 1. */
  private arrived = 0;
  private observer: IntersectionObserver;
  private onLost: () => void;

  /** Throws if there is no WebGL after all. */
  constructor(holder: HTMLCanvasElement, onLost: () => void) {
    this.holder = holder;
    this.onLost = onLost;
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    // Colours are the page's own numbers and go out untouched, as on the board.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.camera.matrixAutoUpdate = false;
    this.above.layers.set(CASTS);

    const solid = this.keep(toy(this.shared));
    const flat = this.keep(toy(this.shared, { FLOOR: 1 }));
    const add = (shape: BufferGeometry, material: ShaderMaterial, to: Object3D = this.stage, casts = false) => {
      const mesh = new Mesh(this.keep(shape), material);
      mesh.frustumCulled = false;
      if (casts) mesh.layers.enable(CASTS);
      to.add(mesh);
      return mesh;
    };
    add(ground(), flat);
    add(estate(), solid);
    this.stage.add(this.half);
    add(floor(), flat, this.half);
    this.post = add(post(), solid, this.half, true);
    this.half.add(this.basket);
    add(basket(), solid, this.basket, true);
    const swaying = this.keep(toy({ ...this.shared, uSwish: this.swish }, { NET: 1 }));
    // Casts nothing: strands this thin only leave streaks.
    add(net(), swaying, this.basket);
    this.glass = this.keep(
      new ShaderMaterial({
        uniforms: { uTint: { value: new Vector4() } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Clear, with one slanted glint.
        fragmentShader: `uniform vec4 uTint; varying vec2 vUv;
void main() {
  float d = vUv.x * 0.5 + vUv.y;
  float glint = smoothstep(0.82, 0.84, d) * (1.0 - smoothstep(1.06, 1.08, d));
  gl_FragColor = vec4(uTint.rgb, uTint.a + glint * 0.22);
}`,
        transparent: true,
        depthWrite: false,
        side: 2,
      }),
    );
    add(glass(), this.glass, this.basket).renderOrder = 1;

    this.ball = add(new SphereGeometry(BALL_R, 40, 26), this.keep(ballMaterial()), this.stage, true);
    this.guard = this.keep(new Figurine(solid, getComputedStyle(holder).getPropertyValue('--font-display').trim() || 'sans-serif'));
    this.guard.root.traverse((part) => {
      if (!part.userData.flat) part.layers.enable(CASTS);
    });
    this.stage.add(this.guard.root);

    // The aim, and the path of the agent's last shot.
    this.dots = new InstancedMesh(this.keep(cast(new SphereGeometry(1, 12, 8), 'trace')), solid, DOTS);
    this.dots.instanceMatrix.setUsage(DynamicDrawUsage);
    this.dots.frustumCulled = false;
    this.stage.add(this.dots);
    this.miss = add(fuse([bar([-0.12, -0.12, 0], [0.12, 0.12, 0], 0.036, 'trace'), bar([-0.12, 0.12, 0], [0.12, -0.12, 0], 0.036, 'trace')]), this.keep(toy(this.shared)));
    this.miss.material = Object.assign(this.miss.material, { depthFunc: AlwaysDepth, transparent: true });
    this.miss.renderOrder = 3;
    this.number = this.standUp();

    this.canvas.addEventListener('webglcontextlost', this.lost);
    window.addEventListener('pointermove', this.point, { passive: true });
    document.documentElement.addEventListener('pointerleave', this.leave);
    document.addEventListener('visibilitychange', this.ask);
    this.observer = new IntersectionObserver(([entry]) => {
      this.seen = entry.isIntersecting;
      this.ask();
    }, { rootMargin: '100px' });
    this.observer.observe(holder);
  }

  resize(view: Camera): void {
    const phone = window.matchMedia('(pointer: coarse)').matches;
    this.view = view;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 2 : 2.5));
    this.renderer.setSize(view.w, view.h, false);
    this.ask();
  }

  colour(p: Palette): void {
    const [sky, court, paint, line] = [p.sky, p.court, p.paint, p.line].map(rgb);
    const { night } = p;
    const navy: RGB = [0.063, 0.125, 0.239];
    const black: RGB = [0.01, 0.03, 0.09];
    const blocks = night ? mix(court, sky, 0.75) : mix(sky, court, 0.3);
    const far = night ? mix(court, sky, 0.6) : mix(sky, court, 0.2);
    /** Colour, colour in the shade, gloss. */
    const tones: Record<Tone, [RGB, RGB, number]> = {
      jersey: [night ? [0.13, 0.22, 0.4] : [0.09, 0.17, 0.33], night ? [0.05, 0.1, 0.22] : [0.03, 0.065, 0.14], 1],
      trim: [paint, [0.66, 0.275, 0.06], 1],
      skin: [[0.8, 0.565, 0.4], [0.5, 0.29, 0.19], 0.7],
      hair: [[0.13, 0.105, 0.14], [0.05, 0.04, 0.07], 0.8],
      white: [line, [0.576, 0.698, 0.894], 1],
      steel: [night ? [0.3, 0.42, 0.64] : navy, night ? [0.12, 0.19, 0.36] : [0.03, 0.06, 0.13], 1],
      court: [court, court, 0],
      line: [line, line, 0],
      ground: [night ? mix(court, black, 0.35) : mix(sky, court, 0.42), sky, 0],
      near: [blocks, mix(blocks, night ? black : court, night ? 0.45 : 0.3), 0],
      nearTrim: [mix(blocks, line, night ? 0.13 : 0.5), mix(blocks, night ? black : court, 0.12), 0],
      far: [far, mix(far, court, 0.25), 0],
      farTrim: [mix(far, line, night ? 0.08 : 0.4), far, 0],
      lit: night ? [[1, 0.83, 0.56], [1, 0.83, 0.56], 0] : [mix(blocks, court, 0.22), mix(blocks, court, 0.22), 0],
      trace: night ? [line, [0.6, 0.7, 0.88], 0.6] : [navy, black, 0.6],
      shade: [mix(blocks, night ? black : court, 0.5), mix(blocks, night ? black : court, 0.6), 0],
    };
    TONES.forEach((name, i) => {
      const [face, side, gloss] = tones[name];
      (this.shared.uFace.value as Vector4[])[i].set(...face, gloss);
      (this.shared.uSide.value as Vector3[])[i].set(...side);
    });
    this.shared.uSky.value.set(...sky);
    this.shared.uRim.value.set(...(night ? mix(sky, line, 0.35) : mix(sky, court, 0.35)).map((v) => v * (night ? 0.75 : 0.45)));
    this.shared.uShade.value.set(...(night ? black : ([0.024, 0.1, 0.25] as RGB)), night ? 0.62 : 0.5);
    this.glass.uniforms.uTint.value.set(...line, night ? 0.16 : 0.42);
    const face = mix(sky, line, night ? 0.16 : 0.72);
    this.number.face.uniforms.uTone.value.set(...face);
    this.number.face.uniforms.uBack.value.set(...mix(sky, court, night ? 0.45 : 0.2));
    this.renderer.setClearColor(new Color().setRGB(...sky), 1);
    this.ask();
  }

  draw(scene: Scene): void {
    this.scene = scene;
    this.ask();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.view = null;
    this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    window.removeEventListener('pointermove', this.point);
    document.documentElement.removeEventListener('pointerleave', this.leave);
    document.removeEventListener('visibilitychange', this.ask);
    for (const thing of this.kept) thing.dispose();
    this.dots.dispose();
    this.number.mesh.dispose();
    this.shadows.dispose();
    this.caster.dispose();
    this.renderer.dispose();
    if (!this.renderer.getContext().isContextLost()) this.renderer.forceContextLoss();
  }

  /** One picture at the end of whatever is running now, however often it is asked for. */
  private ask = () => {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.render();
    });
  };

  private render(): void {
    const { view, scene, eye } = this;
    if (!view || !scene || !this.seen || document.hidden) return;
    const now = performance.now();
    // The first step after a rest does not cover the whole pause.
    const dt = now - this.last < 120 ? (now - this.last) / 1000 : 1 / 60;
    this.last = now;

    // The eye, and the hoop on its way to a new spot.
    const away = scene.held ? 0 : Math.min(7, Math.max(-1, scene.ball.x)) * DRIFT.ball;
    const to = { x: EYE.x + this.pointer.x * DRIFT.x + away, y: EYE.y - this.pointer.y * DRIFT.y };
    const near = (a: number, b: number, rate: number, stop: number) => (Math.abs(b - a) < stop ? b : a + (b - a) * (1 - Math.exp(-rate * dt)));
    eye.x = near(eye.x, to.x, 3.2, 0.01);
    eye.y = near(eye.y, to.y, 3.2, 0.01);
    const { hoop } = scene;
    const at = (this.hoopAt ??= { ...hoop });
    at.x = near(at.x, hoop.x, 11, 0.004);
    at.y = near(at.y, hoop.y, 11, 0.004);
    const moving = eye.x !== to.x || eye.y !== to.y || at.x !== hoop.x || at.y !== hoop.y;

    this.camera.matrix.makeTranslation(eye.x, eye.y, eye.z);
    this.camera.matrixWorldNeedsUpdate = true;
    const f = frustum(view, eye, NEAR);
    this.camera.projectionMatrix.makePerspective(f.left, f.right, f.top, f.bottom, NEAR, FAR);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();

    this.half.position.x = at.x;
    this.basket.position.y = at.y;
    this.post.scale.y = at.y / RIM_Y;
    this.swish.value.x = scene.swish;
    this.swish.value.y = scene.swishPhase;
    this.ball.position.set(scene.ball.x, scene.ball.y, 0);
    this.ball.rotation.set(0.42, 0.5, -scene.rotation, 'ZXY');
    this.guard.pose(scene.pose, scene.lift);
    this.mark(scene);

    const { renderer } = this;
    renderer.setRenderTarget(this.shadows);
    const [sky, alpha] = [renderer.getClearColor(new Color()), renderer.getClearAlpha()];
    renderer.setClearColor(0, 0);
    this.shared.uShadow.value = null;
    this.stage.overrideMaterial = this.caster;
    renderer.render(this.stage, this.above);
    this.stage.overrideMaterial = null;
    renderer.setRenderTarget(null);
    renderer.setClearColor(sky, alpha);
    this.shared.uShadow.value = this.shadows.texture;
    renderer.render(this.stage, this.camera);

    // In the same task, while the picture is still there to copy.
    const page = this.holder.getContext('2d')!;
    this.arrived = Math.min(1, this.arrived + dt / 0.25);
    page.globalAlpha = this.arrived < 1 ? 0.3 : 1;
    page.drawImage(this.canvas, 0, 0, view.w, view.h);
    page.globalAlpha = 1;

    if (moving || this.arrived < 1) this.follow();
  }

  /** Once more in the next frame, unless the game draws that one itself. */
  private follow(): void {
    this.frame ||= requestAnimationFrame((start) => {
      this.frame = 0;
      if (this.last < start) this.render();
      else this.follow();
    });
  }

  private mark({ preview, trace, mark, hoop }: Scene): void {
    const place = new Matrix4();
    const still = new Quaternion();
    const spot = new Vector3();
    // On phones a metre is few pixels, so dots never get smaller than can be seen.
    const least = 1.7 / this.view!.scale;
    let n = 0;
    const dot = (x: number, y: number, size: number) => {
      if (n < DOTS) this.dots.setMatrixAt(n++, place.compose(spot.set(x, y, 0), still, new Vector3(size, size, size)));
    };
    preview.forEach(({ x, y }, i) => dot(x, y, Math.max(least, 0.062 * (1 - (i / preview.length) * 0.55))));
    for (const { x, y } of trace) dot(x, y, Math.max(least * 0.85, 0.032));
    this.dots.count = n;
    this.dots.instanceMatrix.needsUpdate = true;
    this.miss.visible = mark !== null;
    if (mark !== null) {
      const { w, x, scale, originX } = this.view!;
      this.miss.position.set((Math.min(w - 9, Math.max(9, x(hoop.x + mark))) - originX) / scale, hoop.y, 0);
    }
  }

  /** The big 13, cut out of board and stood behind the first row of flats. */
  private standUp() {
    const LAYERS = 9;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1024, 640];
    const ctx = canvas.getContext('2d')!;
    ctx.font = `900 600px ${getComputedStyle(this.holder).getPropertyValue('--font-display').trim() || 'sans-serif'}`;
    if ('fontStretch' in ctx) ctx.fontStretch = 'expanded';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('13', 512, 560, 1000);
    const cut = this.keep(new CanvasTexture(canvas));
    cut.generateMipmaps = false;
    cut.minFilter = LinearFilter;
    const face = this.keep(
      new ShaderMaterial({
        uniforms: { uCut: { value: cut }, uTone: { value: new Vector3() }, uBack: { value: new Vector3() } },
        vertexShader: `attribute float layer; varying vec2 vUv; varying float vLayer;
void main() { vUv = uv; vLayer = layer; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform sampler2D uCut; uniform vec3 uTone; uniform vec3 uBack; varying vec2 vUv; varying float vLayer;
void main() {
  float a = texture2D(uCut, vUv).a;
  a = clamp((a - 0.5) / max(fwidth(a), 0.001) + 0.5, 0.0, 1.0);
  if (a < 0.02) discard;
  gl_FragColor = vec4(vLayer > 0.5 ? uTone : uBack, a);
}`,
        transparent: true,
      }),
    );
    const plane = this.keep(new PlaneGeometry(9.6, 6));
    plane.setAttribute('layer', new InstancedBufferAttribute(new Float32Array(LAYERS).map((_, i) => (i === LAYERS - 1 ? 1 : 0)), 1));
    const mesh = new InstancedMesh(plane, face, LAYERS);
    for (let i = 0; i < LAYERS; i++) mesh.setMatrixAt(i, new Matrix4().makeTranslation(1.5, 3.05, -11.6 + i * 0.07));
    mesh.frustumCulled = false;
    this.stage.add(mesh);
    return { mesh, face };
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.kept.push(thing);
    return thing;
  }

  private point = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || !this.seen) return;
    const box = this.holder.getBoundingClientRect();
    const reach = (v: number) => Math.min(1, Math.max(-1, v));
    this.pointer.x = reach((event.clientX - box.left - box.width / 2) / box.width);
    this.pointer.y = reach((event.clientY - box.top - box.height / 2) / box.height);
    this.ask();
  };

  private leave = () => {
    this.pointer = { x: 0, y: 0 };
    this.ask();
  };

  private lost = (event: Event) => {
    event.preventDefault();
    this.onLost();
  };
}
