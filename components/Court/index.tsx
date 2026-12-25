import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, ReactElement } from 'react';

import { CourtEngine } from './engine.ts';
import type { AgentState, ShownCallout } from './engine.ts';
import type { Court3D } from './court3d.ts';
import { site } from '../../lib/content';
import { CALLOUTS } from '../../lib/game/callouts.ts';
import { NO_LOOP } from '../../lib/game/loop.ts';
import type { Loop as LoopState } from '../../lib/game/loop.ts';
import { goalFrom, keepBest, readBest, watchBest } from '../../lib/game/streak.ts';
import { useLive } from '../Board/useLive';
import Callout from './Callout.tsx';
import Loop from './Loop.tsx';
import Score from './Score.tsx';
import { pull } from './pull.ts';
import styles from './Court.module.css';

export type CourtOptions = {
  /** Called once per basket, after the ball has dropped through the net. */
  onMake: () => void;
  /** Cancels any agent run and ignores input, e.g. while the court is hidden. */
  paused: boolean;
  /** Told when a drag, shot or agent run starts and ends. Must not change between renders. */
  onBusy?: (busy: boolean) => void;
};

export type CourtParts = {
  canvas: ReactElement;
  controls: ReactElement;
  notes: ReactElement;
  /** Move the hoop and ready a new ball. */
  reset: () => void;
};

const never = () => () => {};
const goalHere = () => goalFrom(window.location.search);

type Note = { id: number; text: string; passing: boolean; aside: string };

export function useCourt({ onMake, paused, onBusy }: CourtOptions): CourtParts {
  const [wrap, setWrap] = useState<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const makeRef = useRef(onMake);
  const noteId = useRef(0);
  const [notes, setNotes] = useState<Note[]>([]);
  const [agent, setAgent] = useState<AgentState>('fresh');
  const [loop, setLoop] = useState<LoopState>(NO_LOOP);
  /** Baskets in a row: now, and the most since the page opened. */
  const [run, setRun] = useState({ streak: 0, top: 0 });
  // Only the browser knows these, so the page is built without them.
  const goal = useSyncExternalStore(never, goalHere, () => null);
  const stored = useSyncExternalStore(watchBest, readBest, () => 0);
  const [aim, setAim] = useState('');
  const [callout, setCallout] = useState<ShownCallout | null>(null);
  const [engine, setEngine] = useState<CourtEngine | null>(null);
  const [live, onLost] = useLive();

  useEffect(() => {
    makeRef.current = onMake;
  }, [onMake]);

  useEffect(() => {
    // Built in an effect so the callbacks can read refs.
    setEngine(
      new CourtEngine({
        note: (text, passing = false, aside = '') => {
          const id = ++noteId.current;
          setNotes((all) => [...all.filter((note) => !note.passing).slice(-2), { id, text, passing, aside }]);
        },
        clearNotes: () => setNotes([]),
        agent: setAgent,
        loop: setLoop,
        streak: (streak) => setRun((was) => ({ streak, top: Math.max(was.top, streak) })),
        announce: setAim,
        callout: setCallout,
        make: () => makeRef.current(),
        busy: (busy) => onBusy?.(busy),
      }),
    );
  }, [onBusy]);

  useEffect(() => {
    engine?.setGoal(goal);
  }, [engine, goal]);

  useEffect(() => {
    if (run.top > readBest()) keepBest(run.top);
  }, [run.top]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!engine || !wrap || !canvas) return;
    const detach = engine.attach(wrap, canvas);
    const letGo = pull(wrap, canvas, engine);
    return () => {
      letGo();
      detach();
    };
  }, [engine, wrap]);

  // The court in three dimensions takes over from the flat one when it is ready.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!engine || !wrap || !canvas || !live) return;
    let stage: Court3D | null = null;
    let gone = false;
    import('./court3d.ts')
      .then(({ Court3D }) => {
        if (gone) return;
        stage = new Court3D(canvas, onLost);
        engine.setStage(stage);
      })
      .catch(() => engine.setStage(null)); // Offline, or no context to be had. The flat court stays.
    return () => {
      gone = true;
      engine.setStage(null);
      stage?.dispose();
    };
  }, [engine, wrap, live, onLost]);

  useEffect(() => {
    engine?.setPaused(paused);
  }, [engine, paused]);

  // Show only whole notes: when wrapped lines overflow, hide the oldest, never the newest.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const fit = () => {
      const items = Array.from(list.children) as HTMLElement[];
      for (const item of items) item.hidden = false;
      for (const item of items.slice(0, -1)) {
        if (list.scrollHeight <= list.clientHeight + 1) break;
        item.hidden = true;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(list);
    return () => observer.disconnect();
  }, [notes]);

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (engine?.key(event.key)) event.preventDefault();
  };

  const canvas = (
    <div ref={setWrap} className={styles.court}>
      <canvas
        ref={canvasRef}
        className={`${styles.canvas} ${callout && !callout.leaving && CALLOUTS[callout.id].tier === 3 ? styles.jolt : ''}`}
        tabIndex={paused ? -1 : 0}
        role="application"
        aria-label="Basketball court. Up and down arrows set the angle, left and right set the power, space shoots."
        onKeyDown={onKeyDown}
        onBlur={() => engine?.blur()}
      />
      {callout && <Callout key={callout.key} id={callout.id} leaving={callout.leaving} />}
      <span className={styles.hidden} aria-live="polite">
        {aim}
      </span>
      <span className={styles.hidden} aria-live="polite">
        {callout ? `${CALLOUTS[callout.id].text}!` : ''}
      </span>
    </div>
  );

  const controls = (
    <div className={styles.controls}>
      <button type="button" className={styles.button} disabled={paused} onClick={() => engine?.toggleAgent()}>
        {agent === 'running' ? 'Take over' : agent === 'back' ? 'Hand it back' : 'Let the agent shoot'}
      </button>
      <Score streak={run.streak} best={Math.max(run.top, stored)} goal={goal} beaten={goal !== null && run.top > goal} />
    </div>
  );

  const notesElement = (
    <div className={styles.notes}>
      <Loop loop={loop} />
      {!notes.length && <p className={styles.how}>{site.court.how}</p>}
      <ul ref={listRef} className={styles.list} aria-live="polite" aria-label="What happened with each shot">
        {notes.map((note) => (
          <li key={note.id}>
            {note.text}
            {note.aside && <span className={styles.hidden}> {note.aside}</span>}
          </li>
        ))}
      </ul>
    </div>
  );

  return { canvas, controls, notes: notesElement, reset: () => engine?.reset() };
}
