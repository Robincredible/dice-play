// Plays the sound of the dice: opens the sound of the browser and plans every hit on the table or on another die in
// step with the picture. What one hit sounds like is in knock.ts.
// Browsers put sound to sleep when you go to another tab or app, and Safari doesn't always wake it up again by
// itself. So this file also does that: when you come back, and else at the next touch, click or key press.
import { playFlare, prepareFlare } from './flare.ts';
import { playHit, prepareKnock, type KnockId } from './knock.ts';
import { playMoment } from './moment.ts';
import type { Impact } from './physics.js';

/** The hits of the next so many seconds are made ready, and that is looked at again every so many milliseconds. */
const AHEAD = 0.5;
const AGAIN = 150;
/** Sound that still isn't back so many milliseconds after it was asked for is given up on: the next press opens it anew. */
const GIVE_UP = 1000;
/** Of a roll with more hits than this, only the hardest are heard. */
const MOST_HITS = 160;

/** The sounds of the dice. */
export interface DiceSound {
  /** Makes everything silent, or lets it be heard again. */
  mute(on: boolean): void;
  /** Gets sound ready; call it right in the click or key press (browsers only allow sound then). Says whether sound works, after at most `wait` milliseconds (a fifth of a second if you don't say). */
  unlock(wait?: number): Promise<boolean>;
  /** Plays the hits, the first of them `from` seconds into the roll. Volume 0 to 1. `on`: what they land on, if it isn't the ground of the scenery. Gives a function that stops the ones still to come. */
  play(impacts: Impact[], from: number, volume: number, on?: KnockId): () => void;
  /** Chooses what the dice sound like from the next hit on. `wet` says which hits are in water, if there is any; `fire` whether there are fires to get ready for. */
  use(id: KnockId, wet?: ((h: Impact) => boolean) | null, fire?: boolean): void;
  /** Plays the flames that a die stirs up right now, in step with `force` (0 to 1) and at `x` on the table. */
  flare(x: number, force: number): void;
  /** Works out a bit of the chosen sound ahead of the next roll, and of another one that may be needed. Gives false when all of it is ready. */
  prepare(also?: KnockId): boolean;
  /** Plays the pop for a 20 or the thud for a 1 (moment.ts), if sound is allowed right now. Gives a function that stops it. */
  moment(which: 'crit' | 'fumble'): () => void;
}

