// The sounds of the two special moments of a D20: a bright chime for a 20 and a sad little thud for a 1. Like the hits of
// the dice (knock.ts) they are made on the spot, from plain notes. The glow around a 20 is in styles.css (.dice-grip.crit),
// and table.ts says when it's time.

/** How long after the dice stopped the moment starts (seconds): the die is then nearly up close. The glow in styles.css waits as long. */
const WAIT = 0.4;

/** One note: how high it starts and ends (hertz), when it begins and how long it takes to die away (seconds), how loud it is, and its sound (a sine is round, a triangle a bit rougher). */
interface Note { from: number; to: number; at: number; seconds: number; loud: number; shape: OscillatorType }

/** A small bell: a note with two quieter, shorter ones far above it, which make it ring like metal. */
const bell = (high: number, at: number, seconds: number): Note[] => [
  { from: high, to: high, at, seconds, loud: 0.16, shape: 'sine' },
  { from: high * 2.76, to: high * 2.76, at, seconds: seconds * 0.45, loud: 0.04, shape: 'sine' },
  { from: high * 5.4, to: high * 5.4, at, seconds: seconds * 0.2, loud: 0.015, shape: 'sine' },
];

/** The notes of both moments. */
const NOTES: Record<'crit' | 'fumble', Note[]> = {
  // Four bells going up (G, C, E, G), the last one rings the longest.
  crit: [...bell(784, 0, 0.7), ...bell(1046.5, 0.09, 0.8), ...bell(1318.5, 0.18, 0.9), ...bell(1568, 0.27, 1.5)],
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
    volume.gain.linearRampToValueAtTime(n.loud, at + 0.004);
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
