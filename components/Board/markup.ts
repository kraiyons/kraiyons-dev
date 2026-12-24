// The drawings are made while the page is built, and only there. A plain import
// would send the code that makes them to every browser, so it sits in a branch that
// the client build drops.
import type { SceneId, Shape } from '../../lib/board/play';

type Drawn = { markup: string; viewBox?: string };

export function drawScene(scene: SceneId, shape: Shape): Drawn {
  if (typeof window !== 'undefined') return { markup: '' };
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { still } = require('../../lib/board/still') as typeof import('../../lib/board/still');
  const { scenes } = require('../../lib/board/play') as typeof import('../../lib/board/play');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const drawn = scenes(shape).find((s) => s.id === scene)!;
  return { markup: still(drawn), viewBox: `0 0 ${drawn.box.w} ${drawn.box.h}` };
}

export function drawGhosts(): string {
  if (typeof window !== 'undefined') return '';
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('../../lib/board/still') as typeof import('../../lib/board/still')).ghosts();
}
