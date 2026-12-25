import { memo } from 'react';
import type { CSSProperties } from 'react';

import { site } from '../../lib/content';
import { STEPS, changeWords, missWords, placeOf, planWords } from '../../lib/game/loop.ts';
import type { Loop as LoopState, LoopMark, Step } from '../../lib/game/loop.ts';
import styles from './Loop.module.css';

const { steps, line } = site.court;

function words({ step, plan, outcome, change }: LoopState, of: Step): string {
  if (of === 'plan') return plan ? planWords(plan) : '';
  if (of === 'shoot') return step === 'shoot' ? 'in the air' : outcome && step !== 'plan' ? 'landed' : '';
  if (of === 'measure') return outcome ? missWords(outcome) : '';
  return change ? changeWords(change.from, change.to) : '';
}

/** What the agent is doing, with its real numbers. A picture: the notes say it in words. */
function Loop({ loop }: { loop: LoopState }) {
  return (
    <div className={styles.loop} aria-hidden="true">
      <ol className={styles.steps}>
        {STEPS.map((step) => (
          <li key={step} className={`${styles.step} ${loop.step === step ? styles.now : ''}`} data-step={step}>
            <b>{steps[step]}</b>
            <span>{words(loop, step)}</span>
          </li>
        ))}
      </ol>
      <div className={styles.track}>
        <span>{line.short}</span>
        <div className={styles.line}>
          <svg className={styles.rim} viewBox="-15 -6 30 12">
            <ellipse rx="13" ry="4" />
          </svg>
          {!loop.marks.length && <i className={styles.name}>{line.rim}</i>}
          {loop.marks.map((mark, i) => (
            <Spot key={mark.n} mark={mark} side={i % 2 ? 'below' : 'above'} last={i === loop.marks.length - 1} />
          ))}
        </div>
        <span>{line.long}</span>
      </div>
    </div>
  );
}

function Spot({ mark: { n, outcome }, side, last }: { mark: LoopMark; side: 'above' | 'below'; last: boolean }) {
  const at = placeOf(outcome);
  if (at === null) return null;
  return (
    <span
      className={`${styles.spot} ${styles[side]} ${last ? styles.last : ''}`}
      style={{ '--at': at } as CSSProperties}
      data-spot={outcome.made ? 'make' : 'miss'}
    >
      <svg viewBox="-10 -10 20 20">
        {outcome.made ? (
          <g className={styles.ball}>
            <circle r="8" />
            <path d="M0-8V8M-8 0H8M-5.4-5.9C-1.6-3-1.6 3-5.4 5.9M5.4-5.9C1.6-3 1.6 3 5.4 5.9" />
          </g>
        ) : (
          <path className={styles.miss} d="M-6.4-6.6C-3-3 2.6 2.4 6.6 6.4M6.2-6.8C2.8-2.8-2.4 2.2-6.6 6.7" />
        )}
      </svg>
      <i>{n}</i>
    </span>
  );
}

export default memo(Loop);