/** Makes the dice sounds (nothing is opened until the first roll). */
export function makeDiceSound(): DiceSound {
  let ctx: AudioContext | null = null;
  let knock: KnockId = 'cloth';
  let isWet: ((h: Impact) => boolean) | null = null;
  let hasFire = false;
  let out: GainNode | null = null; // every sound goes through this one, so all of them can be cut off at once
  let silent = false; // somebody switched the sound off
  let asked = 0; // since when we are waiting for sound to come back (0: we aren't)
  let seen = { clock: -1, at: 0 }; // what the sound clock said, and when that was

  /** Opens the sound device. */
  function open() {
    const c = ctx = new AudioContext();
    asked = 0;
    seen = { clock: -1, at: 0 };
    cutOff();
    c.onstatechange = () => { if (c === ctx && c.state === 'running') { asked = 0; look(); } };
  }

  /** Drops all sounds that were planned. (They would wait while the sound sleeps, and then come long after their roll.) */
  function cutOff() {
    out?.disconnect();
    out = ctx!.createGain();
    out.gain.value = silent ? 0 : 1;
    out.connect(ctx!.destination);
  }

  /** Looks at the sound clock. Gives false if it stands still: Safari sometimes says that sound is running when it isn't. */
  function look() {
    const now = performance.now();
    const clock = ctx!.currentTime;
    if (clock === seen.clock) return now - seen.at < 300; // (too soon to tell)
    seen = { clock, at: now };
    return true;
  }

  /** Wakes the sound up if it was opened before and isn't running now. `press`: this is a moment in which browsers allow sound. */
  function wake(press: boolean) {
    if (!ctx || document.hidden || (ctx.state === 'running' && look())) return;
    const now = performance.now();
    if (press && asked && now - asked > GIVE_UP) {
      ctx.close().catch(() => {});
      open();
    }
    asked ||= now;
    // (Safari only wakes sound that is really asleep, and not when it was "interrupted" or only seems to run.)
    if (ctx.state !== 'suspended') ctx.suspend().catch(() => {});
    ctx.resume().catch(() => {});
  }

  /** Going away: puts the sound to sleep ourselves, which it wakes up from better. Coming back: wakes it, and once more a bit later, because right away can be too soon for an iPhone. */
  function awayOrBack() {
    if (!ctx) return;
    if (!document.hidden) { wake(false); setTimeout(() => wake(false), 400); return; }
    cutOff();
    ctx.suspend().catch(() => {});
  }
  document.addEventListener('visibilitychange', awayOrBack);
  window.addEventListener('pageshow', () => wake(false));
  window.addEventListener('focus', () => wake(false));
  // Anywhere on the page, also on a die. (Which of these count as a press differs per browser. The start of a touch never does on an iPhone.)
  document.addEventListener('pointerdown', () => wake(false), true);
  for (const press of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(press, () => wake(true), true);

  return {
    /** (Sounds go on without being heard, so switching it on in the middle of a roll works too.) */
    mute(on) {
      silent = on;
      if (out) out.gain.value = on ? 0 : 1;
    },
    /** Opens the sound device the first time, and wakes it if the browser put it to sleep. */
    async unlock(wait = 200) {
      try {
        if (!ctx) open();
        wake(true);
        // (Not allowed yet: then it waits for a press, which may never come. Sounds planned
        // meanwhile would all play late, so the roll is silent instead.)
        const until = performance.now() + wait;
        while (ctx!.state !== 'running' && performance.now() < until) await new Promise((done) => setTimeout(done, 10));
        return ctx!.state === 'running';
      } catch { return false; } // no Web Audio here: a silent roll
    },
    /**
     * Plans the hits on the sound clock, so they stay in step with the picture. Six dice make up to a hundred
     * hits. All at once, they would hold up the start of the roll, so only the next few are made, and the rest on the way.
     */
    play(impacts, from, volume, on) {
      if (!ctx || !out || ctx.state !== 'running' || volume <= 0) return () => {}; // (asleep: these hits are over by the time it wakes up)
      const c = ctx;
      const through = out;
      const master = ctx.createGain();
      master.gain.value = 0.9 * volume;
      master.connect(through);
      const start = ctx.currentTime + 0.01;
      let heard = impacts.filter((h) => h.t >= from);
      // (A heap of dice makes many more hits than anybody can tell apart, and each one is work for the device.)
      if (heard.length > MOST_HITS) heard = heard.sort((a, b) => b.force - a.force).slice(0, MOST_HITS);
      const left = heard.sort((a, b) => a.t - b.t);
      let timer: ReturnType<typeof setTimeout> | undefined;
      /** Makes the hits that are up next. (Ones that are over already are left out: the page was held up, or in the background.) */
      const plan = () => {
        if (through !== out) return; // (cut off)
        while (left.length && start + left[0]!.t - from < c.currentTime + AHEAD) {
          const h = left.shift()!;
          const at = start + h.t - from;
          if (at > c.currentTime - 0.05) playHit(c, master, Math.max(at, c.currentTime), h, on ?? (isWet?.(h) ? 'water' : knock));
        }
        if (left.length) timer = setTimeout(plan, AGAIN);
      };
      plan();
      // (Quickly but not at once, which would click.)
      return () => { clearTimeout(timer); master.gain.setTargetAtTime(0, c.currentTime, 0.01); };
    },
    /** Changes the sound (hits that were made ready already, half a second at most, keep the old one). */
    use(id, wet = null, fire = false) { [knock, isWet, hasFire] = [id, wet, fire]; },
    prepare: (also) => prepareKnock(knock) || (also !== undefined && prepareKnock(also)) || (isWet !== null && prepareKnock('water')) || (hasFire && prepareFlare()),
    /** (With the sound device asleep there is nothing to hear, as with the moments below.) */
    flare(x, force) { if (out && ctx?.state === 'running') playFlare(ctx, out, x, force); },
    /** (With the sound device asleep the notes would wait, and play at some later roll: then there are none.) */
    moment: (which) => (out && ctx?.state === 'running' ? playMoment(ctx, out, which) : () => {}),
  };
}
