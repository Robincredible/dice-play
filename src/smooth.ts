// Watches how smoothly the dice move on this device, and picks lighter graphics when it can't keep up. A page can't see
// which phone it's on (an iPhone only says "iPhone"), but it can time its own pictures, and that works on every device.
//
// It looks back after each roll: how many pictures came late? If too many did, the next roll with that many dice (or
// more) is drawn lighter. Fewer dice are less work, so they can stay as they were.

/** How light the moving dice are drawn: 0 is the finest, and this is the lightest. (See STEPS in draw.ts and MOVING in pixels.ts for what each one means.) */
export const LIGHTEST = 2;
/** Fewer pictures than this say too little about how smooth a roll was. */
const ENOUGH = 40;
/** The share of late pictures from which a roll counts as not smooth. A hiccup or two is less. */
const TOO_MANY = 0.15;
/** Sixty pictures a second is smooth enough, also on a screen that can show more (milliseconds per picture). */
const SMOOTH = 1000 / 60;
/** A longer pause isn't slow drawing: the page was in the background (milliseconds). */
const AWAY = 500;
/** After this long the finest graphics get another chance: a phone can have been hot, or busy with something else (milliseconds). */
const FORGET = 7 * 24 * 3600 * 1000;
/** Where the choice is kept in this browser. */
const KEY = 'polydice-goblin.graphics';

/**
 * Whether these pictures came too slowly. `gaps` are the times between them, and `beat` is the time between two pictures
 * when this screen has nothing to do. (An iPhone in Low Power Mode shows only 30 a second, whatever it has to draw:
 * lighter graphics wouldn't help there, so that isn't slow.)
 */
export function fellBehind(gaps: number[], beat: number): boolean {
  const real = gaps.filter((gap) => gap < AWAY);
  const late = real.filter((gap) => gap > Math.max(beat, SMOOTH) * 1.4).length;
  return real.length >= ENOUGH && late > real.length * TOO_MANY;
}

/** The levels after a roll of so many dice wasn't smooth: one step lighter for that many dice, and at least as light for more. (`levels[0]` is for one die.) */
export function lighter(levels: number[], dice: number): number[] {
  const next = Math.min(LIGHTEST, (levels[dice - 1] || 0) + 1);
  return levels.map((level, i) => (i < dice - 1 ? level : Math.max(level, next)));
}

/** Reads the saved levels, "when:level,level,...". All finest when there are none, they are too old, or it's nonsense. */
export function readLevels(saved: string | null, most: number, now: number): number[] {
  const [when = '', list = ''] = (saved || '').split(':');
  const levels = list.split(',').map(Number);
  const good = levels.length === most && levels.every((n) => Number.isInteger(n) && n >= 0 && n <= LIGHTEST);
  return good && now - Number(when) < FORGET ? levels : Array<number>(most).fill(0);
}

/** The watcher, as table.ts uses it. */
export interface Smooth {
  /** How light to draw so many moving dice (0 to LIGHTEST). */
  level(dice: number): number;
  /** Tells that a picture of so many moving dice is drawn now, `at` this time. */
  picture(at: number, dice: number): void;
  /** Tells that everything lies still: time to look back. */
  still(): void;
}

/** Makes the watcher, for at most `most` dice (more count as that many). `tooMuch` hears of a roll that wasn't smooth although it had the lightest graphics already, and how many dice that was. */
export function makeSmooth(most: number, tooMuch: (dice: number) => void): Smooth {
  let levels = readLevels(localStorage.getItem(KEY), most, Date.now());
  let gaps: number[] = [];
  let last = 0; // when the last picture was drawn (0: nothing moved before)
  let busiest = 0; // the most dice there were in these pictures
  let wait: ReturnType<typeof setTimeout> | undefined;

  /** Finds out how fast this screen shows pictures when there is nothing to draw, by counting a few. Stops when dice move again. */
  const listen = (then: (beat: number) => void) => {
    const times: number[] = [];
    /** One picture with nothing in it. */
    const tick = (at: number) => {
      if (last) return;
      times.push(at);
      if (times.length < 20) { requestAnimationFrame(tick); return; }
      const between = times.slice(1).map((t, i) => t - times[i]!).sort((a, b) => a - b);
      then(between[Math.floor(between.length / 2)]!);
    };
    requestAnimationFrame(tick);
  };

  return {
    level: (dice) => levels[Math.max(1, Math.min(most, dice)) - 1]!,
    /** Notes the time since the last picture. The first one after a rest starts a new list. */
    picture(at, dice) {
      if (!last) { clearTimeout(wait); gaps = []; busiest = 0; }
      else gaps.push(at - last);
      last = at;
      busiest = Math.max(busiest, dice);
    },
    /** Looks back at the pictures. Only when they seem slow is the screen itself timed, to be sure. */
    still() {
      last = 0;
      const [roll, dice] = [gaps, busiest];
      gaps = [];
      if (!fellBehind(roll, SMOOTH)) return; // (smooth on any screen)
      // (Not right away: the sharp last picture is being drawn.)
      wait = setTimeout(() => listen((beat) => {
        if (!fellBehind(roll, beat)) return;
        if (levels[Math.min(most, dice) - 1] === LIGHTEST) tooMuch(dice);
        levels = lighter(levels, Math.min(most, dice));
        localStorage.setItem(KEY, `${Date.now()}:${levels.join(',')}`);
      }), 1000);
    },
  };
}
