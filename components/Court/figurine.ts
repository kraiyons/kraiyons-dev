// The guard in three dimensions: a moulded toy, about 1.9 m tall, moved by the same
// poses as the flat one in player.ts. Parts are cast with y along the bone, z the way
// the player faces and x to the player's left, then set on their joints.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Group, LinearFilter, Matrix4, Mesh, ShaderMaterial, Vector3,
} from 'three';
import { bend } from './player.ts';
import type { Pose } from './player.ts';
import { bar, egg, fuse, limb, loft } from './solids.ts';
import type { Ring } from './solids.ts';

const THIGH = 0.46;
const SHIN = 0.45;
const UPPER = 0.33;
const LOWER = 0.31;
/** How far each part is turned from the hoop towards us, so the chest and face show. */
const TURN = { hips: 0.5, chest: 0.52, head: 0.62 };

/** The jersey, from the hip up. */
const SHIRT: Ring[] = [
  [-0.05, 0.15, 0.115], [0.02, 0.155, 0.118], [0.12, 0.152, 0.116], [0.25, 0.168, 0.126, 0.004], [0.36, 0.182, 0.13, 0.006],
  [0.44, 0.172, 0.118, 0.002], [0.5, 0.135, 0.092, -0.004], [0.535, 0.09, 0.075, -0.004],
];

const facing = (turn: number) => new Vector3(Math.cos(turn), 0, Math.sin(turn));
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function torso(): BufferGeometry {
  const band = (y: number, by: number, w: number, d: number) => loft([[y - by, w - 0.01, d - 0.01], [y - by * 0.6, w, d], [y + by * 0.6, w, d], [y + by, w - 0.01, d - 0.01]], 'trim', 2.3, 28);
  return fuse([
    loft(SHIRT, 'jersey', 2.3, 32),
    band(-0.02, 0.026, 0.163, 0.126),
    band(0.53, 0.014, 0.1, 0.084),
    limb([[0.5, 0.062], [0.62, 0.052]], 'skin'),
  ]);
}

const shorts = () => fuse([loft([[-0.17, 0.1, 0.1], [-0.13, 0.155, 0.13], [-0.04, 0.168, 0.135], [0.05, 0.158, 0.122]], 'jersey', 2.4, 28)]);

function thigh(side: 1 | -1): BufferGeometry {
  const leg: Ring[] = [[0.0, 0.098, 0.105], [0.12, 0.112, 0.118], [0.25, 0.112, 0.116], [0.33, 0.115, 0.118]];
  return fuse([
    limb([[0.1, 0.08], [0.3, 0.07], [THIGH, 0.058]], 'skin'),
    loft([[-0.05, 0.06, 0.06], ...leg], 'jersey', 2.2),
    loft([[0.3, 0.11, 0.113], [0.306, 0.121, 0.124], [0.336, 0.122, 0.125], [0.342, 0.111, 0.114]], 'trim', 2.2),
    // A stripe down the outside.
    loft([[0.01, 0.014, 0.022], [0.03, 0.018, 0.026], [0.3, 0.018, 0.026]], 'trim', 3, 12).translate(side * 0.1, 0, 0),
  ]);
}

const shin = () =>
  fuse([
    limb([[0, 0.057], [0.05, 0.06], [0.14, 0.069], [0.26, 0.055], [SHIN, 0.04]], 'skin'),
    limb([[0.27, 0.058], [0.285, 0.061], [0.36, 0.052], [SHIN, 0.05]], 'white'),
    loft([[0.292, 0.058, 0.058], [0.296, 0.064, 0.064], [0.314, 0.062, 0.062], [0.318, 0.055, 0.055]], 'trim'),
  ]);

