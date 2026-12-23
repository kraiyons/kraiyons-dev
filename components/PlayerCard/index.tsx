import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useCourt } from '../Court';
import { site } from '../../lib/content';
import styles from './PlayerCard.module.css';

const { cardBacks, player, name } = site;

/** Printed along the foot of both faces, so they read as one card. */
function Plate() {
  return (
    <div className={styles.plate}>
      <p className={styles.who}>
        <span className={styles.name}>{name}</span>
        <span className={styles.kana} lang="ja">
          {player.kana}
        </span>
        <span className={styles.position}>{player.position}</span>
      </p>
      <p className={styles.number}>
        <span className="visually-hidden">Number </span>
        {player.number}
      </p>
    </div>
  );
}

/** `ground` is painted on the court behind the card, above the controls. */
export default function PlayerCard({ ground }: { ground?: ReactNode }) {
  const [makes, setMakes] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [turns, setTurns] = useState(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const flippedRef = useRef(false);
  const focusNext = useRef<'front' | 'back' | null>(null);

  const onMake = () => {
    if (flippedRef.current) return;
    flippedRef.current = true;

    // Take focus to the back only if the visitor is still at the card. If they
    // have moved on to read something else, leave them there.
    const active = document.activeElement;
    const atCard = !active || active === document.body || stageRef.current?.contains(active);
    focusNext.current = atCard ? 'back' : null;

    setMakes((n) => n + 1);
    setTurns((n) => n + 1);
    setFlipped(true);
  };

  const { canvas, controls, notes, reset } = useCourt({ onMake, paused: flipped });

  const shootAgain = () => {
    flippedRef.current = false;
    focusNext.current = 'front';
    setTurns((n) => n + 1);
    setFlipped(false);
    reset();
  };

  // Runs after the commit, once the face we are heading to is no longer inert.
  useEffect(() => {
    const target =
      focusNext.current === 'back'
        ? backRef.current
        : focusNext.current === 'front'
          ? frontRef.current?.querySelector('canvas')
          : null;
    focusNext.current = null;
    target?.focus({ preventScroll: true });
  }, [flipped]);

  const back = cardBacks[Math.max(makes - 1, 0) % cardBacks.length];

  return (
    <div className={styles.stage} ref={stageRef}>
      <div className={styles.scene}>
        <div className={styles.ground} aria-hidden="true">
          {ground}
        </div>
        <div className={styles.card} style={{ transform: `rotateY(${turns * 180}deg)` }}>
          <div className={styles.face} ref={frontRef} inert={flipped}>
            <div className={styles.window}>{canvas}</div>
            <Plate />
          </div>

          <div
            className={`${styles.face} ${styles.back}`}
            ref={backRef}
            inert={!flipped}
            tabIndex={-1}
            role="group"
            aria-labelledby="card-back-title"
          >
            <div className={styles.paper}>
              <h2 className={styles.title} id="card-back-title">
                {back.title}
              </h2>
              <p className={styles.text}>{back.text}</p>
              <p>
                <a className={styles.link} href={back.href}>
                  Read the {back.title} section
                </a>
              </p>
              <div className={styles.foot}>
                <button type="button" className={styles.again} onClick={shootAgain}>
                  Shoot again
                </button>
                <ul className={styles.markers} aria-label="Facts turned up">
                  {cardBacks.map((item, i) => (
                    <li key={item.id} className={i < makes ? styles.seen : undefined}>
                      {item.title}
                      <span className="visually-hidden">{i < makes ? ', turned up' : ', not yet'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <Plate />
          </div>
        </div>
      </div>

      <div className={styles.under}>
        {controls}
        {notes}
      </div>

      <p className="visually-hidden" role="status">
        {flipped ? `Basket. The card turned over to ${back.title}.` : ''}
      </p>
    </div>
  );
}
