// Gravity: feels which side of a phone is the lowest, so the dice can roll there (how they do that is in
// tumble.ts). People hold a phone at a slant all the time, also while they read what they rolled. So lying dice
// only get going when the phone is tilted further or to another side than it was, and a slow drift doesn't count. A
// quick flick of the phone also gets them going, even when it's held level again right after. And when the phone is swung with
// the arm, the dice are carried along, and fly on when the phone slows down.
// The sums use no browser code, so the tests can run them too.
import { makeSensorSwitch, type SensorSwitch } from './sensor.ts';

/** How much the picture leans to the right (x) and toward the viewer (z, the bottom of the page): 0 is level, 1 is straight up and down. */
export interface Lean { x: number; z: number }

/** How far the phone has to lean before dice roll (0.17 is 10 degrees; less is flat enough), and how much that must have changed. */
export const FLAT = 0.17;
const CHANGE = 0.2;
/** How quickly the lean follows the sensor, which takes the trembling of a hand out, and how slowly a new way of holding the phone becomes the usual one (seconds). */
const STEADY = 0.06;
const USUAL = 3;

/** A flick is a jerk of the phone that is at least this hard (metres per second, per second: walking stays under about 6), or a turn of the wrist that changes the lean by so much within so many milliseconds. After one it takes a while before the next can come, or the way back would be one too. */
const JERK = 7;
const TWIST = 0.25;
const QUICK = 120;
const REST = 500;

/** A swing of the arm is gentler than a flick but goes on for longer, so it's told by the speed it builds up (metres per second). Up to SLOW nothing happens (that covers walking and a trembling hand), from FAST on it counts in full. */
const SLOW = 0.4;
const FAST = 0.7;
/** The sensor only feels changes of speed, so the speed is a sum of those. Its small mistakes add up too, so what is older than about this (seconds) is forgotten. */
const FORGET = 1.2;

/** Where the choice is kept in this browser. */
const KEY = 'polydice-goblin.gravity';

/**
 * The lean of the page, from the angles a browser gives for the phone: `beta` is how far its top is lifted, `gamma` how
 * far its right side is down, and `turned` how far the page is turned on the phone (90 when the phone lies on its left side).
 */
export function leanOf(beta: number, gamma: number, turned: number): Lean {
  const [right, top] = downOf(beta, gamma);
  return onPage(right, top, turned);
}

/** Where down is, seen from the phone: how far to its right, to its top and out of its screen. */
export function downOf(beta: number, gamma: number): [number, number, number] {
  const [b, g] = [(beta * Math.PI) / 180, (gamma * Math.PI) / 180];
  return [Math.cos(b) * Math.sin(g), -Math.sin(b), -Math.cos(b) * Math.cos(g)];
}

/** A direction on the phone (to its right and its top) as one on the page, which may be turned on it. */
export function onPage(right: number, top: number, turned: number): Lean {
  const t = (turned * Math.PI) / 180;
  return { x: right * Math.cos(t) - top * Math.sin(t), z: -(right * Math.sin(t) + top * Math.cos(t)) };
}

/** Whether the phone went from `usual` to a lean that should get lying dice going. Bringing it back to level doesn't: then nothing is lower than it was. */
export function tipped(usual: Lean, now: Lean): boolean {
  const steep = Math.hypot(now.x, now.z);
  return steep > FLAT && steep > Math.hypot(usual.x, usual.z) * 0.85 && Math.hypot(now.x - usual.x, now.z - usual.z) > CHANGE;
}

/** Listens for flicks: `leaned` hears every lean and `jerked` every movement along the page, with the time in milliseconds. Both give the way the dice should go (its length says how hard, about 0.3 to 1), or null. */
export function makeFlickSpotter() {
  let leans: (Lean & { t: number })[] = []; // the ones of the last moments
  let quietUntil = -Infinity;
  /** Passes a flick on, unless there was one just now. */
  const flick = (x: number, z: number, now: number): Lean | null => {
    if (now < quietUntil) return null;
    quietUntil = now + REST;
    const k = Math.min(1, 1 / Math.hypot(x, z));
    return { x: x * k, z: z * k };
  };
  return {
    /** Compares the lean with the ones just before. (Bringing the phone back to level quickly isn't a flick: the dice should just stop then.) */
    leaned({ x, z }: Lean, now: number): Lean | null {
      leans = [...leans.filter((l) => now - l.t <= QUICK), { x, z, t: now }];
      const [dx, dz] = [x - leans[0]!.x, z - leans[0]!.z];
      return Math.hypot(dx, dz) > TWIST && Math.hypot(x, z) > Math.hypot(leans[0]!.x, leans[0]!.z) * 0.85 ? flick(dx * 2, dz * 2, now) : null;
    },
    /** The dice go the way the phone was jerked. */
    jerked: ({ x, z }: Lean, now: number): Lean | null => (Math.hypot(x, z) > JERK ? flick(x / 20, z / 20, now) : null),
  };
}

/** What a swing does to the dice at one moment: how much speed they get along the page (metres per second), and whether the swing was fast enough to get lying dice going. */
export interface Carry extends Lean { fast: boolean }

