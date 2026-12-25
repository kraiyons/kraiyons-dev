// The stuff the 3D court is made of: moulded shapes, and the ink they are cast in,
// lit like the marks on the board. No light goes through a renderer here: every
// solid knows the number of its tone, and the tones are set from the page's tokens.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector3, Vector4,
} from 'three';
import type { IUniform, Texture } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALL_SKIN } from '../Board/shaders';

export const TONES = [
  'jersey', 'trim', 'skin', 'hair', 'white', 'steel', 'court', 'line', 'ground', 'near', 'nearTrim', 'far', 'farTrim', 'lit', 'trace', 'shade',
] as const;
export type Tone = (typeof TONES)[number];
export type P3 = readonly [x: number, y: number, z: number];

/** What the shadows cover on the floor: middle x and z, half width and depth. */
const PATCH = [3.6, -0.6, 5.4, 3.2] as const;
const GLSL_PATCH = `vec4(${PATCH.map((v) => v.toFixed(2)).join(', ')})`;

export const uniforms = (): Record<string, IUniform> => ({
  uFace: { value: TONES.map(() => new Vector4()) },
  uSide: { value: TONES.map(() => new Vector3()) },
  uSky: { value: new Vector3() },
  uRim: { value: new Vector3() },
  uShade: { value: new Vector4() },
  uShadow: { value: null as Texture | null },
});

const VERTEX = /* glsl */ `
attribute float tone;
uniform vec4 uFace[${TONES.length}];
uniform vec3 uSide[${TONES.length}];
varying vec4 vFace;
varying vec3 vSide;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vAt;
#ifdef NET
uniform vec2 uSwish;     // how much, and where in the swing
#endif
void main() {
  vec4 at = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef NET
  float level = clamp(-position.y / 0.58, 0.0, 1.0);
  at.xz *= 1.0 + 0.22 * uSwish.x * sin(uSwish.y + level * 3.0) * level;
  at.x += 0.13 * uSwish.x * sin(uSwish.y) * level;
  at.y *= 1.0 + 0.28 * uSwish.x * abs(sin(uSwish.y * 0.5));
  #endif
  #ifdef USE_INSTANCING
  at = instanceMatrix * at;
  n = mat3(instanceMatrix) * n;
  #endif
  int i = int(tone + 0.5);
  vFace = uFace[i];
  vSide = uSide[i];
  vec4 world = modelMatrix * at;
  vAt = world.xyz;
  vNormal = mat3(modelMatrix) * n;
  vec4 v = viewMatrix * world;
  vView = v.xyz;
  gl_Position = projectionMatrix * v;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uSky;
uniform vec3 uRim;
uniform vec4 uShade;     // colour and strength of the shadows
uniform sampler2D uShadow;
varying vec4 vFace;      // colour, and how glossy
varying vec3 vSide;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vAt;
#ifdef FLOOR
float shadow() {
  vec4 patch_ = ${GLSL_PATCH};
  float s = 0.0;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 2.39996;
    vec2 at = vAt.xz + vec2(cos(a), sin(a)) * 0.034 * sqrt(float(i) + 0.5);
    s += texture2D(uShadow, (at - patch_.xy) / patch_.zw * 0.5 + 0.5).a;
  }
  return s / 16.0;
}
#endif
void main() {
  vec3 color = vFace.rgb;
  #ifdef FLOOR
  color = mix(color, uShade.rgb, shadow() * uShade.a);
  #else
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(vView);
  color = mix(vSide, color, smoothstep(-0.05, 0.72, dot(n, normalize(vec3(-0.35, 0.55, 0.9)))));
  // The same wet highlight as the marks on the board, and light from the sky around the edge.
  color += pow(max(dot(reflect(eye, n), normalize(vec3(-0.42, 0.62, 0.66))), 0.0), 26.0) * 0.34 * vFace.a;
  color += uRim * pow(1.0 - abs(dot(n, eye)), 3.0) * vFace.a;
  #endif
  // The air between here and the far blocks.
  float air = clamp((-vAt.z - 3.4) / 16.0, 0.0, 1.0);
  #ifndef FLOOR
  air = min(air, 0.8);
  #endif
  color = mix(color, uSky, air);
  gl_FragColor = vec4(color, 1.0);
}`;

export const toy = (shared: Record<string, IUniform>, defines: Record<string, number> = {}): ShaderMaterial =>
  new ShaderMaterial({ defines, uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT });

