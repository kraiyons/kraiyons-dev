import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';

const REDUCED = '(prefers-reduced-motion: reduce)';

const Board3D = dynamic(() => import('./Board3D'), { ssr: false });

/** The moving board needs motion, data and WebGL. Without them the still one stays. */
const wanted = (motion: MediaQueryList): boolean => {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (motion.matches || connection?.saveData) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: false });
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
};

export default function Board() {
  const [live, setLive] = useState(false);
  const losses = useRef(0);

  // Start over with a new context, but not for ever if the machine cannot keep one.
  const onLost = useCallback(() => {
    setLive(false);
    losses.current += 1;
    if (losses.current <= 3) window.setTimeout(() => setLive(wanted(window.matchMedia(REDUCED))), 1500);
  }, []);

  // Text and the game come first: load only once the page is done and idle.
  useEffect(() => {
    const motion = window.matchMedia(REDUCED);
    let idle = 0;
    const decide = () => setLive(wanted(motion));
    const wait = () => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(decide, { timeout: 2500 });
      else idle = globalThis.setTimeout(decide, 400) as unknown as number;
    };
    if (document.readyState === 'complete') wait();
    else window.addEventListener('load', wait, { once: true });
    motion.addEventListener('change', decide);
    return () => {
      window.removeEventListener('load', wait);
      motion.removeEventListener('change', decide);
      if ('cancelIdleCallback' in window) window.cancelIdleCallback(idle);
      else globalThis.clearTimeout(idle);
    };
  }, []);

  return live ? <Board3D onLost={onLost} /> : null;
}
