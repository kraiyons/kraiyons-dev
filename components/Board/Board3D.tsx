import { useEffect, useRef } from 'react';
import { createRoot, useFrame } from '@react-three/fiber';
import type { ReconcilerRoot, RootState } from '@react-three/fiber';
import { PerspectiveCamera, setConsoleFunction } from 'three';
import { subscribeTheme } from '../../lib/theme';
import type { SceneId, Shape } from '../../lib/board/play';
import { onRunPlay } from './replay';
import { World } from './world';
import type { Colours, Layout } from './world';
import styles from './Board.module.css';

const ORDER: SceneId[] = ['hero', 'about', 'services', 'work', 'next', 'contact'];
const WIDE = '(min-width: 60rem)';
/** As in Board.module.css: here the canvas rides on the page, a quarter screen longer each way. */
const TOUCH = '(hover: none) and (pointer: coarse)';
const SPARE = 0.25;

// Fiber still makes a THREE.Clock, which three now warns about on every load.
setConsoleFunction((type, message, ...rest) => {
  if (!message.startsWith('THREE.Clock:')) console[type](message, ...rest);
});

/** What the page is doing, shared between the listeners and the frame loop. */
type Input = {
  scroll: number;
  /** The play eases after the page. */
  at: number;
  pointer: { x: number; y: number } | null;
  look: { x: number; y: number; on: number };
  runs: Map<string, number>;
  dpr: number;
  height: number;
  /** On touch screens: the box to move along with the page. */
  ride: { el: HTMLElement; spare: number } | null;
  shown: boolean;
};

/** `onLost` is called when the browser takes the graphics context away. */
export default function Board3D({ onLost }: { onLost: () => void }) {
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    // Our own canvas each time: a context is gone for good once its root unmounts.
    const canvas = document.createElement('canvas');
    el.append(canvas);

    const world = new World();
    const input: Input = {
      scroll: window.scrollY, at: window.scrollY, pointer: null, look: { x: 0, y: 0, on: 0 }, runs: new Map(), dpr: 1, height: 1, ride: null, shown: false,
    };
    const camera = new PerspectiveCamera();
    const root: ReconcilerRoot<HTMLCanvasElement> = createRoot(canvas);
    let state: RootState | null = null;
    let gone = false;
    const draw = () => {
      if (!document.hidden) state?.invalidate();
    };

    const measure = () => {
      const width = el.clientWidth;
      const full = el.clientHeight;
      const riding = window.matchMedia(TOUCH).matches;
      const height = riding ? full / (1 + 2 * SPARE) : full;
      const layout = measurePage(width, height, (full - height) / 2);
      if (!layout) return;
      input.height = height;
      input.ride = riding ? { el, spare: layout.spare } : null;
      if (!riding) el.style.transform = '';
      // Phones have many small pixels and small batteries.
      input.dpr = Math.min(window.devicePixelRatio || 1, layout.shape === 'wide' ? 1.75 : 1.5);
      world.measure(layout);
      if (state) {
        state.setDpr(input.dpr);
        state.setSize(width, full);
      }
      draw();
    };
    const theme = () => {
      colour(world);
      draw();
    };

    const onScroll = () => {
      input.scroll = window.scrollY;
      draw();
    };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      input.pointer = { x: event.clientX, y: event.clientY };
      draw();
    };
    const onLeave = () => {
      input.pointer = null;
      draw();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      document.documentElement.removeAttribute('data-board');
      onLost();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    observer.observe(el);
    const unsubscribe = subscribeTheme(theme);
    const unrun = onRunPlay((route) => {
      const since = input.runs.get(route);
      if (since !== undefined && since < 0.7) return;
      input.runs.set(route, 0);
      draw();
    });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', draw);
    canvas.addEventListener('webglcontextlost', lost);
    document.fonts?.ready.then(() => !gone && measure());

    colour(world);
    measure();
    void root
      .configure({
        frameloop: 'demand',
        dpr: input.dpr,
        size: { width: el.clientWidth, height: el.clientHeight, top: 0, left: 0 },
        camera,
        flat: true,
        linear: true,
        gl: { alpha: true, antialias: true, powerPreference: 'high-performance', stencil: false },
        onCreated: (made) => {
          state = made;
          made.invalidate();
        },
      })
      .then(() => {
        if (!gone) root.render(<Play world={world} input={input} />);
      });

    return () => {
      gone = true;
      observer.disconnect();
      unsubscribe();
      unrun();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', draw);
      canvas.removeEventListener('webglcontextlost', lost);
      document.documentElement.removeAttribute('data-board');
      document.querySelector('[data-dot]')?.removeAttribute('data-home');
      root.unmount();
      world.dispose();
      canvas.remove();
    };
  }, [onLost]);

  return <div ref={holder} className={styles.canvas} data-board-canvas aria-hidden="true" />;
}

function Play({ world, input }: { world: World; input: Input }) {
  useFrame((state, delta) => step(world, input, state, delta));
  return <primitive object={world.root} />;
}

