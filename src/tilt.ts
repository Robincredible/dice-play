// Gravity: feels which side of a phone is the lowest, so the dice can roll there (how they do that is in
// tumble.ts). People hold a phone at a slant all the time, also while they read what they rolled. So lying dice
// only get going when the phone is tilted further or to another side than it was, and a slow drift doesn't count.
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

/** Where the choice is kept in this browser. */
const KEY = 'polydice-goblin.gravity';

/**
 * The lean of the page, from the angles a browser gives for the phone: `beta` is how far its top is lifted, `gamma` how
 * far its right side is down, and `turned` how far the page is turned on the phone (90 when the phone lies on its left side).
 */
export function leanOf(beta: number, gamma: number, turned: number): Lean {
  const [b, g, t] = [beta, gamma, turned].map((degrees) => (degrees * Math.PI) / 180) as [number, number, number];
  // Where down is, seen from the phone: to its right, and to its top.
  const [right, top] = [Math.cos(b) * Math.sin(g), -Math.sin(b)];
  return { x: right * Math.cos(t) - top * Math.sin(t), z: -(right * Math.sin(t) + top * Math.cos(t)) };
}

/** Whether the phone went from `usual` to a lean that should get lying dice going. Bringing it back to level doesn't: then nothing is lower than it was. */
export function tipped(usual: Lean, now: Lean): boolean {
  const steep = Math.hypot(now.x, now.z);
  return steep > FLAT && steep > Math.hypot(usual.x, usual.z) * 0.85 && Math.hypot(now.x - usual.x, now.z - usual.z) > CHANGE;
}

/** The switch for gravity, and what the phone feels. */
export interface Tilt extends SensorSwitch {
  /** How the phone leans now. */
  lean(): Lean;
  /** Whether it was tilted, compared to how it was held before. */
  tipped(): boolean;
  /** Takes how it's held now as the usual way. */
  settle(): void;
}

/** Makes the switch, as it was left last time. `felt` runs after every measurement. */
export function makeTilt(felt: () => void): Tilt {
  let lean: Lean = { x: 0, z: 0 };
  let usual: Lean | null = null; // (none before the first measurement)
  let last = 0;

  /** Goes a part of the way from one lean to another: `seconds` is how much time went by, `slow` how long it takes to get most of the way. */
  const toward = (from: Lean, to: Lean, seconds: number, slow: number): Lean => {
    const k = 1 - Math.exp(-seconds / slow);
    return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
  };

  /** Hears how the phone is held. */
  function held(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return; // (a device without the sensor says so once)
    const now = performance.now();
    const seconds = Math.min(1, (now - last) / 1000);
    last = now;
    // (Older iPhones only have the second one.)
    const turned = screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;
    const to = leanOf(e.beta, e.gamma, turned);
    lean = usual ? toward(lean, to, seconds, STEADY) : to;
    usual = usual ? toward(usual, lean, seconds, USUAL) : to;
    felt();
  }

  const button = makeSensorSwitch(KEY, 'deviceorientation', held);
  return {
    ...button,
    /** The same, but it forgets how the phone was held: that may be long ago when it's turned on again. */
    turn(want) { usual = null; lean = { x: 0, z: 0 }; return button.turn(want); },
    lean: () => lean,
    tipped: () => Boolean(usual) && tipped(usual!, lean),
    /** Until the first measurement there is nothing to take. */
    settle() { if (usual) usual = lean; },
  };
}