/** Lays whatever it draws flat on the floor, away from the light. Seen from above, as a mask. */
export const caster = (): ShaderMaterial =>
  new ShaderMaterial({
    vertexShader: /* glsl */ `
void main() {
  vec4 p = modelMatrix * vec4(position, 1.0);
  vec4 patch_ = ${GLSL_PATCH};
  gl_Position = vec4((p.xz + p.y * vec2(0.3, -0.24) - patch_.xy) / patch_.zw, 0.0, 1.0);
}`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
    depthTest: false,
    side: 2,
  });

export const ballMaterial = (): ShaderMaterial =>
  new ShaderMaterial({
    uniforms: { uSkin: { value: new Vector3(0.949, 0.475, 0.169) }, uSeam: { value: new Vector3(0.063, 0.125, 0.239) } },
    vertexShader: /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
void main() {
  vAt = position;
  vNormal = normalMatrix * normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `${BALL_SKIN}\nvoid main() { gl_FragColor = vec4(skin(), 1.0); }`,
  });

/** Cast a shape in one tone. */
export function cast(shape: BufferGeometry, tone: Tone): BufferGeometry {
  shape.deleteAttribute('uv');
  const count = shape.getAttribute('position').count;
  shape.setAttribute('tone', new BufferAttribute(new Float32Array(count).fill(TONES.indexOf(tone)), 1));
  return shape;
}

/** Make one solid of several. */
export function fuse(parts: BufferGeometry[]): BufferGeometry {
  const whole = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return whole;
}

/** A slice through a solid: height, half width, half depth, and how far it is shifted forwards. */
export type Ring = readonly [y: number, w: number, d: number, forward?: number];

/** Skin stretched over slices, the way a boat is drawn. `square` above 2 flattens the sides. */
export function loft(rings: readonly Ring[], tone: Tone, square = 2, sides = 24): BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const bow = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square);
  // A point at each end closes it.
  const [first, last] = [rings[0], rings[rings.length - 1]];
  const all: Ring[] = [[first[0], 0, 0, first[3]], ...rings, [last[0], 0, 0, last[3]]];
  for (const [y, w, d, forward = 0] of all) {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      position.push(bow(Math.cos(a)) * w, y, bow(Math.sin(a)) * d + forward);
    }
  }
  for (let r = 0; r < all.length - 1; r++) {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [r * sides + i, r * sides + ((i + 1) % sides)];
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return cast(shape, tone);
}

/** A limb along y, with round ends: heights and radii. */
export function limb(points: readonly (readonly [y: number, r: number])[], tone: Tone, sides = 18): BufferGeometry {
  const [[y0, r0], [y1, r1]] = [points[0], points[points.length - 1]];
  const cap = (y: number, r: number, way: 1 | -1): Ring[] =>
    [0.15, 0.4, 0.75, 1.15].map((a): Ring => [y + way * r * Math.cos(a), r * Math.sin(a), r * Math.sin(a)]);
  return loft([...cap(y0, r0, -1), ...points.map(([y, r]): Ring => [y, r, r]), ...cap(y1, r1, 1).reverse()], tone, 2, sides);
}

const UP = new Vector3(0, 1, 0);

/** A round bar from one point to another. */
export function bar(a: P3, b: P3, radius: number, tone: Tone, sides = 8): BufferGeometry {
  const [from, to] = [new Vector3(...a), new Vector3(...b)];
  const way = to.clone().sub(from);
  const middle = from.add(to).multiplyScalar(0.5);
  return cast(
    new CapsuleGeometry(radius, way.length(), sides > 6 ? 3 : 1, sides)
      .applyQuaternion(new Quaternion().setFromUnitVectors(UP, way.normalize()))
      .translate(middle.x, middle.y, middle.z),
    tone,
  );
}

export const egg = ([x, y, z]: P3, [w, h, d]: P3, tone: Tone, sides = 20): BufferGeometry =>
  cast(new SphereGeometry(1, sides, Math.ceil(sides * 0.7)).scale(w, h, d).translate(x, y, z), tone);

/** A box from its lowest left far corner. */
export const box = ([x, y, z]: P3, [w, h, d]: P3, tone: Tone): BufferGeometry =>
  cast(new BoxGeometry(w, h, d).translate(x + w / 2, y + h / 2, z + d / 2), tone);
