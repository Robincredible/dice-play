// Plays the sound of the dice: opens the sound of the browser and plans every hit on the table or on another die in
// step with the picture. What one hit sounds like is in knock.ts.
import { playHit, prepareKnock, type KnockId } from './knock.js';
import { playMoment } from './moment.js';
import type { Impact } from './physics.js';

/** The hits of the next so many seconds are made ready, and that is looked at again every so many milliseconds. */
const AHEAD = 0.5;
const AGAIN = 150;

/** The sounds of the dice. */
export interface DiceSound {
  /** Gets sound ready; call it right in the click or key press (browsers only allow sound then). Says whether sound works, after at most a fifth of a second. */
  unlock(): Promise<boolean>;
  /** Plays the hits, the first of them `from` seconds into the roll. Volume 0 to 1. Gives a function that stops the ones still to come. */
  play(impacts: Impact[], from: number, volume: number): () => void;
  /** Chooses what the dice sound like from the next hit on. */
  use(id: KnockId): void;
  /** Works out a bit of the chosen sound ahead of the next roll. Gives false when all of it is ready. */
  prepare(): boolean;
  /** Plays the chime for a 20 or the thud for a 1 (moment.ts), if sound is allowed right now. Gives a function that stops it. */
  moment(which: 'crit' | 'fumble'): () => void;
}

/** Makes the dice sounds (nothing is opened until the first roll). */
export function makeDiceSound(): DiceSound {
  let ctx: AudioContext | null = null;
  let knock: KnockId = 'dry';

  return {
    /** Opens the sound device the first time, and wakes it if the browser put it to sleep. */
    async unlock() {
      try {
        ctx ??= new AudioContext();
        if (ctx.state === 'running') return true;
        // (Not allowed yet: resume() then waits for a press, which may never come. Sounds planned
        // meanwhile would all play late, so the roll is silent instead.)
        await Promise.race([ctx.resume(), new Promise((done) => setTimeout(done, 200))]);
        return (ctx.state as AudioContextState) === 'running';
      } catch { return false; } // no Web Audio here: a silent roll
    },
    /**
     * Plans the hits on the sound clock, so they stay in step with the picture. Six dice make up to a hundred
     * hits. All at once, they would hold up the start of the roll, so only the next few are made, and the rest on the way.
     */
    play(impacts, from, volume) {
      if (!ctx || volume <= 0) return () => {};
      const c = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.9 * volume;
      master.connect(ctx.destination);
      const start = ctx.currentTime + 0.01;
      const left = impacts.filter((h) => h.t >= from).sort((a, b) => a.t - b.t);
      let timer: ReturnType<typeof setTimeout> | undefined;
      /** Makes the hits that are up next. (Ones that are over already are left out: the page was held up, or in the background.) */
      const plan = () => {
        while (left.length && start + left[0]!.t - from < c.currentTime + AHEAD) {
          const h = left.shift()!;
          const at = start + h.t - from;
          if (at > c.currentTime - 0.05) playHit(c, master, Math.max(at, c.currentTime), h, knock);
        }
        if (left.length) timer = setTimeout(plan, AGAIN);
      };
      plan();
      // (Quickly but not at once, which would click.)
      return () => { clearTimeout(timer); master.gain.setTargetAtTime(0, c.currentTime, 0.01); };
    },
    /** Changes the sound (hits that were made ready already, half a second at most, keep the old one). */
    use(id) { knock = id; },
    prepare: () => prepareKnock(knock),
    /** (With the sound device asleep the notes would wait, and play at some later roll: then there are none.) */
    moment: (which) => (ctx?.state === 'running' ? playMoment(ctx, which) : () => {}),
  };
}
