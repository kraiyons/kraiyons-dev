import { useSyncExternalStore } from 'react';
import { isDark, setDark, subscribeTheme } from '../../lib/theme';
import styles from './ThemeButton.module.css';

const serverSnapshot = () => false;

export default function ThemeButton() {
  const dark = useSyncExternalStore(subscribeTheme, isDark, serverSnapshot);

  // Both icons are always rendered and CSS picks one, so the right icon shows
  // before hydration and the markup never differs between server and client.
  return (
    <button
      type="button"
      className={styles.button}
      aria-label="Dark theme"
      aria-pressed={dark}
      onClick={() => setDark(!isDark())}
    >
      <svg className={styles.sun} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" fill="currentColor" />
        <path
          d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"
          stroke="currentColor"
          strokeWidth="2"
          fill="none"
        />
      </svg>
      <svg className={styles.moon} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" fill="currentColor" />
      </svg>
    </button>
  );
}
