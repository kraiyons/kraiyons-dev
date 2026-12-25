// Baskets in a row: the best so far, and a link that dares someone to beat it.

/** Shorter than this is nothing to share. */
export const LEAST = 2;
const MOST = 999;

/** The number to beat, from the page's query string. Anything odd is no challenge. */
export function goalFrom(search: string): number | null {
  const value = new URLSearchParams(search).get('streak');
  if (!value || !/^[1-9]\d{0,2}$/.test(value)) return null;
  return Number(value) >= LEAST ? Number(value) : null;
}

export function dare(streak: number, origin: string): { text: string; url: string } {
  const n = Math.min(MOST, streak);
  return { text: `I hit ${n} in a row on Krai's court. Beat my streak.`, url: `${origin}/?streak=${n}` };
}

/** A best streak as stored, which may be missing or nonsense. */
export function bestFrom(stored: string | null): number {
  return stored && /^[1-9]\d{0,5}$/.test(stored) ? Number(stored) : 0;
}

const KEY = 'best-streak';

export function readBest(): number {
  try {
    return bestFrom(localStorage.getItem(KEY));
  } catch {
    return 0;
  }
}

/** Another tab may have done better. */
export function watchBest(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}

export function keepBest(best: number): void {
  try {
    localStorage.setItem(KEY, String(best));
  } catch {
    // Storage can be blocked (private mode); the best then lasts this visit.
  }
}
