// The court's moving parts: one canvas, one animation loop, no React.
import { nextShot } from '../../lib/game/agent.ts';
import type { Attempt } from '../../lib/game/agent.ts';
import {
  BALL_R, DT, GRAVITY, MAX_ANGLE, MIN_ANGLE, RELEASE, assist, launch, nextHoop, step, velocity,
} from '../../lib/game/physics.ts';
import type { Ball, Hoop, Outcome, Shot } from '../../lib/game/physics.ts';
import { subscribeTheme } from '../../lib/theme.ts';
import { draw, makeCamera } from './draw.ts';
import type { Camera, Palette, Point } from './draw.ts';

export type EngineEvents = {
  note: (text: string) => void;
  clearNotes: () => void;
  agent: (running: boolean) => void;
  announce: (text: string) => void;
  make: () => void;
};

type Phase = 'ready' | 'winding' | 'flight' | 'made';

const FIRST_HOOP: Hoop = { x: 5.1, y: 2.9 };
const MAX_AGENT_SHOTS = 10;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class CourtEngine {
  private events: EngineEvents;
  private paused = false;
  private hoop = FIRST_HOOP;
  private phase: Phase = 'ready';
  private ball: Ball | null = null;
  private rotation = 0;
  private swish = 0;
  private swishPhase = 0;
  /** Seconds in the current wind-up, or since the result of this shot. */
  private clock = 0;
  private announced = false;

  private dragFrom: { id: number; x: number; y: number } | null = null;
  private pulled: Shot | null = null;
  private keyboardAim = false;
  private aim: Shot = { angleDeg: 52, power: 0.5 };

  private agentOn = false;
  private history: Attempt[] = [];
  private shot: Shot | null = null;
  private trace: Point[] = [];
  private tracing: Point[] = [];
  private mark: number | null = null;

  private canvas: HTMLCanvasElement | null = null;
  private grab: HTMLElement | null = null;
  private camera: Camera | null = null;
  private palette: Palette | null = null;
  private frame = 0;
  private last = 0;
  private spare = 0;
  private reduced = false;

  constructor(events: EngineEvents) {
    this.events = events;
  }

  attach(wrap: HTMLElement, canvas: HTMLCanvasElement, grab: HTMLElement): () => void {
    this.canvas = canvas;
    this.grab = grab;
    let alive = true;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const readMotion = () => {
      this.reduced = motion.matches;
    };
    readMotion();
    motion.addEventListener('change', readMotion);

    const resize = () => {
      const { width, height } = wrap.getBoundingClientRect();
      // Layout size, so a flipped or scaled parent does not shrink the drawing.
      const w = wrap.clientWidth || width;
      const h = wrap.clientHeight || height;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.camera = makeCamera(w, h);
      const size = Math.max(76, this.camera.scale * 1.1);
      grab.style.width = grab.style.height = `${size}px`;
      grab.style.left = `${this.camera.x(RELEASE.x) - size / 2}px`;
      grab.style.top = `${this.camera.y(RELEASE.y) - size / 2}px`;
      this.render();
    };
    const theme = () => {
      this.readPalette(wrap);
      this.render();
    };

    this.readPalette(wrap);
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    const unsubscribe = subscribeTheme(theme);
    document.fonts?.load(`900 100px ${this.palette!.font}`, '13').then(
      () => alive && this.render(),
      () => {},
    );
    resize();

    return () => {
      alive = false;
      observer.disconnect();
      unsubscribe();
      motion.removeEventListener('change', readMotion);
      this.stopAgent();
      this.readyBall();
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.canvas = null;
      this.grab = null;
    };
  }

  setPaused(paused: boolean) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) {
      this.stopAgent();
      this.dragFrom = null;
      this.pulled = null;
      if (this.phase !== 'made') this.readyBall();
    } else if (this.phase === 'made') {
      this.reset();
    }
    this.render();
  }

  /** Move the hoop and hand over a new ball. */
  reset() {
    this.stopAgent();
    this.hoop = nextHoop(this.hoop);
    this.trace = [];
    this.mark = null;
    this.swish = 0;
    this.readyBall();
    this.render();
  }

  toggleAgent() {
    if (this.paused) return;
    if (this.agentOn) {
      this.stopAgent();
      this.readyBall();
      this.events.note('Your ball.');
      this.render();
      return;
    }
    if (this.phase === 'made') this.reset();
    this.readyBall();
    this.agentOn = true;
    this.history = [];
    this.events.agent(true);
    this.events.clearNotes();
    const { shot, note } = nextShot(this.history);
    this.events.note(note);
    this.windUp(shot);
  }

  pointerDown(id: number, x: number, y: number): boolean {
    if (this.paused || this.dragFrom || !this.takeBall()) return false;
    this.keyboardAim = false;
    this.dragFrom = { id, x, y };
    this.pulled = null;
    this.render();
    return true;
  }

  pointerMove(id: number, x: number, y: number) {
    if (!this.camera || this.dragFrom?.id !== id) return;
    this.pulled = this.shotFromPull(x - this.dragFrom.x, y - this.dragFrom.y);
    this.render();
  }

  pointerUp(id: number, cancelled: boolean) {
    if (this.dragFrom?.id !== id) return;
    const shot = this.pulled;
    this.dragFrom = null;
    this.pulled = null;
    if (shot && !cancelled && !this.paused) this.shootByHand(shot);
    else this.render();
  }

  /** Returns true if the key was used. */
  key(key: string): boolean {
    const turns: Record<string, [number, number]> = {
      ArrowUp: [2, 0],
      ArrowDown: [-2, 0],
      ArrowRight: [0, 0.02],
      ArrowLeft: [0, -0.02],
    };
    const turn = turns[key];
    const fire = key === ' ' || key === 'Enter';
    if (!turn && !fire) return false;
    if (this.paused || this.dragFrom || !this.takeBall()) return true;
    this.keyboardAim = true;
    if (turn) {
      this.aim = {
        angleDeg: clamp(this.aim.angleDeg + turn[0], MIN_ANGLE, MAX_ANGLE),
        power: clamp(this.aim.power + turn[1], 0.05, 1),
      };
      this.events.announce(
        `Angle ${this.aim.angleDeg} degrees, power ${Math.round(this.aim.power * 100)} percent.`,
      );
      this.render();
    } else {
      this.shootByHand(this.aim);
    }
    return true;
  }

  blur() {
    this.keyboardAim = false;
    this.render();
  }

  /** Make the ball available to a person, taking it from the agent if need be. */
  private takeBall(): boolean {
    if (this.agentOn) {
      this.stopAgent();
      this.readyBall();
      this.events.note('Your ball.');
    }
    if (this.phase === 'flight' && this.ball?.done && !this.ball.made) this.readyBall();
    return this.phase === 'ready';
  }

  private stopAgent() {
    if (!this.agentOn) return;
    this.agentOn = false;
    this.shot = null;
    this.events.agent(false);
  }

  private readyBall() {
    this.phase = 'ready';
    this.ball = null;
    this.shot = null;
    this.tracing = [];
    this.rotation = 0;
    this.clock = 0;
    this.announced = false;
  }

  private shotFromPull(dx: number, dy: number): Shot | null {
    const length = Math.hypot(dx, dy);
    if (length < 12) return null;
    // Screen y points down, so pulling down and left shoots up and right.
    const angleDeg = (Math.atan2(dy, -dx) * 180) / Math.PI;
    if (angleDeg < -10 || angleDeg > 100) return null;
    return { angleDeg: clamp(angleDeg, MIN_ANGLE, MAX_ANGLE), power: Math.min(1, length / this.maxPull()) };
  }

  private maxPull() {
    return clamp((this.camera?.w ?? 600) * 0.2, 90, 160);
  }

  private shootByHand(shot: Shot) {
    this.trace = [];
    this.mark = null;
    this.fire(assist(shot, this.hoop));
  }

  private windUp(shot: Shot) {
    this.readyBall();
    this.shot = shot;
    this.phase = 'winding';
    this.clock = 0;
    this.start();
  }

  private fire(shot: Shot) {
    this.ball = launch(shot);
    this.shot = shot;
    this.phase = 'flight';
    this.clock = 0;
    this.announced = false;
    this.tracing = [];
    this.start();
  }

  private start() {
    if (this.frame || !this.canvas) return;
    this.last = performance.now();
    this.spare = 0;
    this.frame = requestAnimationFrame(this.tick);
    this.render();
  }

  private tick = (now: number) => {
    this.frame = 0;
    const elapsed = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (this.swish > 0) {
      this.swish = this.swish < 0.04 ? 0 : this.swish * Math.exp(-3.2 * elapsed);
      this.swishPhase += elapsed * 17;
    }
    if (this.phase === 'winding') {
      this.clock += elapsed;
      if (this.clock >= 0.75 && this.shot) this.fire(this.shot);
    } else if (this.ball) {
      this.advance(elapsed);
    }
    this.render();
    const moving =
      this.phase === 'winding' || this.phase === 'flight' || this.swish > 0 || (this.phase === 'made' && this.clock < 2);
    if (moving && !this.frame && this.canvas) this.frame = requestAnimationFrame(this.tick);
  };

  private advance(elapsed: number) {
    this.spare += elapsed;
    while (this.spare >= DT && this.ball) {
      this.spare -= DT;
      const before: Ball = this.ball;
      const ball = step(before, this.hoop);
      this.ball = ball;
      if (!this.reduced) this.rotation += (ball.vx * DT) / 0.3;
      if (!before.done && Math.floor(ball.t * 30) !== Math.floor(before.t * 30)) {
        this.tracing.push({ x: ball.x, y: ball.y });
      }
      if (ball.made && !before.made && !this.reduced) {
        this.swish = 1;
        this.swishPhase = 0;
      }
      if (ball.done && !this.announced) {
        this.announced = true;
        this.settle({ made: ball.made, missBy: ball.missBy, touched: ball.touched });
      }
      if (ball.done) this.clock += DT;

      if (this.phase === 'flight' && ball.made && ball.y < this.hoop.y - 0.8) {
        this.phase = 'made';
        this.clock = 0;
        this.stopAgent();
        this.events.make();
        // make() may have paused or reset the court.
        if (this.ball !== ball) return;
      } else if (this.phase === 'flight' && !ball.made && this.clock > (this.agentOn ? 1.1 : 0.8)) {
        if (this.agentOn) this.agentNext();
        else this.readyBall();
        return;
      } else if (this.phase === 'made' && this.clock > 1.8) {
        // Nobody asked for a new ball, so bring one out.
        if (!this.paused) this.reset();
        return;
      }
    }
  }

  /** Record the result of a shot as soon as it is known. */
  private settle(outcome: Outcome) {
    const { made, missBy } = outcome;
    if (!this.agentOn) {
      if (made) this.events.note('In.');
      else if (missBy === null) this.events.note('Never reached the rim. Pull back further.');
      else {
        const size = `${Math.abs(missBy).toFixed(1)} m`;
        if (Math.abs(missBy) < 0.1) this.events.note('So close. Same again.');
        else if (missBy < 0) this.events.note(`${size} short. Pull back a bit more.`);
        else this.events.note(`${size} long. Ease off a bit.`);
      }
      return;
    }
    if (!this.shot) return;
    this.history.push({ shot: this.shot, outcome });
    this.trace = this.tracing;
    this.mark = made ? null : missBy;
    if (made) {
      this.events.note(`Shot ${this.history.length} went in.`);
    } else if (this.history.length >= MAX_AGENT_SHOTS) {
      this.events.note(`${MAX_AGENT_SHOTS} shots and no basket. Your ball.`);
      this.stopAgent();
    } else {
      this.events.note(nextShot(this.history).note);
    }
  }

  private agentNext() {
    this.windUp(nextShot(this.history).shot);
  }

  private readPalette(el: HTMLElement) {
    const style = getComputedStyle(el);
    const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    this.palette = {
      sky: token('--sky', '#cfe3fa'),
      court: token('--court', '#1f5fbf'),
      paint: token('--paint', '#f2792b'),
      line: token('--line', '#f7faff'),
      ink: token('--ink', '#10203d'),
      night: document.documentElement.classList.contains('dark'),
      font: token('--font-display', 'sans-serif'),
    };
  }

  private render() {
    const ctx = this.canvas?.getContext('2d');
    const { camera, palette } = this;
    if (!ctx || !camera || !palette) return;

    let shown: Shot | null = null;
    let strength = 1;
    if (this.phase === 'ready') shown = this.pulled ?? (this.keyboardAim ? this.aim : null);
    if (this.phase === 'winding') {
      shown = this.shot;
      const t = Math.min(1, this.clock / 0.45);
      strength = 1 - (1 - t) ** 3;
    }

    let at: Point = this.ball ?? RELEASE;
    const preview: Point[] = [];
    if (shown) {
      const { vx, vy } = velocity(shown);
      const speed = Math.hypot(vx, vy);
      // Narrow courts have little room behind the stand, so the ball travels less there.
      const room = (camera.x(RELEASE.x) - BALL_R * camera.scale) * 1.4;
      const pull = (shown.power * Math.min(this.maxPull(), room) * strength) / camera.scale;
      at = {
        x: Math.max((BALL_R * camera.scale - camera.originX) / camera.scale, RELEASE.x - (vx / speed) * pull),
        y: Math.max(BALL_R, RELEASE.y - (vy / speed) * pull),
      };
      // Only the start of the flight: enough to aim, not enough to know.
      for (let t = 0.06; t <= 0.34; t += 0.04) {
        preview.push({ x: RELEASE.x + vx * t, y: RELEASE.y + vy * t - (GRAVITY * t * t) / 2 });
      }
    }

    if (this.grab) this.grab.style.display = this.paused || this.phase === 'made' ? 'none' : 'block';

    draw(ctx, camera, palette, {
      hoop: this.hoop,
      ball: at,
      rotation: this.rotation,
      swish: this.swish,
      swishPhase: this.swishPhase,
      sling: shown !== null && shown.power > 0.02,
      preview,
      trace: this.trace,
      mark: this.mark,
    });
  }
}
