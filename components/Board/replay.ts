import { useSyncExternalStore } from 'react';

// Lets a row ask for its route to be drawn again, without loading the board.
const EVENT = 'board:run';

export const runPlay = (route: string): void => {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: route }));
};

export function onRunPlay(listen: (route: string) => void): () => void {
  const hear = (event: Event) => listen((event as CustomEvent<string>).detail);
  window.addEventListener(EVENT, hear);
  return () => window.removeEventListener(EVENT, hear);
}

const watch = (onChange: () => void): (() => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-board'] });
  return () => observer.disconnect();
};
const isLive = () => document.documentElement.dataset.board === 'live';

/** Whether there is a moving board to run plays on. */
export const useLiveBoard = (): boolean => useSyncExternalStore(watch, isLive, () => false);
