// Gravity: feels which side of a phone is the lowest, so the dice can roll there (how they do that is in
// tumble.ts). People hold a phone at a slant all the time, also while they read what they rolled. So lying dice
// only get going when the phone is tilted further or to another side than it was, and a slow drift doesn't count. A
// quick flick of the phone also gets them going, even when it's held level again right after. And every
// movement of the phone pushes the dice, as if they were in a jar.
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

/** A flick is a turn of the wrist that changes the lean by so much within so many milliseconds. The next one can come after REST, but one the other way only after BACK: until then it's the wrist that turns back. */
const TWIST = 0.25;
const QUICK = 120;
const REST = 250;
const BACK = 500;

/** A slower change of speed than this (metres per second, per second) does nothing: a trembling hand, and what friction holds back anyway. It takes more to lift dice off the table, or they would hop at the end of every tilt. */
const CALM = 1;
const LIFT = 4;
/** Dice whose numbers are shown only get going when the phone moves faster than this along the page (metres per second): walking with it in your hand stays under that. */
const FAST = 0.6;
/** The same for bouncing dice up from the screen (see `bounces`). */
const RISING = 0.4;
/** Turning the wrist lifts one side of the phone: about so far from where it turns (metres). */
const ARM = 0.1;
/** The sensor only feels changes of speed, so the speed is a sum of those. Its small mistakes add up too, so what is older than about this (seconds) is forgotten. */
const FORGET = 1.2;

/** Where the choice is kept in this browser. */
const KEYS = { gravity: 'polydice-goblin.gravity', overhead: 'polydice-goblin.realistic' }; // (Overhead was called Realistic first, and nobody should have to switch it on again)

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

/** Listens for quick turns of the wrist: hears every lean, with the time in milliseconds. Gives the way the dice should go (its length says how hard, about 0.5 to 1), or null. */
export function makeFlickSpotter(): (lean: Lean, now: number) => Lean | null {
  let leans: (Lean & { t: number })[] = []; // the ones of the last moments
  let last = { x: 0, z: 0, t: -Infinity }; // the last flick
  /** Compares the lean with the ones just before. (Bringing the phone back to level quickly isn't a flick: the dice should just stop then.) */
  return ({ x, z }, now) => {
    leans = [...leans.filter((l) => now - l.t <= QUICK), { x, z, t: now }];
    const from = leans[0]!;
    const [dx, dz] = [x - from.x, z - from.z];
    const far = Math.hypot(dx, dz);
    if (far <= TWIST || Math.hypot(x, z) <= Math.hypot(from.x, from.z) * 0.85) return null;
    if (now < last.t + (dx * last.x + dz * last.z < 0 ? BACK : REST)) return null;
    last = { x: dx, z: dz, t: now };
    const k = Math.min(2, 1 / far);
    return { x: dx * k, z: dz * k };
  };
}

/** What a movement of the phone does to the dice at one moment: the speed they get, seen from the phone (metres per second), to the right, up from the page and to its bottom. `fast`: whether the phone moves fast enough to get lying dice going. `bounces`: whether it went up quickly and is stopped now, so dice on it fly up. `turn`: how much of it goes up at the right side (x) and at the bottom (z), when the wrist turns. */
export interface Jolt extends Lean { up: number; fast: boolean; bounces: boolean; turn: Lean }

/** Which part of a push is left when it first has to overcome `least`. */
const above = (push: number, least: number) => Math.max(0, 1 - least / (Math.abs(push) || 1));

/**
 * Works like a jar with dice in it. The dice want to stay as they are, so when the jar is pushed to the right they end up at its
 * left side, that side takes them along, and when the jar stops they fly on to the right. Seen from the jar that's a push
 * against every change of its speed, and that's what `moved` gives.
 */
export function makeJar() {
  let speed: Lean = { x: 0, z: 0 }; // of the phone, along the page
  let rising = 0; // and up from the screen
  let last = -Infinity;
  return {
    /** Hears one movement (metres per second, per second), with the time in milliseconds. `turn` is the same for the right side and the bottom when the wrist turns. Gives the push for the dice, or null when it's too slight. */
    moved({ x, z, up = 0, turn = { x: 0, z: 0 } }: Lean & { up?: number; turn?: Lean }, now: number): Jolt | null {
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = Math.exp(-seconds / FORGET);
      speed = { x: speed.x * k + x * seconds, z: speed.z * k + z * seconds };
      rising = rising * k + up * seconds;
      const flat = -above(Math.hypot(x, z), CALM) * seconds;
      const side = -above(Math.hypot(turn.x, turn.z), LIFT) * seconds;
      const jolt = { x: x * flat, up: -up * above(up, LIFT) * seconds, z: z * flat, fast: Math.hypot(speed.x, speed.z) > FAST, bounces: up < -LIFT && rising > RISING, turn: { x: turn.x * side, z: turn.z * side } };
      return flat || jolt.up || side ? jolt : null;
    },
  };
}

