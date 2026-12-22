// Shake to roll: listens to a phone's motion sensor and says when the phone is shaken. It's off until
// somebody turns it on. Safari and Chrome only give a page the sensor after asking the person, and
// that question may only come up right in a tap. Telling a shake from other movements uses no browser code,
// so the tests can run it too.

/** How hard a swing must be (metres per second, per second: walking stays under about 6), how many swings back and forth make a shake, in how much time, and how long it then rests (milliseconds). */
const HARD = 13;
const SWINGS = 3;
const WITHIN = 900;
const REST = 1200;

/** Where the choice is kept in this browser. */
const SHAKE_KEY = 'polydice-goblin.shake';

/**
 * Makes a function that hears every movement (without gravity) with its time in milliseconds, and says
 * true at the moment it has become a shake: a few hard swings shortly after each other, each one
 * against the one before. A single bump, or a phone that is picked up, isn't one.
 */
export function makeShakeSpotter(): (x: number, y: number, z: number, now: number) => boolean {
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
    [last, swings, quietUntil] = [null, [], now + REST];
    return true;
  };
}

/** The switch for shaking. */
export interface Shake {
  /** Whether this device can do it at all (a phone or tablet, on a secure address). */
  possible: boolean;
  /** Whether it's turned on. */
  on(): boolean;
  /** Turns it on or off; call it right in the tap. Says whether it's on now: the person may not allow it. */
  turn(on: boolean): Promise<boolean>;
}

/** Makes the switch, as it was left last time. `shaken` runs at every shake. */
export function makeShake(shaken: () => void): Shake {
  const possible = 'DeviceMotionEvent' in window && isSecureContext && matchMedia('(pointer: coarse)').matches;
  const spot = makeShakeSpotter();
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
    if (spot(x, y, z, performance.now())) shaken();
  }

  /** Asks for the sensor where that is needed (Firefox doesn't have this question): the answer, or null when there is none, because it can't be asked right now or was closed. */
  async function allowed(): Promise<boolean | null> {
    const ask = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    if (!ask) return true;
    try {
      const answer = await ask.call(DeviceMotionEvent);
      return answer === 'granted' ? true : answer === 'denied' ? false : null;
    } catch { return null; }
  }

  let on = possible && localStorage.getItem(SHAKE_KEY) === 'on';
  /** Starts listening once the sensor is allowed. After a "no" it's off. */
  async function start() {
    const yes = await allowed();
    if (yes === false) turnOff();
    // (Adding the same listener twice does nothing.)
    else if (yes && on) { window.addEventListener('devicemotion', moved); document.removeEventListener('touchend', start); }
    return yes === true;
  }
  /** Stops listening, and remembers that. */
  function turnOff() {
    on = false;
    localStorage.removeItem(SHAKE_KEY);
    window.removeEventListener('devicemotion', moved);
    document.removeEventListener('touchend', start);
  }

  if (on) {
    // It was on last time. A browser that has to ask again wants a tap for that: the first one does.
    document.addEventListener('touchend', start);
    void start();
  }
  return {
    possible,
    on: () => on,
    /** Off is at once; on is only remembered when the sensor is allowed. */
    async turn(want) {
      if (!want) { turnOff(); return false; }
      on = true;
      if (await start()) localStorage.setItem(SHAKE_KEY, 'on');
      else turnOff();
      return on;
    },
  };
}
