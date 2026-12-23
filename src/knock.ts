// What one hit of a die sounds like, on every kind of ground. There are no sound files: the samples are worked out here.
// A real die doesn't ring with a few clear notes but with many close ones, most of them between 1000 and 4000 Hz, that die
// away within a few thousandths of a second. And it often lands on two corners, one right behind the other. That is one
// "take". Every sound has a handful of takes, worked out once, and a hit just plays one of them, so it's never the same
// twice in a row. There is no echo in it, and no bounces either: those come from the dice themselves, as separate hits.
import type { Impact } from './physics.js';

/** The recipe of a sound. Times are in milliseconds. */
interface Knock {
  /** The volume of all of it: some recipes are louder by nature, and this evens them out. */
  gain: number;
  /** For each of the BANDS: how loud its notes are, and how fast they die away. */
  bands: [level: number, ms: number][];
  /** The first click, a very short bit of noise. */
  tick: [level: number, ms: number];
  /** The highest pitch (Hz) that is left of the softest hit, and of the hardest: a soft hit sounds duller. */
  bright: [soft: number, hard: number];
  /** How loud the click of two dice that hit each other is on this ground (1: as loud as anywhere). */
  pair: number;
}

/** The notes of a die, in bands from low (what it lands on) to high (the die itself): from and to (Hz), and how many notes. */
const BANDS: [from: number, to: number, notes: number][] = [[180, 500, 3], [500, 1000, 5], [1000, 2000, 8], [2000, 4000, 10], [4000, 8000, 7], [8000, 14000, 4]];

/** The sounds there are. src/scenery.ts says which scenery has which. */
export const KNOCKS = {
  /** A short, dry click, like dice on a hard game table. */
  dry: {
    gain: 0.586, tick: [0.15, 0.4], bright: [5000, 14000], pair: 1,
    bands: [[0, 8], [0.006, 5], [0.555, 3], [0.994, 2.2], [0.25, 2], [0, 1.5]],
  },
  /** A thick, solid piece of wood: low, muted and short. Two dice click more softly here too. */
  wood: {
    gain: 0.177, tick: [0.1, 0.9], bright: [2200, 6000], pair: 0.55,
    bands: [[0.501, 11], [1.418, 8], [1.117, 4.5], [0.638, 2.5], [0.094, 1.5], [0.031, 1]],
  },
  /** Thick and muted, like a heavy slab of stone: low, short and quiet. The bright click of two dice would stand out, so that is softer here. */
  stone: {
    gain: 0.236, tick: [0.12, 0.8], bright: [2500, 7500], pair: 0.55,
    bands: [[0.149, 9], [0.783, 6], [1.093, 4], [0.647, 2.5], [0.195, 1.5], [0.038, 1]],
  },
  /** A dull thud on grass. */
  earth: {
    gain: 0.635, tick: [0.1, 1.5], bright: [2500, 7000], pair: 1,
    bands: [[0.394, 12], [0.588, 7], [0.385, 4], [0.241, 2.5], [0.096, 1.5], [0.032, 1]],
  },
} satisfies Record<string, Knock>;
/** The name of a sound. */
export type KnockId = keyof typeof KNOCKS;

/** How many takes each sound has, and how many samples a second they have. */
const TAKES = 8;
const RATE = 44100;
/** The loudest that the hardest hit may get (1 is the most a speaker can play). */
const LOUDEST = 0.9;

