// Shapes for the callouts. Pure geometry in a 600 by 450 picture, y pointing down.

export const W = 600;
export const H = 450;

/** Advance of each capital in Anybody at weight 900: em at 100% width, em per extra 1%. */
const ADVANCE: Record<string, [number, number]> = {
  A: [0.787, 0.00816], B: [0.734, 0.00726], C: [0.727, 0.00714], D: [0.728, 0.00714], E: [0.607, 0.0071],
  F: [0.564, 0.00626], G: [0.753, 0.00762], H: [0.75, 0.00756], I: [0.35, 0.00326], K: [0.704, 0.00642],
  L: [0.553, 0.006], M: [1.006, 0.00804], N: [0.869, 0.00778], O: [0.749, 0.00762], P: [0.703, 0.0066],
  R: [0.725, 0.00698], S: [0.737, 0.00726], T: [0.69, 0.00758], U: [0.755, 0.00764], V: [0.751, 0.0073],
  W: [1.11, 0.01], Y: [0.771, 0.00744], '1': [0.634, 0.00614], '3': [0.684, 0.00634], "'": [0.212, 0.00132],
  ' ': [0.2, 0.002],
};
const CAP = 0.6875;

export type Line = {
  text: string;
  /** Left and right ends. */
  x: [number, number];
  /** Baseline at each end. */
  y: [number, number];
  /** Letter height at each end, so a line can swell towards the reader. */
  h: [number, number];
  /** Extra room between letters. */
  gap?: number;
};

export type Glyph = { char: string; transform: string; stretch: number; order: number };

/**
 * Fit a line to its box: first by the font's own width axis, then by a little
 * scaling, so the words fill their space on any screen and are never cut off.
 */
export function setLine(line: Line, firstOrder: number): Glyph[] {
  const chars = [...line.text];
  const { gap = 0 } = line;
  const length = line.x[1] - line.x[0] - gap * (chars.length - 1);
  const middle = (line.h[0] + line.h[1]) / 2 / CAP;
  let base = 0;
  let per = 0;
  chars.forEach((char, i) => {
    const swell = (line.h[0] + ((line.h[1] - line.h[0]) * (i + 0.5)) / chars.length) / CAP / middle;
    base += ADVANCE[char][0] * swell;
    per += ADVANCE[char][1] * swell;
  });
  const stretch = Math.round(Math.min(150, Math.max(60, 100 + (length / middle - base) / per)));
  const squeeze = length / (middle * (base + per * (stretch - 100)));

  const run = line.x[1] - line.x[0];
  let x = line.x[0];
  return chars.flatMap((char, i) => {
    const swell = (line.h[0] + ((line.h[1] - line.h[0]) * (i + 0.5)) / chars.length) / CAP;
    const [a, b] = ADVANCE[char];
    const width = (a + b * (stretch - 100)) * swell * squeeze;
    const t = (x + width / 2 - line.x[0]) / run;
    const foot = line.y[0] + (line.y[1] - line.y[0]) * t;
    // Lean each letter so the tops and feet join up into straight edges.
    const lean = (line.y[1] - line.y[0] - (line.h[1] - line.h[0]) / 2) / run;
    const s = swell / 100;
    const glyph = {
      char,
      transform: `matrix(${n(s * squeeze)} ${n(lean * s * squeeze)} 0 ${n(s)} ${n(x + width / 2)} ${n(foot)})`,
      stretch,
      order: firstOrder + i,
    };
    x += width + gap;
    return char === ' ' ? [] : [glyph];
  });
}

const n = (v: number) => Math.round(v * 1000) / 1000;
const p = (x: number, y: number) => `${n(x)} ${n(y)}`;

/** Repeatable scatter, so a drawing is the same every time. */
function scatter(seed: number) {
  let v = seed;
  return () => (v = (v * 48271) % 2147483647) / 2147483647;
}

/** A jagged impact star. */
export function burst(cx: number, cy: number, rx: number, ry: number, points: number, seed: number, dip = 0.68): string {
  const random = scatter(seed);
  const out: string[] = [];
  for (let i = 0; i < points; i++) {
    const a = ((i + (random() - 0.5) * 0.5) / points) * Math.PI * 2;
    const b = ((i + 0.5) / points) * Math.PI * 2;
    const reach = 0.82 + random() * 0.36;
    out.push(p(cx + Math.cos(a) * rx * reach, cy + Math.sin(a) * ry * reach));
    out.push(p(cx + Math.cos(b) * rx * dip, cy + Math.sin(b) * ry * dip));
  }
  return `M${out.join('L')}Z`;
}

