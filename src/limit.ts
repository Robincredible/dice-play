// The limit on the number of dice, which somebody can switch off, and what keeps that safe. So many dice can be too much
// for a phone: its browser may then close the page or load it again. The chosen dice are remembered, so that would happen
// each time the page opens. That's why the page leaves a note while many dice are busy, and tidies it up afterwards. If
// the note is still there when the page opens, something went wrong the last time, and the limit comes back.
import { MOST_DICE, MOST_EVER } from './diceset.js';

/** Where it's kept that somebody switched the limit off. */
const NO_LIMIT_KEY = 'polydice-goblin.no-limit';
/** Where the note is left while many dice are busy. */
const BUSY_KEY = 'polydice-goblin.many-busy';
/** The dice count as safe when nothing went wrong for so long after they stopped (milliseconds): the sharp last picture is the most work of all. */
const SAFE = 4000;

/** The limit, as table.ts uses it. */
export interface Limit {
  /** Whether there is a limit now. */
  on(): boolean;
  /** Switches the limit on or off, and remembers it. */
  turn(on: boolean): void;
  /** How many dice there can be now. */
  most(): number;
  /** Whether the page stopped working with many dice the last time. */
  failed: boolean;
  /** Tells that so many dice get busy. */
  busy(dice: number): void;
  /** Tells that they lie still. */
  still(): void;
}

/** Reads the limit, and the note from the last time. */
export function makeLimit(): Limit {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const failed = localStorage.getItem(BUSY_KEY) !== null;
  /** Whether there is a limit. */
  const on = () => localStorage.getItem(NO_LIMIT_KEY) === null;
  /** Takes the note away: all is well. */
  const tidy = () => { clearTimeout(timer); localStorage.removeItem(BUSY_KEY); };
  tidy();
  // (Somebody who leaves in the middle of a roll didn't have a crash.)
  document.addEventListener('visibilitychange', () => { if (document.hidden) tidy(); });
  window.addEventListener('pagehide', tidy);
  return {
    on,
    /** (On is how it starts, so only off is kept.) */
    turn(limit) {
      if (limit) localStorage.removeItem(NO_LIMIT_KEY);
      else localStorage.setItem(NO_LIMIT_KEY, 'yes');
    },
    most: () => (on() ? MOST_DICE : MOST_EVER),
    failed,
    /** Leaves the note when there are more dice than usual. */
    busy(dice) {
      clearTimeout(timer);
      if (dice > MOST_DICE) localStorage.setItem(BUSY_KEY, 'yes');
    },
    /** Takes the note away a bit later. */
    still() {
      clearTimeout(timer);
      timer = setTimeout(tidy, SAFE);
    },
  };
}