/** How far the phone has to be past upright before its glass is the lower side, or its back again: at just upright it would go back and forth. */
const PAST = 0.08;

/** The switch for gravity, and what the phone feels. */
export interface Tilt extends SensorSwitch {
  /** How the phone leans now. */
  lean(): Lean;
  /** Whether its screen faces down, as when somebody lies on their back and holds it over their face. */
  over(): boolean;
  /** Whether it was tilted, or turned over, compared to how it was held before. */
  tipped(): boolean;
  /** Takes how it's held now as the usual way. */
  settle(): void;
}

/** Makes the switch, as it was left last time. (There are two: with `overhead`, dice also fall onto the glass, so only that one tells when the screen faces down.) `felt` runs after every measurement, `flicked` at a flick, with the way the dice should go, and `jolted` when it's moved, with the push the dice feel. */
export function makeTilt(kind: keyof typeof KEYS, felt: () => void, flicked: (way: Lean) => void, jolted: (jolt: Jolt) => void): Tilt {
  const spot = makeFlickSpotter();
  const jar = makeJar();
  let turn: Lean = { x: 0, z: 0 }; // how quickly the sides come up faster
  let sides: Lean & { of: Lean } = { x: 0, z: 0, of: { x: 0, z: 0 } }; // how fast the sides came up, and for which lean
  let down: [number, number, number] | null = null; // seen from the phone
  let lean: Lean = { x: 0, z: 0 };
  let usual: Lean | null = null; // (none before the first measurement)
  let last = 0;
  let over = false;
  let was = false; // the same, when it was held the usual way

  /** Goes a part of the way from one lean to another: `seconds` is how much time went by, `slow` how long it takes to get most of the way. */
  const toward = (from: Lean, to: Lean, seconds: number, slow: number): Lean => {
    const k = 1 - Math.exp(-seconds / slow);
    return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
  };

  /** How far the page is turned on the phone. (Older iPhones only have the second one.) */
  const turned = () => screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;

  /** Works out how fast the sides of the phone come up, and how quickly that changes. */
  function lifted(to: Lean, seconds: number) {
    const k = seconds > 0 && usual ? -ARM / seconds / Math.sqrt(Math.max(0.25, 1 - to.x ** 2 - to.z ** 2)) * (down![2] > 0 ? -1 : 1) : 0;
    const [x, z] = [(to.x - sides.of.x) * k, (to.z - sides.of.z) * k];
    turn = k ? { x: (x - sides.x) / seconds, z: (z - sides.z) / seconds } : { x: 0, z: 0 };
    sides = { x, z, of: to };
  }

  /** Hears how the phone is held. */
  function held(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return; // (a device without the sensor says so once)
    const now = performance.now();
    const seconds = Math.min(1, (now - last) / 1000);
    last = now;
    down = downOf(e.beta, e.gamma);
    if (kind === 'overhead' && Math.abs(down[2]) > PAST) over = down[2] > 0;
    if (!usual) was = over;
    const to = leanOf(e.beta, e.gamma, turned());
    lifted(to, seconds);
    lean = usual ? toward(lean, to, seconds, STEADY) : to;
    usual = usual ? toward(usual, lean, seconds, USUAL) : to;
    felt();
    const way = spot(to, now);
    if (way) flicked(way);
  }

  /** Hears how the phone is moved. */
  function moved(e: DeviceMotionEvent) {
    const [a, all] = [e.acceleration, e.accelerationIncludingGravity];
    if (!down || a?.x == null || a.y == null || a.z == null || all?.x == null || all.y == null || all.z == null) return;
    // iPhones count every direction the other way round than other phones. Gravity tells which kind this is: lying still, a phone should be pushed up.
    const up = (all.x - a.x) * down[0] + (all.y - a.y) * down[1] + (all.z - a.z) * down[2];
    const sign = up > 0 ? -1 : 1;
    const jolt = jar.moved({ ...onPage(a.x * sign, a.y * sign, turned()), up: a.z * sign, turn }, performance.now());
    if (jolt) jolted(jolt);
  }

  const button = makeSensorSwitch(KEYS[kind], { deviceorientation: held, devicemotion: moved });
  return {
    ...button,
    /** The same, but it forgets how the phone was held: that may be long ago when it's turned on again. */
    turn(want) { usual = null; lean = { x: 0, z: 0 }; return button.turn(want); },
    lean: () => lean,
    over: () => over,
    tipped: () => Boolean(usual) && (over !== was || tipped(usual!, lean)),
    /** Until the first measurement there is nothing to take. */
    settle() { if (usual) [usual, was] = [lean, over]; },
  };
}