/** Concentrated lines: wedges driving in from the edges of the picture. */
export function focusLines(cx: number, cy: number, rx: number, ry: number, count: number, seed: number): string {
  const random = scatter(seed);
  let d = '';
  for (let i = 0; i < count; i++) {
    const a = ((i + random() * 0.8) / count) * Math.PI * 2;
    const half = 0.008 + random() * 0.026;
    const inner = 1 + random() * 0.4;
    const far = 620;
    d += `M${p(cx + Math.cos(a) * rx * inner, cy + Math.sin(a) * ry * inner)}`;
    d += `L${p(cx + Math.cos(a - half) * far, cy + Math.sin(a - half) * far)}`;
    d += `L${p(cx + Math.cos(a + half) * far, cy + Math.sin(a + half) * far)}Z`;
  }
  return d;
}

/** Slivers along x, thick at the head and tapering back to the left. */
export function speedLines(x: [number, number], y: [number, number], count: number, seed: number, thick = 5): string {
  const random = scatter(seed);
  let d = '';
  for (let i = 0; i < count; i++) {
    const at = y[0] + ((y[1] - y[0]) * (i + random() * 0.7)) / count;
    const head = x[1] - random() * (x[1] - x[0]) * 0.45;
    const tail = x[0] + random() * (x[1] - x[0]) * 0.3;
    const half = (0.35 + random() * 0.65) * thick;
    d += `M${p(tail, at)}L${p(head, at - half)}L${p(head + half * 3, at)}L${p(head, at + half)}Z`;
  }
  return d;
}

/** Lines racing up a tower towards a vanishing point high above it. */
export function risingLines(cx: number, top: number, spread: number, count: number, seed: number): string {
  const random = scatter(seed);
  let d = '';
  for (let i = 0; i < count; i++) {
    const t = ((i + random() * 0.8) / count) * 2 - 1;
    const foot = cx + t * spread * 1.35;
    const head = cx + t * spread * 0.5;
    const from = random() * 0.35;
    const half = 3 + random() * 9;
    const y = top + from * (H - top);
    d += `M${p(head + (foot - head) * from, y)}L${p(foot - half, H + 30)}L${p(foot + half, H + 30)}Z`;
  }
  return d;
}

/** One licking tongue of flame, standing on (x, y). */
export function flame(x: number, y: number, w: number, h: number, lean: number): string {
  const tip = p(x + lean, y - h);
  return (
    `M${p(x - w * 0.5, y)}` +
    `C${p(x - w * 0.78, y - h * 0.34)} ${p(x - w * 0.1 + lean * 0.1, y - h * 0.42)} ${p(x - w * 0.16 + lean * 0.4, y - h * 0.68)}` +
    `C${p(x - w * 0.18 + lean * 0.6, y - h * 0.84)} ${p(x + lean * 0.8, y - h * 0.94)} ${tip}` +
    `C${p(x + w * 0.04 + lean * 0.9, y - h * 0.8)} ${p(x + w * 0.42 + lean * 0.5, y - h * 0.66)} ${p(x + w * 0.34, y - h * 0.44)}` +
    `C${p(x + w * 0.56, y - h * 0.46)} ${p(x + w * 0.5, y - h * 0.6)} ${p(x + w * 0.56, y - h * 0.62)}` +
    `C${p(x + w * 0.74, y - h * 0.36)} ${p(x + w * 0.66, y - h * 0.16)} ${p(x + w * 0.5, y)}Z`
  );
}

/** The mesh of a net hung between two edges and pulled in towards the foot. */
export function net(cx: number, top: number, half: number, depth: number, across: number, down: number): string {
  const at = (i: number, j: number) => {
    const t = j / down;
    const reach = half * (1 - 0.42 * t);
    const u = (i + (j % 2) / 2) / across;
    return p(cx - reach + u * reach * 2, top + t * depth + Math.sin(u * Math.PI) * 26);
  };
  let d = '';
  for (let j = 0; j < down; j++) {
    for (let i = 0; i <= across - (j % 2); i++) {
      const left = j % 2 ? i : i - 1;
      if (left >= 0) d += `M${at(i, j)}L${at(left, j + 1)}`;
      if (left + 1 < across + ((j + 1) % 2)) d += `M${at(i, j)}L${at(left + 1, j + 1)}`;
    }
  }
  return d;
}