/**
 * Follows how fast the phone moves along the page. While a swing speeds up, the dice are carried along by the table. When the phone
 * slows down they want to keep their speed, like things on a car seat when the car brakes: `moved` gives that part of it.
 */
export function makeSwingSpotter() {
  let speed: Lean = { x: 0, z: 0 };
  let top = 0; // the fastest of this swing
  let last = -Infinity;
  return {
    /** Hears one movement (metres per second, per second), with the time in milliseconds. Gives what the dice keep of the speed the phone just lost, or null. */
    moved({ x, z }: Lean, now: number): Carry | null {
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      const was = speed;
      const fast = Math.hypot(was.x, was.z);
      const k = Math.exp(-seconds / FORGET);
      speed = { x: was.x * k + x * seconds, z: was.z * k + z * seconds };
      const turned = speed.x * was.x + speed.z * was.z <= 0; // (it now goes the other way: that's a new swing)
      top = Math.max(turned ? 0 : top, Math.hypot(speed.x, speed.z));
      const lost = fast && -((x * was.x + z * was.z) / fast) * seconds;
      const counts = Math.min(1, (Math.max(top, fast) - SLOW) / (FAST - SLOW));
      if (lost <= 0 || counts <= 0) return null;
      const share = (Math.min(lost, fast) * counts) / fast;
      return { x: was.x * share, z: was.z * share, fast: counts === 1 };
    },
    /** Whether this way is against a swing that's going on. Then it's no flick, but the arm that brakes or the wrist that gives way. */
    against: ({ x, z }: Lean) => Math.hypot(speed.x, speed.z) > SLOW && x * speed.x + z * speed.z < 0,
  };
}

/** The switch for gravity, and what the phone feels. */
export interface Tilt extends SensorSwitch {
  /** How the phone leans now. */
  lean(): Lean;
  /** How it's moved along the page right now (metres per second, per second). */
  moving(): Lean;
  /** Whether it was tilted, compared to how it was held before. */
  tipped(): boolean;
  /** Takes how it's held now as the usual way. */
  settle(): void;
}

/** Makes the switch, as it was left last time. `felt` runs after every measurement, `flicked` at a flick, with the way the dice should go, and `swung` while a swing slows down. */
export function makeTilt(felt: () => void, flicked: (way: Lean) => void, swung: (carry: Carry) => void): Tilt {
  const spot = makeFlickSpotter();
  const swing = makeSwingSpotter();
  let moving: Lean = { x: 0, z: 0 };
  let down: [number, number, number] | null = null; // seen from the phone
  let lean: Lean = { x: 0, z: 0 };
  let usual: Lean | null = null; // (none before the first measurement)
  let last = 0;

  /** Goes a part of the way from one lean to another: `seconds` is how much time went by, `slow` how long it takes to get most of the way. */
  const toward = (from: Lean, to: Lean, seconds: number, slow: number): Lean => {
    const k = 1 - Math.exp(-seconds / slow);
    return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
  };

  /** How far the page is turned on the phone. (Older iPhones only have the second one.) */
  const turned = () => screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;

  /** Hears how the phone is held. */
  function held(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return; // (a device without the sensor says so once)
    const now = performance.now();
    const seconds = Math.min(1, (now - last) / 1000);
    last = now;
    down = downOf(e.beta, e.gamma);
    const to = leanOf(e.beta, e.gamma, turned());
    lean = usual ? toward(lean, to, seconds, STEADY) : to;
    usual = usual ? toward(usual, lean, seconds, USUAL) : to;
    felt();
    const way = spot.leaned(to, now);
    if (way && !swing.against(way)) flicked(way);
  }

  /** Hears how the phone is moved. */
  function moved(e: DeviceMotionEvent) {
    const [a, all] = [e.acceleration, e.accelerationIncludingGravity];
    if (!down || a?.x == null || a.y == null || a.z == null || all?.x == null || all.y == null || all.z == null) return;
    // iPhones count every direction the other way round than other phones. Gravity tells which kind this is: lying still, a phone should be pushed up.
    const up = (all.x - a.x) * down[0] + (all.y - a.y) * down[1] + (all.z - a.z) * down[2];
    const sign = up > 0 ? -1 : 1;
    const now = performance.now();
    moving = onPage(a.x * sign, a.y * sign, turned());
    const way = swing.against(moving) ? null : spot.jerked(moving, now);
    if (way) flicked(way);
    const carry = swing.moved(moving, now);
    if (carry) swung(carry);
  }

  const button = makeSensorSwitch(KEY, { deviceorientation: held, devicemotion: moved });
  return {
    ...button,
    /** The same, but it forgets how the phone was held: that may be long ago when it's turned on again. */
    turn(want) { usual = null; lean = { x: 0, z: 0 }; return button.turn(want); },
    lean: () => lean,
    moving: () => moving,
    tipped: () => Boolean(usual) && tipped(usual!, lean),
    /** Until the first measurement there is nothing to take. */
    settle() { if (usual) usual = lean; },
  };
}