/** From the ankle, 0.1 above the floor. */
function shoe(): BufferGeometry {
  // Seen from above, then stood up: length along z.
  const plan = (y: number, grow: number): Ring => [y, 0.056 + grow, 0.145 + grow, 0.055];
  return fuse([
    loft([plan(-0.1, -0.008), plan(-0.095, 0.002), plan(-0.066, 0.004), plan(-0.06, -0.004)], 'trim', 2.6, 28),
    loft([[-0.064, 0.055, 0.143, 0.055], [-0.035, 0.056, 0.138, 0.05], [-0.005, 0.052, 0.112, 0.026], [0.03, 0.05, 0.075, -0.004], [0.065, 0.052, 0.064, -0.01], [0.075, 0.047, 0.058, -0.01]], 'white', 2.3, 28),
    // Laces and a flash on each side.
    ...[0, 1, 2].map((i) => bar([-0.024, 0.024 - i * 0.021, 0.075 + i * 0.026], [0.024, 0.024 - i * 0.021, 0.075 + i * 0.026], 0.0065, 'jersey', 6)),
    ...[-1, 1].map((s) => bar([s * 0.053, -0.03, 0.07], [s * 0.048, 0.02, -0.02], 0.011, 'jersey', 6)),
  ]);
}

const upperArm = () => fuse([limb([[0, 0.071], [0.1, 0.064], [0.2, 0.052], [UPPER, 0.043]], 'skin')]);
const foreArm = (band: boolean) =>
  fuse([
    limb([[0, 0.044], [0.07, 0.05], [0.18, 0.04], [LOWER, 0.03]], 'skin'),
    ...(band ? [loft([[0.21, 0.036, 0.036], [0.215, 0.046, 0.046], [0.265, 0.042, 0.042], [0.27, 0.032, 0.032]], 'trim')] : []),
  ]);

/** From the wrist: fingers along y, palm towards z. */
function hand(side: 1 | -1): BufferGeometry {
  return fuse([
    egg([0, 0.055, 0], [0.046, 0.062, 0.024], 'skin', 16),
    ...[-1.5, -0.5, 0.5, 1.5].map((i) => bar([i * 0.021, 0.09, 0.002], [i * 0.029, 0.158 - Math.abs(i) * 0.009, 0.022], 0.0125, 'skin', 7)),
    bar([side * 0.032, 0.035, 0.008], [side * 0.075, 0.082, 0.026], 0.015, 'skin', 7),
  ]);
}

function head(): BufferGeometry {
  // Chin, jaw, cheek, temple, crown.
  const skull: Ring[] = [
    [-0.135, 0.03, 0.03, 0.05], [-0.128, 0.05, 0.05, 0.042], [-0.1, 0.073, 0.08, 0.022], [-0.055, 0.09, 0.102, 0.008], [0, 0.099, 0.112],
    [0.05, 0.102, 0.116], [0.095, 0.092, 0.106, -0.004], [0.125, 0.066, 0.078, -0.006], [0.142, 0.03, 0.036, -0.006],
  ];
  const cap: Ring[] = [
    [-0.045, 0.06, 0.05, -0.062], [-0.03, 0.088, 0.07, -0.05], [0.02, 0.106, 0.09, -0.034], [0.075, 0.108, 0.108, -0.014], [0.112, 0.095, 0.108, -0.006],
    [0.143, 0.066, 0.078, -0.006], [0.158, 0.03, 0.036, -0.006],
  ];
  return fuse([
    loft(skull, 'skin', 2.15, 28),
    loft(cap, 'hair', 2.1, 28),
    loft([[0.04, 0.104, 0.118], [0.045, 0.113, 0.127], [0.078, 0.112, 0.126], [0.083, 0.103, 0.117]], 'trim', 2.1, 32),
    egg([0, -0.022, 0.118], [0.019, 0.026, 0.024], 'skin', 12),
    ...[-1, 1].flatMap((s) => [
      egg([s * 0.1, -0.012, -0.006], [0.016, 0.031, 0.021], 'skin', 12),
      egg([s * 0.039, 0.004, 0.103], [0.0125, 0.017, 0.009], 'hair', 12),
      bar([s * 0.022, 0.031, 0.112], [s * 0.058, 0.03, 0.098], 0.006, 'hair', 6),
    ]),
    bar([-0.02, -0.079, 0.099], [0.02, -0.079, 0.099], 0.006, 'hair', 6),
  ]).scale(1.08, 1.08, 1.08);
}

