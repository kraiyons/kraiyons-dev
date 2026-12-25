import { memo } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { CALLOUTS } from '../../lib/game/callouts.ts';
import type { CalloutId } from '../../lib/game/callouts.ts';
import { H, W, burst, flame, focusLines, net, risingLines, setLine, speedLines } from './lettering.ts';
import type { Glyph, Line } from './lettering.ts';
import styles from './Callout.module.css';

type Look = {
  lines: Line[];
  fill: 'white' | 'orange';
  /** How the lettering arrives and leaves. */
  move: 'slam' | 'rise' | 'laser' | 'swish' | 'stamp' | 'roll' | 'inout' | 'drop' | 'float' | 'clash' | 'heat';
  /** Outline and slab thickness, as a share of the usual. */
  weight?: number;
  slant?: number;
  tilt?: number;
  /** Where each kana goes, and how big. */
  kana: { at: Array<[number, number]>; size: number; tilt?: number; white?: boolean };
  back?: ReactNode;
  front?: ReactNode;
};

const flames = (heights: number[], base: number, w: number, from = 30, to = 570) =>
  heights.map((h, i) => {
    const x = from + (i * (to - from)) / (heights.length - 1);
    const lean = (i % 2 ? 1 : -1) * w * 0.16 + 8;
    return (
      <g key={i} className={styles.lick} style={{ '--i': i } as CSSProperties}>
        <path className={styles.fire} d={flame(x, base, w, h, lean)} />
        <path className={styles.core} d={flame(x + 3, base, w * 0.5, h * 0.5, lean * 0.5)} />
      </g>
    );
  });

const Focus = ({ seed, cy = 320 }: { seed: number; cy?: number }) => (
  <path className={styles.focus} d={focusLines(300, cy, 290, 175, 54, seed)} />
);

/*
 * Baskets keep to the lower half of the picture, so the hoop above stays in view.
 * Everything is drawn 600 wide and scales with the card.
 */