/** Works out one take: the samples of a hit. `pair`: two dice hit each other, which sounds higher, and without the table. */
export function makeTake(id: KnockId, pair: boolean, random: () => number = Math.random): Float32Array<ArrayBuffer> {
  const k: Knock = KNOCKS[id];
  // When the die taps, and how hard: the hit itself, and often the next corner right behind it.
  const taps: [at: number, level: number][] = [[0, 1]];
  if (random() < 0.6) taps.push([0.005 + random() * 0.009, 0.3 + random() * 0.4]);
  const samples = new Float32Array(Math.ceil(RATE * 0.22));
  /** By how much a sound gets softer with each sample, if it dies away in about so many milliseconds. */
  const fade = (ms: number) => Math.exp(-1000 / (ms * RATE));
  const size = (0.95 + random() * 0.1) * (pair ? 1.15 : 1);
  for (const [seconds, hard] of taps) {
    const start = Math.round(seconds * RATE);
    const tickFade = fade(k.tick[1]);
    let smooth = 0; // (follows the noise a bit slowly, which takes off its hiss)
    for (let i = start, a = k.tick[0] * hard; a > 1e-4; i++, a *= tickFade) {
      smooth += 0.4 * (random() * 2 - 1 - smooth);
      samples[i]! += a * smooth;
    }
    BANDS.forEach(([from, to, notes], b) => {
      const [loud, ms] = k.bands[b]!;
      if (pair && b < 2) return; // (that's the table)
      for (let n = 0; n < notes; n++) {
        // Spread over the band, but not evenly. A die always has the same notes: only how loud each is depends on where it lands.
        const spot = (n + 0.5 + 0.42 * Math.sin(7.3 * n + 3.1 * b + 1)) / notes;
        const turn = (2 * Math.PI * from * (to / from) ** spot * size * (0.99 + random() * 0.02)) / RATE;
        const softer = fade(ms * (0.6 + random() * 0.8));
        let a = (loud * hard * (random() * 2 - 1) * 1.7) / Math.sqrt(notes);
        for (let i = start; i < samples.length && Math.abs(a) > 5e-5; i++, a *= softer) samples[i]! += a * Math.sin(turn * (i - start));
      }
    });
  }
  // The notes sometimes add up to more than a speaker can play, which would crackle: then all of it is made softer.
  const loudest = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0) * k.gain;
  return loudest > LOUDEST ? samples.map((x) => (x * LOUDEST) / loudest) : samples;
}

/** The takes that were worked out so far, for each sound. */
const made = new Map<string, AudioBuffer[]>();
/** The takes of a sound so far. Two dice hitting each other sound the same everywhere: like the bare, dry die. */
function takesOf(id: KnockId, pair: boolean): AudioBuffer[] {
  const name = pair ? 'pair' : id;
  if (!made.has(name)) made.set(name, []);
  return made.get(name)!;
}

/** Works out one more take of this sound. */
function addTake(id: KnockId, pair: boolean) {
  const samples = makeTake(pair ? 'dry' : id, pair);
  const take = new AudioBuffer({ length: samples.length, sampleRate: RATE });
  take.copyToChannel(samples, 0);
  takesOf(id, pair).push(take);
}

/** Works out the next take that is still missing for this sound, so it can be done bit by bit before a roll. Gives false when all are there. */
export function prepareKnock(id: KnockId): boolean {
  if (typeof AudioBuffer === 'undefined') return false; // (no Web Audio here)
  const pair = [false, true].find((p) => takesOf(id, p).length < TAKES);
  if (pair === undefined) return false;
  addTake(id, pair);
  return true;
}

/** The take that was played last. */
let last: AudioBuffer | undefined;

/** Plays one hit at a time on the sound clock: softer hits are quieter and duller. */
export function playHit(c: AudioContext, out: AudioNode, at: number, h: Impact, id: KnockId) {
  const takes = takesOf(id, h.dice);
  if (!takes.length) addTake(id, h.dice);
  const others = takes.filter((t) => t !== last);
  last = others[Math.floor(Math.random() * others.length)] ?? takes[0]!;
  const k = KNOCKS[h.dice ? 'dry' : id];
  const sound = c.createBufferSource();
  sound.buffer = last;
  sound.playbackRate.value = 0.93 + Math.random() * 0.14; // (a little higher or lower each time)
  const tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.Q.value = 0.5;
  tone.frequency.value = k.bright[0]! * (k.bright[1]! / k.bright[0]!) ** h.force;
  const volume = c.createGain();
  volume.gain.value = k.gain * h.force ** 1.15 * (h.dice ? KNOCKS[id].pair : 1);
  const pan = c.createStereoPanner();
  pan.pan.value = Math.max(-0.7, Math.min(0.7, h.x / 10));
  sound.connect(tone).connect(volume).connect(pan).connect(out);
  sound.start(at);
}
