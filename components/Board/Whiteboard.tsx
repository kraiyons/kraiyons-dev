import type { ReactNode } from 'react';
import { drawGhosts } from './markup';
import styles from './Board.module.css';

/** The board between the two courts: white by day, dark glass by night, never quite clean. */
export default function Whiteboard({ children }: { children: ReactNode }) {
  return (
    <div className={styles.board} data-board-surface>
      <svg
        className={styles.ghosts}
        aria-hidden="true"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: drawGhosts() }}
      />
      {children}
    </div>
  );
}