const LOOKS: Record<CalloutId, Look> = {
  // A tower of letters seen from its foot, shooting up out of the floor.
  'high-angle': {
    lines: [
      { text: 'ULTRA', x: [128, 362], y: [128, 122], h: [88, 88] },
      { text: 'HIGH', x: [100, 402], y: [268, 260], h: [124, 124] },
      { text: 'ANGLE', x: [56, 446], y: [434, 424], h: [150, 150] },
    ],
    fill: 'orange',
    move: 'rise',
    slant: -3,
    kana: { at: [[486, 330], [500, 222], [512, 128]], size: 88 },
    back: <path className={styles.rising} d={risingLines(250, -60, 330, 30, 5)} />,
  },
  laser: {
    lines: [{ text: 'LASER BEAM', x: [36, 528], y: [318, 306], h: [56, 74] }],
    fill: 'white',
    move: 'laser',
    slant: -22,
    kana: { at: [[392, 382], [458, 386], [520, 380]], size: 64 },
    back: (
      <>
        <path className={styles.beam} d="M-60 292L640 214L640 352L-60 306Z" />
        <path className={styles.streaks} d={speedLines([-60, 640], [206, 372], 15, 8, 5)} />
      </>
    ),
  },
  net: {
    lines: [
      { text: 'NOTHING', x: [36, 388], y: [322, 314], h: [62, 66] },
      { text: 'BUT NET', x: [62, 566], y: [428, 418], h: [84, 98] },
    ],
    fill: 'white',
    move: 'swish',
    kana: { at: [[446, 300], [496, 284], [540, 268]], size: 56, tilt: -8 },
    back: (
      <>
        <path className={styles.meshEdge} d={net(296, 196, 330, 262, 9, 6)} />
        <path className={styles.mesh} d={net(296, 196, 330, 262, 9, 6)} />
      </>
    ),
  },
  bank: {
    lines: [
      { text: "BANK'S", x: [64, 396], y: [316, 312], h: [72, 72] },
      { text: 'OPEN', x: [82, 498], y: [426, 420], h: [92, 92] },
    ],
    fill: 'orange',
    move: 'stamp',
    slant: -6,
    kana: { at: [[474, 322], [526, 304]], size: 62 },
    back: (
      <>
        <path className={styles.board} d="M34 232L560 214L572 438L22 446Z" />
        <path className={styles.square} d="M52 250L544 233L554 422L42 429Z" />
      </>
    ),
  },
  roll: {
    lines: [
      { text: 'FRIENDLY', x: [70, 480], y: [334, 326], h: [54, 54] },
      { text: 'ROLL', x: [190, 500], y: [424, 416], h: [72, 72] },
    ],
    fill: 'white',
    move: 'roll',
    weight: 0.85,
    kana: { at: [[62, 398], [108, 428], [156, 408]], size: 50, white: true },
    back: (
      <>
        <ellipse className={styles.rimEdge} cx="300" cy="372" rx="262" ry="58" />
        <ellipse className={styles.rim} cx="300" cy="372" rx="262" ry="58" />
      </>
    ),
  },
  'in-and-out': {
    lines: [
      { text: 'IN AND', x: [52, 320], y: [302, 296], h: [60, 56] },
      { text: 'OUT', x: [250, 516], y: [404, 388], h: [78, 96] },
    ],
    fill: 'white',
    move: 'inout',
    weight: 0.9,
    kana: { at: [[128, 366], [190, 388]], size: 64 },
    back: <path className={styles.star} d={burst(384, 352, 176, 88, 13, 21)} />,
  },
  brick: {
    lines: [{ text: 'BRICK', x: [82, 500], y: [388, 380], h: [100, 104] }],
    fill: 'white',
    move: 'drop',
    slant: -5,
    kana: { at: [[462, 268], [522, 250]], size: 64 },
    back: (
      <g className={styles.bricks}>
        {[
          [44, 262, 150, -5], [204, 252, 164, 3], [380, 262, 158, -3],
          [14, 326, 108, 4], [446, 326, 140, 5], [40, 388, 160, -2], [212, 396, 150, 2], [374, 388, 168, -4],
        ].map(([x, y, w, turn], i) => (
          <rect key={i} x={x} y={y} width={w} height="54" transform={`rotate(${turn} ${x + w / 2} ${y + 27})`} />
        ))}
      </g>
    ),
  },
  // Nothing was hit, so nothing hits back: thin outline, wide gaps, a sagging line.
  airball: {
    lines: [
      { text: 'AIR', x: [66, 276], y: [262, 282], h: [74, 70], gap: 12 },
      { text: 'BALL', x: [288, 506], y: [290, 330], h: [68, 60], gap: 12 },
    ],
    fill: 'white',
    move: 'float',
    weight: 0.7,
    slant: -4,
    kana: { at: [[112, 354], [172, 374], [222, 390]], size: 56, tilt: 8 },
    back: (
      <>
        <path className={styles.windEdge} d="M20 300C180 330 300 420 470 392C560 376 566 312 516 312C480 312 478 350 508 354M-10 206C150 196 330 226 420 212C484 202 486 160 452 160C428 160 424 184 442 190" />
        <path className={styles.wind} d="M20 300C180 330 300 420 470 392C560 376 566 312 516 312C480 312 478 350 508 354M-10 206C150 196 330 226 420 212C484 202 486 160 452 160C428 160 424 184 442 190" />
      </>
    ),
  },
  'first-try': {
    lines: [
      { text: 'FIRST', x: [70, 420], y: [324, 306], h: [76, 84] },
      { text: 'TRY', x: [140, 500], y: [434, 414], h: [92, 104] },
    ],
    fill: 'white',
    move: 'slam',
    kana: { at: [[486, 308], [540, 284]], size: 68, tilt: -6, white: true },
    back: (
      <>
        <Focus seed={31} />
        <path className={styles.star} d={burst(296, 346, 330, 142, 17, 4)} />
      </>
    ),
  },
  clutch: {
    lines: [
      { text: 'CLUTCH', x: [46, 432], y: [320, 304], h: [70, 84] },
      { text: 'TAKEOVER', x: [42, 556], y: [432, 414], h: [84, 104] },
    ],
    fill: 'orange',
    move: 'slam',
    kana: { at: [[492, 300], [544, 276]], size: 66, tilt: -6 },
    back: (
      <>
        <Focus seed={77} />
        <path className={styles.starInk} d={burst(300, 350, 350, 142, 21, 9, 0.74)} />
      </>
    ),
  },
  // Two halves from two sides, meeting in the middle.
  teamwork: {
    lines: [
      { text: 'TEAM', x: [34, 330], y: [334, 328], h: [84, 84] },
      { text: 'WORK', x: [252, 572], y: [430, 424], h: [84, 84] },
    ],
    fill: 'white',
    move: 'clash',
    kana: { at: [[404, 312], [472, 296]], size: 72, white: true },
    back: <path className={styles.star} d={burst(296, 340, 210, 120, 13, 12, 0.55)} />,
  },
  'heating-up': {
    lines: [
      { text: 'HEATING', x: [38, 480], y: [336, 326], h: [66, 72] },
      { text: 'UP', x: [330, 556], y: [434, 420], h: [80, 92] },
    ],
    fill: 'white',
    move: 'heat',
    kana: { at: [[84, 408], [154, 414], [226, 406]], size: 68, white: true },
    back: <g>{flames([92, 134, 104, 150, 118, 168, 126, 150], 470, 92)}</g>,
  },
  'heat-check': {
    lines: [
      { text: 'HEAT', x: [54, 398], y: [326, 312], h: [82, 92] },
      { text: 'CHECK', x: [36, 552], y: [436, 420], h: [92, 108] },
    ],
    fill: 'white',
    move: 'heat',
    kana: { at: [[446, 318], [496, 302], [544, 284]], size: 60, white: true },
    back: (
      <>
        <Focus seed={13} cy={340} />
        <g>{flames([318, 372, 330, 366, 290, 244, 262, 300], 476, 142, 14, 586)}</g>
      </>
    ),
    front: <g>{flames([84, 54, 72, 46, 62, 48, 70, 58, 88], 478, 62, 0, 600)}</g>,
  },
  'streak-beaten': {
    lines: [
      { text: 'STREAK', x: [48, 414], y: [322, 306], h: [70, 82] },
      { text: 'BEATEN', x: [44, 552], y: [434, 416], h: [90, 108] },
    ],
    fill: 'orange',
    move: 'slam',
    kana: { at: [[462, 308], [508, 290], [552, 270]], size: 58, tilt: -6, white: true },
    back: (
      <>
        <Focus seed={57} />
        <path className={styles.starWhite} d={burst(300, 350, 350, 142, 19, 23, 0.72)} />
      </>
    ),
  },
  'lucky-13': {
    lines: [
      { text: 'LUCKY', x: [44, 334], y: [322, 312], h: [64, 72] },
      { text: '13', x: [330, 552], y: [434, 424], h: [176, 188] },
    ],
    fill: 'orange',
    move: 'slam',
    kana: { at: [[128, 398], [218, 404]], size: 92, tilt: -8 },
    back: (
      <>
        <Focus seed={131} />
        <path className={styles.starWhite} d={burst(310, 346, 340, 146, 13, 13, 0.62)} />
      </>
    ),
  },
};