/** The number, wrapped round the shirt a little to our side of the front. */
function badge(): BufferGeometry {
  const [cols, rows, half, low, high] = [16, 6, 0.95, 0.14, 0.42];
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const bow = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / 2.3);
  for (let r = 0; r <= rows; r++) {
    const y = low + ((high - low) * r) / rows;
    const i = Math.max(1, SHIRT.findIndex((ring) => ring[0] >= y));
    const [a, b] = [SHIRT[i - 1], SHIRT[i]];
    const t = (y - a[0]) / (b[0] - a[0]);
    const at = (k: 1 | 2 | 3) => (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * t;
    for (let c = 0; c <= cols; c++) {
      const angle = Math.PI / 2 + 0.34 + half * ((c / cols) * 2 - 1);
      position.push(bow(Math.cos(angle)) * (at(1) + 0.004), y, bow(Math.sin(angle)) * (at(2) + 0.004) + at(3));
      uv.push(c / cols, r / rows);
      if (c < cols && r < rows) {
        const k = r * (cols + 1) + c;
        index.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  shape.setIndex(index);
  return shape;
}

function print(font: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 384];
  const ctx = canvas.getContext('2d')!;
  // The print is seen from outside, so x runs the other way.
  ctx.setTransform(-1, 0, 0, 1, 512, 0);
  ctx.font = `900 330px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#f2792b';
  ctx.lineWidth = 44;
  ctx.strokeText('13', 256, 206, 440);
  ctx.fillStyle = '#f7faff';
  ctx.fillText('13', 256, 206, 440);
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

export class Figurine {
  readonly root = new Group();
  private part: Record<string, Mesh> = {};
  private kept: { dispose(): void }[] = [];

  constructor(material: ShaderMaterial, font: string) {
    const add = (name: string, shape: BufferGeometry, skin = material) => {
      const mesh = new Mesh(shape, skin);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      this.kept.push(shape);
      this.part[name] = mesh;
      this.root.add(mesh);
      return mesh;
    };
    add('shorts', shorts());
    add('torso', torso());
    add('head', head());
    for (const [name, side] of [['near', -1], ['far', 1]] as const) {
      add(`${name}Thigh`, thigh(side));
      add(`${name}Shin`, shin());
      add(`${name}Shoe`, shoe());
      add(`${name}Upper`, upperArm());
      add(`${name}Lower`, foreArm(name === 'near'));
      add(`${name}Hand`, hand(side === 1 ? -1 : 1));
    }
    const number = print(font);
    const ink = new ShaderMaterial({
      uniforms: { uPrint: { value: number } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D uPrint; varying vec2 vUv; void main() { gl_FragColor = texture2D(uPrint, vUv); if (gl_FragColor.a < 0.02) discard; }',
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      side: 2,
    });
    this.kept.push(number, ink);
    const shirt = add('badge', badge(), ink);
    shirt.renderOrder = 2;
    shirt.userData.flat = true;
  }

  /** Stand the parts on the joints of a pose, the whole body `lift` off the floor. */
  pose(pose: Pose, lift: number): void {
    const hip = new Vector3(pose.hipX, pose.hipY + lift, 0);
    const chest = new Vector3(pose.chestX, pose.chestY + lift, 0);
    const spine = chest.clone().sub(hip);
    const tall = spine.length();
    spine.normalize();
    const front = { hips: facing(TURN.hips), chest: facing(TURN.chest), head: facing(TURN.head) };
    this.set('shorts', hip, spine, front.hips);
    for (const name of ['torso', 'badge']) this.set(name, hip, spine, front.chest, tall / 0.5);
    // Chin up a little, eyes on the rim.
    const nod = new Vector3(-0.1, 1, -0.05).normalize();
    this.set('head', new Vector3(pose.headX, pose.headY + lift, 0), nod, front.head);

    // To the player's right, which is nearer to us.
    const right = (f: Vector3) => new Vector3(-f.z, 0, f.x);
    for (const near of [true, false]) {
      const name = near ? 'near' : 'far';
      const s = near ? 1 : -1;
      const root = hip.clone().addScaledVector(spine, -0.03).addScaledVector(right(front.hips), s * 0.088);
      const ankle = new Vector3(near ? -0.12 : -0.42, 0.1 + pose.heel * 0.07 + lift, s * 0.13);
      const knee = this.joint(root, ankle, THIGH, SHIN, 1, 0.12);
      const toes = facing(near ? 0.3 : 0.42);
      this.bone(`${name}Thigh`, root, knee, toes);
      this.bone(`${name}Shin`, knee, ankle, toes);
      // Up on the toes, turning at the ankle.
      const tip = pose.heel * 0.55;
      this.set(`${name}Shoe`, ankle, new Vector3(0, Math.cos(tip), 0).addScaledVector(toes, Math.sin(tip)), toes);

      const [x, y] = near ? [pose.wristX, pose.wristY] : [pose.guideX, pose.guideY];
      const angle = near ? pose.hand : pose.guide;
      const shoulder = hip.clone().addScaledVector(spine, tall - 0.055).addScaledVector(right(front.chest), s * 0.195);
      // Hands come together on the ball and hang by the sides without it.
      const hold = 1 - smooth(0.3, 0.55, Math.hypot(x - pose.ballX, y - pose.ballY));
      const wrist = new Vector3(x, y + lift, near ? 0.2 - hold * 0.13 : -0.2 + hold * 0.06);
      // Reaching up lifts the shoulder too.
      shoulder.addScaledVector(wrist.clone().sub(shoulder).normalize(), 0.075 * smooth(0, 0.5, wrist.y - shoulder.y));
      const elbow = this.joint(shoulder, wrist, UPPER, LOWER, -1, s * 0.25);
      this.bone(`${name}Upper`, shoulder, elbow, front.chest);
      this.bone(`${name}Lower`, elbow, wrist, front.chest);
      const palm = new Vector3(pose.ballX, pose.ballY + lift, 0).sub(wrist).normalize();
      this.set(`${name}Hand`, wrist, new Vector3(Math.cos(angle), Math.sin(angle), 0), palm);
    }
  }

  dispose(): void {
    for (const thing of this.kept) thing.dispose();
  }

  /** Where the middle joint goes: the flat solver, in the plane that `out` tips towards us. Pulls an end out of reach back in. */
  private joint(root: Vector3, end: Vector3, a: number, b: number, side: 1 | -1, out: number): Vector3 {
    const way = end.clone().sub(root);
    const { joint } = bend({ x: 0, y: 0 }, { x: way.length(), y: 0 }, a, b, side);
    way.normalize();
    const up = new Vector3(-way.y, way.x, side * out);
    up.addScaledVector(way, -up.dot(way)).normalize();
    const middle = root.clone().addScaledVector(way, joint.x).addScaledVector(up, joint.y);
    end.sub(middle).setLength(b).add(middle);
    return middle;
  }

  private bone(name: string, from: Vector3, to: Vector3, front: Vector3): void {
    this.set(name, from, to.clone().sub(from).normalize(), front);
  }

  private set(name: string, at: Vector3, up: Vector3, front: Vector3, stretch = 1): void {
    const z = front.clone().addScaledVector(up, -front.dot(up)).normalize();
    const x = new Vector3().crossVectors(up, z);
    const mesh = this.part[name];
    mesh.matrix.copy(new Matrix4().makeBasis(x, up.clone().multiplyScalar(stretch), z)).setPosition(at);
    mesh.matrixWorldNeedsUpdate = true;
  }
}
