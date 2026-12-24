// Shake to roll: listens to a phone's motion sensor and says when the phone is shaken. (The switch and the
// permission it needs are in sensor.ts.) Telling a shake from other movements uses no browser code,
// so the tests can run it too.
import { makeSensorSwitch, type SensorSwitch } from './sensor.ts';

/** How hard a swing must be (metres per second, per second: a light shake from the wrist is about 10, walking with the phone in your hand stays under about 6), how many swings back and forth make a shake, in how much time, and how long it then rests (milliseconds). */
const HARD = 8;
const SWINGS = 3;
const WITHIN = 1100;
export const REST = 1200;
/** A swing this hard is as hard as it gets. */
const HARDEST = 25;

/** Where the choice is kept in this browser. */
const SHAKE_KEY = 'polydice-goblin.shake';

/**
 * Makes a function that hears every movement (without gravity) with its time in milliseconds, and says
 * true at the moment it has become a shake: a few hard swings shortly after each other, each one
 * against the one before. A single bump, or a phone that is picked up, isn't one.
 * `rest` says how long it's quiet after one.
 */
export function makeShakeSpotter(rest: () => number = () => REST): (x: number, y: number, z: number, now: number) => boolean {
  let last: [number, number, number] | null = null;
  let swings: number[] = []; // when each swing started
  let quietUntil = -Infinity;
  return (x, y, z, now) => {
    if (now < quietUntil || Math.hypot(x, y, z) < HARD) return false;
    const back = !!last && x * last[0] + y * last[1] + z * last[2] < 0;
    if (back || !swings.length || now - swings[swings.length - 1]! > WITHIN) swings.push(now);
    last = [x, y, z];
    swings = swings.filter((t) => now - t <= WITHIN);
    if (swings.length < SWINGS) return false;
    [last, swings, quietUntil] = [null, [], now + rest()];
    return true;
  };
}

/** Makes the switch for shaking. `shaken` runs at every shake, and hears how hard it was (up to 1). `rest` says how long it's quiet after one (milliseconds). */
export function makeShake(shaken: (hard: number) => void, rest: () => number = () => REST): SensorSwitch {
  const spot = makeShakeSpotter(rest);
  let pull: [number, number, number] | null = null; // gravity, for a device that can't leave it out itself

  /** Hears one movement of the device. */
  function moved(e: DeviceMotionEvent) {
    let [x, y, z] = [e.acceleration?.x, e.acceleration?.y, e.acceleration?.z];
    if (x == null || y == null || z == null) {
      const all = e.accelerationIncludingGravity;
      if (all?.x == null || all.y == null || all.z == null) return;
      // Gravity is what stays the same: a slow average of everything.
      const was = pull || [all.x, all.y, all.z];
      pull = [was[0] + (all.x - was[0]) * 0.1, was[1] + (all.y - was[1]) * 0.1, was[2] + (all.z - was[2]) * 0.1];
      [x, y, z] = [all.x - pull[0], all.y - pull[1], all.z - pull[2]];
    }
    if (spot(x, y, z, performance.now())) shaken(Math.min(1, Math.hypot(x, y, z) / HARDEST));
  }

  return makeSensorSwitch(SHAKE_KEY, { devicemotion: moved });
}
