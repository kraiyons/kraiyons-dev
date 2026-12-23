// The theme is the `dark` class on <html>. pages/_document.tsx sets it before
// first paint; this module reads and changes it afterwards.

const KEY = 'theme';

/** Runs inline in <head>, so it must be self-contained ES5. */
export const themeScript = `(function(){var t;try{t=localStorage.getItem('${KEY}')}catch(e){}if(t!=='dark'&&t!=='light'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.classList.toggle('dark',t==='dark')})();`;

export function isDark(): boolean {
  return document.documentElement.classList.contains('dark');
}

/** Calls `onChange` whenever the theme class changes. Returns an unsubscribe. */
export function subscribeTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  return () => observer.disconnect();
}

export function setDark(dark: boolean): void {
  document.documentElement.classList.toggle('dark', dark);
  try {
    localStorage.setItem(KEY, dark ? 'dark' : 'light');
  } catch {
    // Storage can be blocked (private mode); the choice then lasts this visit.
  }
}
