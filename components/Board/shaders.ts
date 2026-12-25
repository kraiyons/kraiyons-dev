// Colours are plain sRGB numbers from the page's CSS and go out untouched.

/** Shared by everything: which ground is under this pixel, and is there text on it? */
const COMMON = /* glsl */ `
uniform vec2 uEdge;      // page: bottom of the first court, top of the last, from the top of the screen
uniform vec2 uScreen;    // height in CSS pixels, device pixels per CSS pixel
uniform vec4 uCalm[CALM];
uniform float uAlpha;
float fromTop() { return uScreen.x - gl_FragCoord.y / uScreen.y; }
bool painted() { float y = fromTop(); return y < uEdge.x || y > uEdge.y; }
// Ink is wiped away around words, so nothing runs behind them.
float calm() {
  vec2 p = vec2(gl_FragCoord.x / uScreen.y, fromTop());
  float a = 1.0;
  for (int i = 0; i < CALM; i++) {
    vec4 r = uCalm[i];
    vec2 d = max(max(r.xy - p, p - r.zw), 0.0);
    a = min(a, smoothstep(1.0, 11.0, length(d)));
  }
  return a;
}
`;

export const INK_VERTEX = /* glsl */ `
attribute vec3 ink;
varying vec3 vInk;
varying vec3 vNormal;
varying vec3 vView;
#ifdef SWAY
uniform float uSway;
uniform vec4 uRing;
#endif
void main() {
  vec3 p = position;
  #ifdef SWAY
  float drop = clamp((uRing.z - p.z) / (uRing.w * 1.6), 0.0, 1.0);
  p.xy = uRing.xy + (p.xy - uRing.xy) * (1.0 + uSway * 0.75 * sin(3.14159 * drop));
  p.z += uSway * uRing.w * 0.5 * drop;
  #endif
  vInk = ink;
  vec4 v = modelViewMatrix * vec4(p, 1.0);
  vView = v.xyz;
  vNormal = normalMatrix * normal;
  gl_Position = projectionMatrix * v;
}`;

export const INK_FRAGMENT = /* glsl */ `
${COMMON}
uniform vec3 uCourt;
uniform vec3 uCourtSide;
uniform vec3 uBoard;
uniform vec3 uBoardSide;
uniform vec2 uDraw;      // how far the pen has got, and the whole length
varying vec3 vInk;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  // The tip of the pen is round.
  float past = vInk.x - uDraw.x * uDraw.y;
  if (uDraw.x < 1.0 && past > 0.0 && (uDraw.x <= 0.0 || past * past + vInk.y * vInk.y > vInk.z * vInk.z)) discard;
  bool court = painted();
  vec3 face = court ? uCourt : uBoard;
  vec3 color = face;
  float a = uAlpha * calm();
  #ifdef RAISED
  vec3 n = normalize(vNormal);
  float lit = dot(n, normalize(vec3(-0.35, 0.55, 0.9)));
  color = mix(court ? uCourtSide : uBoardSide, face, smoothstep(0.12, 0.62, lit));
  // Wet marker ink: a thin highlight along the edge that faces the light.
  float shine = pow(max(dot(reflect(normalize(vView), n), normalize(vec3(-0.42, 0.62, 0.66))), 0.0), 26.0);
  color += shine * 0.3;
  #else
  // Ink pools at the edges of a stroke and runs a little dry in the middle.
  float across = abs(vInk.y) / max(vInk.z, 0.001);
  a *= mix(0.88, 1.0, smoothstep(0.3, 0.95, across));
  #endif
  if (a < 0.01) discard;
  gl_FragColor = vec4(color, a);
}`;

export const SHADOW_VERTEX = /* glsl */ `
attribute vec3 cell;     // column in the sheet, softness, strength
varying vec2 vUv;
varying vec3 vCell;
void main() {
  vUv = uv;
  vCell = cell;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;

export const SHADOW_FRAGMENT = /* glsl */ `
${COMMON}
uniform sampler2D uSheet;
uniform vec3 uCourt;
uniform vec3 uBoard;
varying vec2 vUv;
varying vec3 vCell;
void main() {
  vec2 at = vec2((vCell.x + vUv.x) / 5.0, 0.5 - vUv.y * 0.5);
  float a = mix(texture2D(uSheet, at + vec2(0.0, 0.5)).a, texture2D(uSheet, at).a, vCell.y);
  gl_FragColor = vec4(painted() ? uCourt : uBoard, a * vCell.z * uAlpha * calm());
}`;

export const BALL_VERTEX = /* glsl */ `
varying vec3 vAt;
varying vec3 vNormal;
void main() {
  vAt = position;
  vNormal = normalMatrix * normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** The ball on the board and the one in the game. Needs uSkin and uSeam. */
export const BALL_SKIN = /* glsl */ `
uniform vec3 uSkin;
uniform vec3 uSeam;
varying vec3 vAt;
varying vec3 vNormal;
float seam(float d, float w) { float f = fwidth(d); return 1.0 - smoothstep(w - f, w + f, abs(d)); }
vec3 skin() {
  vec3 p = normalize(vAt);
  vec3 n = normalize(vNormal);
  float lit = dot(n, normalize(vec3(-0.45, 0.6, 0.75)));
  vec3 color = mix(uSkin * vec3(0.74, 0.62, 0.55), uSkin, smoothstep(-0.15, 0.35, lit));
  color = mix(color, vec3(1.0, 0.76, 0.56), smoothstep(0.9, 0.97, lit) * 0.9);
  float s = max(seam(p.x, 0.05), seam(p.y, 0.05));
  s = max(s, seam(abs(p.x) - 0.42 - 0.62 * p.y * p.y, 0.055));
  s = max(s, 1.0 - smoothstep(0.24, 0.34, n.z));
  return mix(color, uSeam, s);
}`;

export const BALL_FRAGMENT = /* glsl */ `
${COMMON}
${BALL_SKIN}
void main() {
  gl_FragColor = vec4(skin(), uAlpha * mix(0.25, 1.0, calm()));
}`;
