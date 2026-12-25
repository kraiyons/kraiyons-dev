// Pulling back to shoot. Only the distance pulled matters, not where it starts, so any
// part of the court will do: a right thumb need not reach for the player on the left.
import type { CourtEngine } from './engine.ts';

/** A press this short of moving (px) is not a pull yet. */
const SLACK = 4;

export function pull(court: HTMLElement, canvas: HTMLElement, engine: CourtEngine): () => void {
  let from: { id: number; x: number; y: number; pulling: boolean } | null = null;

  /** Returns true while the movement is ours, not the page's. */
  const move = (id: number, x: number, y: number, scrolls: boolean): boolean => {
    if (from?.id !== id) return false;
    if (!from.pulling) {
      const [dx, dy] = [x - from.x, y - from.y];
      if (Math.hypot(dx, dy) < SLACK) return false;
      // Nobody shoots by pushing up, so a thumb going up scrolls the page.
      if ((scrolls && -dy > Math.abs(dx)) || !engine.pointerDown(id, from.x, from.y)) {
        from = null;
        return false;
      }
      from.pulling = true;
    }
    engine.pointerMove(id, x, y);
    return true;
  };
  const end = (id: number, cancelled: boolean) => {
    if (from?.id !== id) return;
    if (from.pulling) engine.pointerUp(id, cancelled);
    from = null;
  };

  // Touch events, because only they can leave a gesture to the page after seeing where it goes.
  const touched = (event: TouchEvent) => {
    if (from) return;
    const [touch] = event.changedTouches;
    from = { id: touch.identifier, x: touch.clientX, y: touch.clientY, pulling: false };
  };
  const dragged = (event: TouchEvent) => {
    for (const touch of event.changedTouches) {
      if (move(touch.identifier, touch.clientX, touch.clientY, true) && event.cancelable) event.preventDefault();
    }
  };
  const lifted = (event: TouchEvent) => {
    for (const touch of event.changedTouches) end(touch.identifier, event.type === 'touchcancel');
  };

  const pressed = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || event.button !== 0 || from) return;
    from = { id: event.pointerId, x: event.clientX, y: event.clientY, pulling: false };
    canvas.setPointerCapture(event.pointerId);
  };
  const moved = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') move(event.pointerId, event.clientX, event.clientY, false);
  };
  const released = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') end(event.pointerId, event.type !== 'pointerup');
  };

  const heard = [
    ['touchstart', touched], ['touchmove', dragged], ['touchend', lifted], ['touchcancel', lifted],
    ['pointerdown', pressed], ['pointermove', moved], ['pointerup', released], ['pointercancel', released], ['lostpointercapture', released],
  ] as [string, EventListener][];
  for (const [type, listener] of heard) court.addEventListener(type, listener, { passive: type !== 'touchmove' });
  return () => {
    for (const [type, listener] of heard) court.removeEventListener(type, listener);
  };
}