function Letters({ lines, layer }: { lines: Glyph[][]; layer: string }) {
  return (
    <g className={layer}>
      {lines.map((glyphs, row) => (
        <g key={row} className={`${styles.row} ${row ? styles.second : styles.first}`} style={{ '--row': row } as CSSProperties}>
          {glyphs.map((glyph) => (
            <g key={glyph.order} className={styles.letter} style={{ '--i': glyph.order } as CSSProperties}>
              <text transform={glyph.transform} style={{ fontStretch: `${glyph.stretch}%` }}>
                {glyph.char}
              </text>
            </g>
          ))}
        </g>
      ))}
    </g>
  );
}

/** Manga lettering over the court. Purely a picture: the words are read out elsewhere. */
function Callout({ id, leaving }: { id: CalloutId; leaving: boolean }) {
  const { lines, fill, move, weight = 1, slant = -9, tilt = 0, kana, back, front } = LOOKS[id];
  const { sound, tier } = CALLOUTS[id];
  const set = lines.map((line, row) => setLine(line, row ? lines[row - 1].text.length : 0));
  const sounds = [...sound].map((char, i) => ({ char, at: kana.at[i] }));

  return (
    <svg
      className={`${styles.callout} ${styles[move]} ${styles[fill]} ${leaving ? styles.leaving : ''}`}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      data-callout={id}
      style={{ '--weight': weight, '--power': tier } as CSSProperties}
    >
      <g className={styles.back}>{back}</g>
      <g className={styles.shake}>
        <g className={styles.words}>
          <g transform={`rotate(${tilt} 300 340) translate(${Math.tan((-slant * Math.PI) / 180) * 340} 0) skewX(${slant})`}>
            <g transform="translate(8 9)">
              <Letters lines={set} layer={styles.cast} />
              <Letters lines={set} layer={styles.slab} />
            </g>
            <Letters lines={set} layer={styles.edge} />
            <Letters lines={set} layer={styles.face} />
          </g>
        </g>
        <g className={`${styles.kana} ${kana.white ? styles.white : ''}`} lang="ja">
          {[styles.kanaEdge, styles.kanaFace].map((layer) => (
            <g key={layer} className={layer}>
              {sounds.map(({ char, at }, i) => (
                <g key={i} className={styles.sound} style={{ '--i': i } as CSSProperties}>
                  <text
                    transform={`translate(${at[0]} ${at[1]}) rotate(${(kana.tilt ?? 0) + (i % 2 ? 7 : -7)})`}
                    style={{ fontSize: kana.size * (1 + i * 0.06) }}
                  >
                    {char}
                  </text>
                </g>
              ))}
            </g>
          ))}
        </g>
      </g>
      {front}
    </svg>
  );
}

export default memo(Callout);
