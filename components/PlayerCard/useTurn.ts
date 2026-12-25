import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const SECONDS = 0.8;
/** Sets off briskly and settles softly. */
const ease = (t: number) => {
  const u = 1 - (1 - t) ** 2.2;
  return u * u * (3 - 2 * u);
};

/**
 * Turns the card over whenever `turns` goes up. Each frame sets the angle and shows
 * only the side that faces us. Two sides back to back in one 3D space would be the
 * usual way, but there WebKit shows a canvas through the back, or loses it.
 * `onShown` runs once the new side can be seen, and so can take focus.
 */
export function useTurn(card: RefObject<HTMLElement | null>, front: RefObject<HTMLElement | null>, back: RefObject<HTMLElement | null>, turns: number, onShown: () => void) {
  const at = useRef(0);
  const shown = useRef(onShown);
  useEffect(() => {
    shown.current = onShown;
  });

  useEffect(() => {
    const from = at.current;
    if (from === turns) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let [frame, last, t, side] = [0, performance.now(), still ? 1 : 0, Math.round(from) % 2];
    const step = (now: number) => {
      // A slow frame slows the turn down rather than skipping part of it.
      t = Math.min(1, t + Math.min(0.05, Math.max(0, now - last) / 1000) / SECONDS);
      last = now;
      at.current = t < 1 ? from + (turns - from) * ease(t) : turns;
      if (!card.current || !front.current || !back.current) return;
      // Past edge-on the other side swings in from the far edge, so neither is ever mirrored.
      const facing = Math.round(at.current) % 2;
      const angle = (at.current - Math.round(at.current)) * 180;
      card.current.style.transform = angle ? `perspective(1800px) rotateY(${angle.toFixed(2)}deg)` : '';
      front.current.style.visibility = facing ? 'hidden' : 'visible';
      back.current.style.visibility = facing ? 'visible' : 'hidden';
      if (facing !== side) shown.current();
      side = facing;
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step(last);
    return () => cancelAnimationFrame(frame);
  }, [card, front, back, turns]);
}
