// The court's moving parts: one canvas, one animation loop, no React.
import { describe, nextShot } from '../../lib/game/agent.ts';
import type { Attempt } from '../../lib/game/agent.ts';
import { CALLOUTS, CALLOUT_TIME, NEW_VISIT, releaseCallout, resultCallout, tally } from '../../lib/game/callouts.ts';
import type { CalloutId } from '../../lib/game/callouts.ts';
import { NO_LOOP, spoken } from '../../lib/game/loop.ts';
import type { Loop, Step } from '../../lib/game/loop.ts';
import {
  DT, GRAVITY, MAX_ANGLE, MIN_ANGLE, RELEASE, assist, launch, nextHoop, step, velocity,
} from '../../lib/game/physics.ts';
import type { Ball, Hoop, Outcome, Shot } from '../../lib/game/physics.ts';
import { makeCamera } from '../../lib/game/view.ts';
import type { Camera } from '../../lib/game/view.ts';
import { subscribeTheme } from '../../lib/theme.ts';
import type { Court3D } from './court3d.ts';
import { draw } from './draw.ts';
import type { Palette, Point, Scene } from './draw.ts';
import { cheerPose, heldPose, mixPose, poseGap, releasePose, restPose } from './player.ts';
import type { Pose } from './player.ts';

export type EngineEvents = {
  /** A passing note is only true until the next one, which replaces it. `aside` is only read out. */
  note: (text: string, passing?: boolean, aside?: string) => void;
  clearNotes: () => void;
  agent: (state: AgentState) => void;
  /** The agent has moved on to another step. */
  loop: (loop: Loop) => void;
  /** The visitor's baskets in a row, after each of their shots. */
  streak: (streak: number) => void;
  announce: (text: string) => void;
  callout: (shown: ShownCallout | null) => void;
  make: () => void;
  /** A drag, a shot or an agent run has started or ended. */
  busy: (busy: boolean) => void;
};

/** `key` is new for every showing. `leaving` is set for the exit. */
export type ShownCallout = { id: CalloutId; key: number; leaving: boolean };

/** Running now, or has had a turn at this hoop and can have it back, or neither. */
export type AgentState = 'running' | 'back' | 'fresh';

type Phase = 'ready' | 'winding' | 'flight' | 'made';

