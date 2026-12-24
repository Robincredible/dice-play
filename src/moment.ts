// The sounds of the two special moments of a D20: a pop with a sparkle for a 20 and a sad little thud for a 1. Like the hits of
// the dice (knock.ts) they are made on the spot, from plain notes. The glow around a 20 is in styles.css (.dice-grip.crit),
// and table.ts says when it's time.

/** How long after the dice stopped the moment starts (seconds): the die is then nearly up close. The glow in styles.css waits as long. */
const WAIT = 0.4;

/** One note: how high it starts and ends (hertz), when it begins and how long it takes to die away (seconds), how loud it is, its sound (a sine is round, a triangle a bit rougher), and how long it takes to get loud (seconds; hardly any if left out). */
interface Note { from: number; to: number; at: number; seconds: number; loud: number; shape: OscillatorType; rise?: number }

/** A steady, round note. */
const ping = (high: number, at: number, seconds: number, loud: number): Note => ({ from: high, to: high, at, seconds, loud, shape: 'sine', rise: 0.008 });

/** The faint sparkle that keeps ringing after the pop (hertz). Each note is made of two: one that is gone soon, and a quieter one that stays. */
const SPARKLE = [2637, 3322, 3951, 5274, 10548];

/** The notes of both moments. */
const NOTES: Record<'crit' | 'fumble', Note[]> = {
  // Like a badge that pops up in a game: a tiny tick, the pop, two short notes and the sparkle.
  crit: [
    ping(2637, 0, 0.06, 0.07), ping(5274, 0, 0.05, 0.035),
    // The pop itself: a round note that swells while it shoots up, and is gone at once, with a small thump under it.
    { from: 270, to: 1650, at: 0.018, seconds: 0.1, loud: 0.55, shape: 'sine', rise: 0.042 },
    { from: 110, to: 45, at: 0.018, seconds: 0.13, loud: 0.165, shape: 'sine', rise: 0.008 },
    ping(1661, 0.068, 0.17, 0.15), ping(1318.5, 0.076, 0.25, 0.12),
    ...SPARKLE.flatMap((high) => [ping(high, 0.08, 0.39, 0.032), ping(high, 0.08, 1.3, 0.0128)]),
  ],
  // A thump, and a dull note that sinks after it. (A phone's small speaker hardly plays the lowest part, so the thump also has a higher one.)
  fumble: [
    { from: 150, to: 55, at: 0, seconds: 0.3, loud: 0.7, shape: 'sine' },
    { from: 320, to: 130, at: 0, seconds: 0.12, loud: 0.3, shape: 'triangle' },
    { from: 262, to: 247, at: 0.16, seconds: 0.28, loud: 0.13, shape: 'triangle' },
    { from: 233, to: 165, at: 0.4, seconds: 0.6, loud: 0.15, shape: 'triangle' },
  ],
};

/** Plans the notes of a moment on the sound clock, and sends them to `out`. Gives a function that stops them (quickly but not at once, which would click). */
export function playMoment(c: AudioContext, out: AudioNode, moment: 'crit' | 'fumble'): () => void {
  const master = c.createGain();
  master.connect(out);
  for (const n of NOTES[moment]) {
    const at = c.currentTime + WAIT + n.at;
    const volume = c.createGain();
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(n.loud, at + (n.rise ?? 0.004));
    volume.gain.exponentialRampToValueAtTime(0.0001, at + n.seconds);
    const note = c.createOscillator();
    note.type = n.shape;
    note.frequency.setValueAtTime(n.from, at);
    note.frequency.exponentialRampToValueAtTime(n.to, at + n.seconds);
    note.connect(volume).connect(master);
    note.start(at);
    note.stop(at + n.seconds + 0.01);
  }
  return () => master.gain.setTargetAtTime(0, c.currentTime, 0.01);
}
