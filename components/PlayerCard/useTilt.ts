import { useCallback, useEffect, useRef } from 'react';

const MOST = 5;

/**
 * Tips the card a few degrees towards the pointer, with a sheen that slides the
 * other way. While `hold(true)` is in force, during a drag or a shot, the card
 * stays exactly as it is and catches up afterwards. Mouse and pen only.
 */
export function useTilt() {
  const ref = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const latest = useRef<{ x: number; y: number } | null>(null);

  const apply = useCallback(() => {
    const el = ref.current;
    if (!el || held.current) return;
    const at = latest.current;
    el.style.setProperty('--tilt-x', at ? `${(-at.y * MOST).toFixed(2)}deg` : '0deg');
    el.style.setProperty('--tilt-y', at ? `${(at.x * MOST).toFixed(2)}deg` : '0deg');
    el.style.setProperty('--sheen', at ? `${(50 + at.x * 55).toFixed(1)}%` : '-60%');
  }, []);

  const hold = useCallback(
    (on: boolean) => {
      held.current = on;
      if (!on) apply();
    },
    [apply],
  );

  useEffect(() => {
    // The box that does not move, so tilting cannot feed back into itself.
    const box = ref.current?.parentElement;
    const able = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    if (!box) return;
    const move = (event: PointerEvent) => {
      if (!able.matches || event.pointerType === 'touch') return;
      const r = box.getBoundingClientRect();
      const clamp = (v: number) => Math.min(1, Math.max(-1, v));
      latest.current = {
        x: clamp(((event.clientX - r.left) / r.width) * 2 - 1),
        y: clamp(((event.clientY - r.top) / r.height) * 2 - 1),
      };
      apply();
    };
    const leave = () => {
      latest.current = null;
      apply();
    };
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerleave', leave);
    return () => {
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerleave', leave);
    };
  }, [apply]);

  return { ref, hold };
}
