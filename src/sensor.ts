// A switch for something that needs a phone's motion sensor: shaking (shake.ts) and tilting (tilt.ts). It's off
// until somebody turns it on. Safari and Chrome only give a page the sensor after asking the person, and that
// question may only come up right in a tap.

/** The events of the sensor: how the device is moved, and how it's held. */
interface Sensors { devicemotion: DeviceMotionEvent; deviceorientation: DeviceOrientationEvent }
/** The browser's class of each of them, which is also what asks for permission. */
const CLASSES = { devicemotion: 'DeviceMotionEvent', deviceorientation: 'DeviceOrientationEvent' } as const;

/** The switch. */
export interface SensorSwitch {
  /** Whether this device can do it at all (a phone or tablet, on a secure address). */
  possible: boolean;
  /** Whether it's turned on. */
  on(): boolean;
  /** Turns it on or off; call it right in the tap. Says whether it's on now: the person may not allow it. */
  turn(on: boolean): Promise<boolean>;
}

/** Makes a switch, as it was left last time: `key` is where that is kept in this browser. While it's on, the functions in `heard` get every event of the sensor they are named after. */
export function makeSensorSwitch(key: string, heard: { [K in keyof Sensors]?: (e: Sensors[K]) => void }): SensorSwitch {
  const listeners = Object.entries(heard) as [keyof Sensors, EventListener][];
  const possible = listeners.every(([event]) => CLASSES[event] in window) && isSecureContext && matchMedia('(pointer: coarse)').matches;

  /** Asks for the sensor where that is needed (Firefox doesn't have this question): the answer, or null when there is none, because it can't be asked right now or was closed. */
  async function allowedFor(event: keyof Sensors): Promise<boolean | null> {
    const asker = (window as unknown as Record<string, { requestPermission?: () => Promise<string> }>)[CLASSES[event]]!;
    if (!asker.requestPermission) return true;
    try {
      const answer = await asker.requestPermission();
      return answer === 'granted' ? true : answer === 'denied' ? false : null;
    } catch { return null; }
  }

  /** The same for all events that are needed. (All asked at once, because only the tap itself counts. An iPhone shows one question for them together.) */
  async function allowed(): Promise<boolean | null> {
    const answers = await Promise.all(listeners.map(([event]) => allowedFor(event)));
    return answers.includes(false) ? false : answers.includes(null) ? null : true;
  }

  let on = possible && localStorage.getItem(key) === 'on';
  /** Starts listening once the sensor is allowed. After a "no" it's off. */
  async function start() {
    const yes = await allowed();
    if (yes === false) turnOff();
    // (Adding the same listener twice does nothing.)
    else if (yes && on) { for (const [event, listener] of listeners) window.addEventListener(event, listener); document.removeEventListener('touchend', start); }
    return yes === true;
  }
  /** Stops listening, and remembers that. */
  function turnOff() {
    on = false;
    localStorage.removeItem(key);
    for (const [event, listener] of listeners) window.removeEventListener(event, listener);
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
      if (await start()) localStorage.setItem(key, 'on');
      else turnOff();
      return on;
    },
  };
}