/** One frame. Asks for another only while something is still on its way. */
function step(world: World, input: Input, state: RootState, delta: number): void {
  // After a rest the first step would otherwise cover the whole pause.
  const dt = Math.min(delta, 1 / 24);
  let moving = false;

  // The play follows the page. Far jumps are cut short, so nobody waits for them.
  const gap = input.scroll - input.at;
  const far = input.height * 1.6;
  if (Math.abs(gap) > far) input.at = input.scroll - Math.sign(gap) * far;
  input.at += (input.scroll - input.at) * (1 - Math.exp(-9 * dt));
  if (Math.abs(input.scroll - input.at) < 0.4) input.at = input.scroll;
  else moving = true;

  const { pointer, look } = input;
  const to = pointer ? { x: (pointer.x / state.size.width) * 2 - 1, y: (pointer.y / input.height) * 2 - 1 } : { x: 0, y: 0 };
  const k = 1 - Math.exp(-5 * dt);
  look.x += (to.x - look.x) * k;
  look.y += (to.y - look.y) * k;
  if (Math.abs(to.x - look.x) + Math.abs(to.y - look.y) > 0.004) moving = true;

  for (const [id, since] of input.runs) {
    if (since > 1.6) input.runs.delete(id);
    else input.runs.set(id, since + dt);
    moving = true;
  }

  // Touch scrolling does not wait for us. Fixed to the glass, a late frame would slip
  // against the words; placed on the page, it is carried along until the next one.
  if (input.ride) input.ride.el.style.transform = `translate3d(0, ${input.scroll - input.ride.spare}px, 0)`;

  const settling = world.update(state.camera as PerspectiveCamera, input.scroll, input.at, look, pointer, input.runs, state.viewport.dpr, dt);
  const dot = document.querySelector('[data-dot]');
  if (dot && dot.hasAttribute('data-home') !== world.home) dot.toggleAttribute('data-home', world.home);

  if (moving || settling) state.invalidate();
  if (!input.shown) {
    input.shown = true;
    // Drawn at the end of this frame, so show it on the next.
    requestAnimationFrame(() => document.querySelector('[data-board-canvas] canvas') && document.documentElement.setAttribute('data-board', 'live'));
  }
}

function measurePage(width: number, height: number, spare: number): Layout | null {
  const shape: Shape = window.matchMedia(WIDE).matches ? 'wide' : 'narrow';
  const y = window.scrollY;
  const rect = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top + y, w: r.width, h: r.height };
  };
  // The words themselves, not the box they are laid out in.
  const words = (el: Element) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return { x: r.left, y: r.top + y, w: r.width, h: r.height };
  };
  const boxes = ORDER.map((id) => {
    const el = document.querySelector<SVGSVGElement>(`svg[data-scene="${id}"][data-shape="${shape}"]`);
    if (!el) return null;
    const r = rect(el);
    return { left: r.x, top: r.y, scale: r.w / el.viewBox.baseVal.width };
  });
  const hero = document.querySelector('[data-court="hero"]');
  const contact = document.querySelector('[data-court="contact"]');
  const dot = document.querySelector('[data-dot]');
  if (!hero || !contact || !dot || !width || !height || boxes.some((b) => !b || !b.scale)) return null;
  const d = rect(dot);
  const letter = parseFloat(getComputedStyle(dot).fontSize);
  return {
    shape,
    width,
    height,
    spare,
    page: document.documentElement.scrollHeight + (height - window.innerHeight),
    boxes: boxes as Layout['boxes'],
    edges: [rect(hero).y + rect(hero).h, rect(contact).y],
    calm: [...document.querySelectorAll('[data-calm]')].map(words).filter((r) => r.w > 0),
    // The ink of a full stop sits on the baseline, about a tenth of the letter up.
    dot: { x: d.x + d.w / 2, y: d.y + d.h / 2 + letter * 0.24, r: letter * 0.155 },
  };
}

function colour(world: World): void {
  const court = document.querySelector('[data-court="hero"]');
  const board = document.querySelector('[data-board-surface]');
  if (!court || !board) return;
  const read = (el: Element): Colours => {
    const style = getComputedStyle(el);
    const get = (name: string) => rgb(style.getPropertyValue(name));
    return {
      mark: get('--mark'), side: get('--mark-side'), lines: get('--lines'), shadow: get('--shadow'), quiet: get('--quiet'), ground: get('--stock'),
    };
  };
  const style = getComputedStyle(court);
  world.colour(read(court), read(board), rgb(style.getPropertyValue('--mark-2')), rgb(style.getPropertyValue('--mark-2-side')));
}

/** The tokens are all hex, which the build may shorten to three digits. */
function rgb(value: string): [number, number, number] {
  const hex = value.trim().replace('#', '');
  const n = parseInt(hex.length === 3 ? hex.replace(/./g, '$&$&') : hex, 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
