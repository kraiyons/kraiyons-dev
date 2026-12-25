import { useEffect, useRef, useState } from 'react';

import { site } from '../../lib/content';
import { LEAST, dare } from '../../lib/game/streak.ts';
import styles from './Court.module.css';

const { hint, keys, share, copied } = site.court;

type Props = { streak: number; best: number; goal: number | null; beaten: boolean };

/** Beside the button: how to play, then how it is going. */
export default function Score({ streak, best, goal, beaten }: Props) {
  const [sent, setSent] = useState<'copied' | 'failed' | null>(null);
  const timer = useRef(0);
  const link = useRef<HTMLInputElement>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (sent === 'failed') link.current?.select();
  }, [sent]);

  if (!best && !goal) {
    return (
      <p className={styles.hint}>
        {hint}
        <span className={styles.keys}> {keys}</span>
      </p>
    );
  }

  const { text, url } = dare(best, typeof window === 'undefined' ? '' : window.location.origin);
  const send = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (error) {
        // Closing the share sheet is an answer, not a fault.
        if ((error as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setSent('copied');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setSent(null), 2500);
    } catch {
      setSent('failed');
    }
  };

  return (
    <div className={`${styles.score} ${best < LEAST ? styles.hinted : ''}`}>
      <p>
        {best > 0 && (
          <>
            <span>
              Streak <b>{streak}</b>
            </span>
            <span>
              Best <b>{best}</b>
            </span>
          </>
        )}
        {goal && <span>{beaten ? `${goal} in a row, beaten` : `${goal} in a row to beat`}</span>}
      </p>
      {best < LEAST ? (
        <p className={styles.how}>{hint}</p>
      ) : sent === 'failed' ? (
        <input ref={link} className={styles.link} readOnly value={url} aria-label="Link to share" onFocus={(e) => e.currentTarget.select()} />
      ) : (
        <button type="button" className={styles.share} onClick={send}>
          {sent === 'copied' ? copied : share}
        </button>
      )}
      <span className={styles.hidden} role="status">
        {sent === 'copied' ? copied : ''}
      </span>
    </div>
  );
}