const FIRST_HOOP: Hoop = { x: 4.8, y: 3.05 };
/** Agent wind-up: bend, hold, then drive up into the shot. */
const LOAD_TIME = 0.45;
const DRIVE_AT = 0.6;
const FIRE_AT = 0.76;
/** How long the hop lasts and how long the ball takes to leave the hands. */
const HOP_TIME = 0.42;
const LEAVE_TIME = 0.13;
const MAX_AGENT_SHOTS = 10;
/** Lettering exit, and how long a callout is up at least if another is waiting. */
const CALLOUT_EXIT = 0.16;
const CALLOUT_LEAST = 0.6;
/** The card turns this soon after the swish at the latest. */
const MAKE_BY = 1.65;
/** How long the agent looks at a miss before it says what it will change. */
const LOOK_TIME = 0.45;
/** Falling this far below the rim, a ball has missed and cannot touch anything. */
const MISSED_BELOW = 0.6;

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
  /** The agent has had a turn at this hoop. */
  private agentRan = false;
  /** Shots the agent has taken in this run. */
  private runShots = 0;
  /** A person took over while the agent's ball was in the air. */
  private handover = false;
  /** Every shot at this hoop, by anyone. */
  private history: Attempt[] = [];
  private shotBy: 'agent' | 'user' = 'user';
  private plan = '';
  private loop: Loop = NO_LOOP;

  /** The visitor's own shooting, for as long as the page is open. */
  private visit = NEW_VISIT;
  /** A streak to beat, until it is beaten. */
  private goal: number | null = null;
  /** At this hoop: someone took over from the agent, or gave the ball back to it. */
  private tookOver = false;
  private handedBack = false;
  /** The same two facts, and whether this is the agent's first guess, as the shot left. */
  private story = { tookOver: false, handedBack: false, opening: false };
  private called = false;
  private callout: (ShownCallout & { since: number }) | null = null;
  private waiting: CalloutId | null = null;
  private calloutKey = 0;
  private calloutTimer = 0;

  private pose: Pose = heldPose(0);
  private lift = 0;
  /** Gap between where the hands had the ball and where its flight starts. */
  private leave = { x: 0, y: 0 };
  private shot: Shot | null = null;
  private trace: Point[] = [];
  private tracing: Point[] = [];
  private mark: number | null = null;

  private canvas: HTMLCanvasElement | null = null;
  /** Draws instead of the flat canvas while there is one. */
  private stage: Court3D | null = null;
  private camera: Camera | null = null;
  private palette: Palette | null = null;
  private frame = 0;
  private last = 0;
  private spare = 0;
  private reduced = false;
  private busy = false;

  constructor(events: EngineEvents) {
    this.events = events;
  }

  attach(wrap: HTMLElement, canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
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
      this.stage?.resize(this.camera);
      this.render();
    };
    const theme = () => {
      this.readPalette(wrap);
      this.stage?.colour(this.palette!);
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
    // The same file as the kana on the name plate, so normally it is here already.
    document.fonts?.load("40px 'Dela Gothic One'", 'ガゴコスッドバパビュロンカ').catch(() => {});
    resize();

    return () => {
      alive = false;
      observer.disconnect();
      unsubscribe();
      motion.removeEventListener('change', readMotion);
      this.stopAgent();
      this.clearCallouts();
      this.readyBall();
      this.pose = this.targetPose();
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.canvas = null;
    };
  }

  /** Hand the drawing to the 3D court, or take it back with null. */
  setStage(stage: Court3D | null) {
    this.stage = stage;
    if (stage && this.camera && this.palette) {
      stage.resize(this.camera);
      stage.colour(this.palette);
    }
    this.render();
  }

  setGoal(goal: number | null) {
    this.goal = goal;
  }

  setPaused(paused: boolean) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (paused) {
      this.stopAgent();
      this.clearCallouts();
      this.dragFrom = null;
      this.pulled = null;
      if (this.phase !== 'made') {
        this.readyBall();
        this.pose = this.targetPose();
        this.lift = 0;
      }
    } else if (this.phase === 'made') {
      this.reset();
    }
    this.render();
  }

  /** Move the hoop and hand over a new ball. */
  reset() {
    this.stopAgent();
    this.clearCallouts();
    this.events.clearNotes();
    this.tookOver = false;
    this.handedBack = false;
    this.hoop = nextHoop(this.hoop);
    this.trace = [];
    this.mark = null;
    this.swish = 0;
    this.history = [];
    this.agentRan = false;
    this.setLoop(NO_LOOP);
    this.readyBall();
    this.syncAgent();
    this.render();
  }

  toggleAgent() {
    if (this.paused) return;
    if (this.phase === 'flight' && this.ball?.made) {
      // It is already in, so there is nobody to swap with. Get on with it.
      this.finishMake();
      return;
    }
    if (this.agentOn) {
      this.takeOver();
      this.render();
      return;
    }
    if (this.phase === 'made') this.reset();
    const inTheAir = this.phase === 'flight' && this.ball !== null && !this.ball.done;
    this.dragFrom = null;
    this.pulled = null;
    this.keyboardAim = false;
    if (this.agentRan && this.history.length) this.handedBack = true;
    this.agentOn = true;
    this.agentRan = true;
    this.handover = false;
    // A shot already on its way counts before the agent has its turn.
    this.runShots = inTheAir && this.shotBy === 'agent' ? 1 : 0;
    this.syncAgent();
    if (inTheAir) {
      this.events.note('The agent is up once this one lands.', true);
      return;
    }
    if (!this.history.length) this.events.clearNotes();
    const next = nextShot(this.history);
    this.events.note(next.note, false, spoken(next.shot));
    this.plan = next.plan;
    this.runShots = 1;
    this.windUp(next.shot);
  }

  /** Stop the agent and give the person the ball, continuing from where it was. */
  private takeOver() {
    if (!this.agentOn) return;
    this.agentOn = false;
    this.tookOver = true;
    const flying = this.phase === 'flight' && this.ball !== null;
    if (flying && !this.ball!.done) {
      // Let it land and count it first.
      this.handover = true;
      this.events.note("You've got the ball once this one lands.", true);
    } else if (this.phase === 'winding' && this.shot) {
      this.seedAim(this.shot);
      this.readyBall();
      this.handOverNote();
    } else {
      if (flying) this.readyBall();
      const next = nextShot(this.history);
      this.plan = next.plan;
      this.seedAim(next.shot);
      this.handOverNote();
    }
    this.syncAgent();
  }

  private handOverNote() {
    this.events.note(`You've got the ball. The agent was about to ${this.plan}.`);
  }

  private seedAim(shot: Shot) {
    this.aim = { angleDeg: Math.round(shot.angleDeg), power: Math.round(shot.power * 100) / 100 };
  }

  private setLoop(change: Partial<Loop>) {
    this.loop = { ...this.loop, ...change };
    this.events.loop(this.loop);
  }

  /** Light a step, once, while the agent has the ball. */
  private at(step: Step, change: Partial<Loop> = {}) {
    if (this.loop.step !== step) this.setLoop({ step, ...change });
  }

  private syncAgent() {
    if (!this.agentOn && !this.handover && this.loop.step) this.setLoop({ step: null });
    this.events.agent(this.agentOn ? 'running' : this.agentRan && this.history.length && this.phase !== 'made' ? 'back' : 'fresh');
  }

  pointerDown(id: number, x: number, y: number): boolean {
    if (this.paused || this.dragFrom || !this.takeBall()) return false;
    this.keyboardAim = false;
    this.clearCallouts();
    this.dragFrom = { id, x, y };
    this.pulled = null;
    this.render();
    return true;
  }

  pointerMove(id: number, x: number, y: number) {
    if (!this.camera || this.dragFrom?.id !== id) return;
    this.pulled = this.shotFromPull(x - this.dragFrom.x, y - this.dragFrom.y);
    this.start();
    this.render();
  }

  pointerUp(id: number, cancelled: boolean) {
    if (this.dragFrom?.id !== id) return;
    const shot = this.pulled;
    this.dragFrom = null;
    this.pulled = null;
    if (shot && !cancelled && !this.paused) this.shootByHand(shot);
    else this.start();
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
    const interrupted = this.agentOn;
    if (this.paused || this.dragFrom || !this.takeBall()) {
      this.render();
      return true;
    }
    // The first key press during an agent run takes over without shooting.
    if (interrupted && fire) {
      this.keyboardAim = true;
      this.render();
      return true;
    }
    this.keyboardAim = true;
    this.clearCallouts();
    if (turn) {
      this.aim = {
        angleDeg: clamp(this.aim.angleDeg + turn[0], MIN_ANGLE, MAX_ANGLE),
        power: clamp(this.aim.power + turn[1], 0.05, 1),
      };
      this.events.announce(
        `Angle ${this.aim.angleDeg} degrees, power ${Math.round(this.aim.power * 100)} percent.`,
      );
      this.start();
      this.render();
    } else {
      this.shootByHand(this.aim);
    }
    return true;
  }

  blur() {
    this.keyboardAim = false;
    this.start();
  }

  /** Make the ball available to a person, taking it from the agent if need be. */
  private takeBall(): boolean {
    if (this.phase === 'flight' && this.ball?.made) return false;
    this.takeOver();
    if (this.phase === 'flight' && this.ball?.done && !this.ball.made) this.readyBall();
    return this.phase === 'ready';
  }

  private stopAgent() {
    if (!this.agentOn) return;
    this.agentOn = false;
    this.syncAgent();
  }

  private readyBall() {
    this.phase = 'ready';
    this.ball = null;
    this.shot = null;
    this.tracing = [];
    this.rotation = 0;
    this.clock = 0;
    this.announced = false;
    this.handover = false;
    this.leave = { x: 0, y: 0 };
    // Make sure the player and the ball catch up, if nothing else is moving.
    this.start();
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
    this.shotBy = 'user';
    this.fire(assist(shot, this.hoop));
  }

  private windUp(shot: Shot) {
    this.readyBall();
    this.shotBy = 'agent';
    this.shot = shot;
    this.phase = 'winding';
    this.clock = 0;
    this.at('plan', { plan: shot });
    this.start();
  }

  private fire(shot: Shot) {
    this.leave = this.reduced ? { x: 0, y: 0 } : { x: this.pose.ballX - RELEASE.x, y: this.pose.ballY - RELEASE.y };
    this.ball = launch(shot);
    this.shot = shot;
    this.phase = 'flight';
    this.clock = 0;
    this.announced = false;
    this.called = false;
    this.tracing = [];
    if (this.shotBy === 'agent') this.at('shoot', { outcome: null, change: null });
    this.story = {
      tookOver: this.tookOver,
      handedBack: this.handedBack,
      opening: this.shotBy === 'agent' && !this.history.length,
    };
    this.clearCallouts();
    const shout = releaseCallout(shot);
    if (shout) this.callOut(shout);
    this.start();
  }

  /** Show a callout now, or as soon as the one on screen has had its moment. */
  private callOut(id: CalloutId) {
    if (!this.callout) {
      this.callout = { id, key: ++this.calloutKey, leaving: false, since: performance.now() };
      this.events.callout(this.callout);
      this.calloutIn(CALLOUT_TIME[CALLOUTS[id].tier] - CALLOUT_EXIT);
      return;
    }
    this.waiting = id;
    if (!this.callout.leaving) {
      const { since } = this.callout;
      const shown = (performance.now() - since) / 1000;
      const left = CALLOUT_TIME[CALLOUTS[this.callout.id].tier] - CALLOUT_EXIT - shown;
      this.calloutIn(Math.min(left, CALLOUT_LEAST - shown));
    }
  }

  private calloutIn(seconds: number) {
    window.clearTimeout(this.calloutTimer);
    this.calloutTimer = window.setTimeout(this.turnCallout, Math.max(0, seconds) * 1000);
  }

  /** From shown to leaving, and from leaving to the next one or none. */
  private turnCallout = () => {
    if (this.callout && !this.callout.leaving) {
      this.callout = { ...this.callout, leaving: true };
      this.events.callout(this.callout);
      this.calloutIn(CALLOUT_EXIT);
      return;
    }
    const next = this.waiting;
    this.waiting = null;
    this.callout = null;
    if (next) this.callOut(next);
    else this.events.callout(null);
  };

  private clearCallouts() {
    window.clearTimeout(this.calloutTimer);
    this.waiting = null;
    if (!this.callout) return;
    this.callout = null;
    this.events.callout(null);
  }

  /** Count the shot and shout about it, as soon as it cannot turn out any other way. */
  private callResult(outcome: Outcome) {
    const { goal } = this;
    if (this.shotBy === 'user') {
      this.visit = tally(this.visit, outcome.made);
      if (goal && this.visit.streak > goal) this.goal = null;
      this.events.streak(this.visit.streak);
    }
    const shout = resultCallout({ by: this.shotBy, outcome, visit: this.visit, goal, ...this.story });
    if (shout) this.callOut(shout);
  }

  private finishMake() {
    this.phase = 'made';
    this.clock = 0;
    this.handover = false;
    this.clearCallouts();
    this.stopAgent();
    this.syncAgent();
    this.events.make();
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
    this.movePlayer(elapsed);
    if (this.swish > 0) {
      this.swish = this.swish < 0.04 ? 0 : this.swish * Math.exp(-3.2 * elapsed);
      this.swishPhase += elapsed * 17;
    }
    if (this.phase === 'winding') {
      this.clock += elapsed;
      if (this.clock >= FIRE_AT && this.shot) this.fire(this.shot);
    } else if (this.ball) {
      this.advance(elapsed);
    }
    this.render();
    const moving =
      this.phase === 'winding' ||
      this.phase === 'flight' ||
      this.swish > 0 ||
      (this.phase === 'made' && this.clock < 2) ||
      poseGap(this.pose, this.targetPose()) > 0;
    if (moving && !this.frame && this.canvas) this.frame = requestAnimationFrame(this.tick);
  };

  private targetPose(): Pose {
    if (this.phase === 'winding' && this.shot) {
      const down = Math.min(1, this.clock / LOAD_TIME);
      const drive = clamp((this.clock - DRIVE_AT) / (FIRE_AT - DRIVE_AT), 0, 1);
      const eased = 1 - (1 - down) ** 2;
      // With reduced motion there is one held pose, then the release.
      return heldPose(this.shot.power * (this.reduced ? 1 : eased * (1 - drive)));
    }
    if (this.phase === 'flight' && this.ball && this.shot) {
      if (this.ball.made) return cheerPose;
      return this.ball.done ? restPose : releasePose(this.shot.angleDeg);
    }
    if (this.phase === 'made') return cheerPose;
    const aiming = this.pulled ?? (this.keyboardAim ? this.aim : null);
    return heldPose(aiming ? aiming.power : 0);
  }

  private movePlayer(elapsed: number) {
    const target = this.targetPose();
    if (this.reduced) {
      this.pose = target;
      this.lift = 0;
      return;
    }
    const quick = this.phase === 'flight' || this.phase === 'winding' ? 18 : 12;
    this.pose = mixPose(this.pose, target, 1 - Math.exp(-quick * elapsed));
    if (poseGap(this.pose, target) < 0.004) this.pose = target;
    const t = this.phase === 'flight' && this.ball ? this.ball.t / HOP_TIME : 1;
    this.lift = t < 1 ? 0.56 * t * (1 - t) : 0;
  }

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
      const outcome: Outcome = { made: ball.made, missBy: ball.missBy, touched: ball.touched };
      if (!this.called && (ball.done || (ball.vy < 0 && ball.y < this.hoop.y - MISSED_BELOW))) {
        this.called = true;
        this.callResult(outcome);
      }
      if (ball.done && !this.announced) {
        this.announced = true;
        this.settle(outcome);
      }
      if (ball.done) this.clock += DT;
      if (this.agentOn && this.shotBy === 'agent' && this.phase === 'flight' && ball.done && !ball.made && this.clock > LOOK_TIME) {
        this.at('adjust', { change: { from: this.shot!, to: nextShot(this.history).shot } });
      }

      // The card turns once the callout for the basket has been read.
      if (this.phase === 'flight' && ball.made && this.clock > (this.callout ? MAKE_BY : 0.65)) {
        this.finishMake();
        // make() may have paused or reset the court.
        if (this.ball !== ball) return;
      } else if (this.phase === 'flight' && !ball.made && this.clock > (this.agentOn ? 1.1 : 0.8)) {
        if (this.agentOn) this.agentNext();
        else this.readyBall();
        this.syncAgent();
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
    if (!this.shot) return;
    const { made, missBy } = outcome;
    const attempt: Attempt = { shot: this.shot, outcome, by: this.shotBy };
    this.history.push(attempt);
    const number = this.history.length;
    const agents = this.shotBy === 'agent';
    if (agents) {
      this.trace = this.tracing;
      this.mark = made ? null : missBy;
      this.at('measure', { outcome, marks: [...this.loop.marks, { n: number, outcome }] });
    }

    if (made) {
      this.events.note(agents ? `Shot ${number} went in.` : 'In.');
    } else if (this.agentOn) {
      if (agents && this.runShots >= MAX_AGENT_SHOTS) {
        this.events.note(`${MAX_AGENT_SHOTS} shots and no basket. Your ball.`);
        this.stopAgent();
      } else {
        const next = nextShot(this.history);
        this.plan = next.plan;
        this.events.note(next.note, false, spoken(next.shot));
      }
    } else if (agents) {
      // Taken over while this one was in the air.
      const next = nextShot(this.history);
      this.plan = next.plan;
      this.seedAim(next.shot);
      this.events.note(describe(attempt, number));
      if (this.handover) this.handOverNote();
    } else if (missBy === null) {
      this.events.note('Never reached the rim. Pull back further.');
    } else {
      const size = `${Math.abs(missBy).toFixed(1)} m`;
      if (Math.abs(missBy) < 0.1) this.events.note('So close. Same again.');
      else if (missBy < 0) this.events.note(`${size} short. Pull back a bit more.`);
      else this.events.note(`${size} long. Ease off a bit.`);
    }
    this.handover = false;
    this.syncAgent();
  }

  private agentNext() {
    const next = nextShot(this.history);
    this.plan = next.plan;
    this.runShots++;
    this.windUp(next.shot);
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
    const busy = !this.paused && (this.dragFrom !== null || this.phase !== 'ready' || this.agentOn);
    if (busy !== this.busy) {
      this.busy = busy;
      this.events.busy(busy);
    }
    const ctx = this.canvas?.getContext('2d');
    const { camera, palette } = this;
    if (!ctx || !camera || !palette) return;

    let shown: Shot | null = null;
    if (this.phase === 'ready') shown = this.pulled ?? (this.keyboardAim ? this.aim : null);
    if (this.phase === 'winding') shown = this.shot;

    const held = this.ball === null;
    let at: Point = { x: this.pose.ballX, y: this.pose.ballY };
    if (this.ball) {
      // The flight starts at the set point; ease there from wherever the hands were.
      const left = Math.max(0, 1 - this.ball.t / LEAVE_TIME);
      at = { x: this.ball.x + this.leave.x * left, y: this.ball.y + this.leave.y * left };
    }

    const preview: Point[] = [];
    if (shown) {
      const { vx, vy } = velocity(shown);
      // Only the start of the flight: enough to aim, not enough to know.
      for (let t = 0.07; t <= 0.35; t += 0.04) {
        preview.push({ x: RELEASE.x + vx * t, y: RELEASE.y + vy * t - (GRAVITY * t * t) / 2 });
      }
    }

    const scene: Scene = {
      hoop: this.hoop,
      ball: at,
      rotation: this.rotation,
      swish: this.swish,
      swishPhase: this.swishPhase,
      pose: this.pose,
      lift: this.lift,
      held,
      preview,
      trace: this.trace,
      mark: this.mark,
    };
    if (this.stage) this.stage.draw(scene);
    else draw(ctx, camera, palette, scene);
  }
}
