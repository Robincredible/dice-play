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
  /** Only for soft ground, such as a cloth, soil, grass or water: see addSoft. */
  soft?: Soft;
}

/** What soft ground adds to a hit. Times are in milliseconds. */
interface Soft {
  /** How slowly a hit gets to its full volume. That takes away its click. */
  slow: number;
  /** The dull pat of the ground: a bit of noise, with only the pitches up to `high` (Hz) left. */
  pat: [level: number, ms: number, high: number];
  /** How loud the few tiny drops of water right behind the hit are (0: there are none). */
  drops: number;
  /** The soil that crumbles right after the hit: how loud, how long it goes on, and roughly up to which pitch (Hz). */
  crumbs?: { level: number; ms: number; high: number };
  /** The blades of grass that a die brushes past: how loud, how long it goes on, and roughly up to which pitch (Hz). */
  rustle?: { level: number; ms: number; high: number };
  /** Only for water: the bubble of air that a die pulls down with it. How loud, how fast it dies away, and from which pitch to which it goes up (Hz). */
  plop?: [level: number, ms: number, from: number, to: number];
  /** The highest pitch (Hz) that is left of two dice that hit each other. */
  muffle: number;
}

/** The notes of a die, in bands from low (what it lands on) to high (the die itself): from and to (Hz), and how many notes. */
const BANDS: [from: number, to: number, notes: number][] = [[180, 500, 3], [500, 1000, 5], [1000, 2000, 8], [2000, 4000, 10], [4000, 8000, 7], [8000, 14000, 4]];

/** The sounds there are. src/scenery.ts says which scenery has which. */
export const KNOCKS = {
  /** A short, dry click, like dice on a hard game table. No scenery has it now, but it's what two dice that hit each other sound like. */
  dry: {
    gain: 0.586, tick: [0.15, 0.4], bright: [5000, 14000], pair: 1,
    bands: [[0, 8], [0.006, 5], [0.555, 3], [0.994, 2.2], [0.25, 2], [0, 1.5]],
  },
  /** Through a thick, wet cloth: a soft, low pat without the click, and a hint of water. Two dice are muffled by it too. */
  cloth: {
    gain: 0.334, tick: [0, 0.8], bright: [800, 2200], pair: 0.35,
    bands: [[0.572, 11], [1.376, 6], [1.345, 3], [0.003, 1.5], [0, 1], [0, 1]],
    soft: { slow: 2.5, pat: [0.9, 16, 900], drops: 0.14, muffle: 2200 },
  },
  /** Loose soil: a hit without a knock, that swells up softly and crumbles a little. Two dice are muffled here too. */
  soil: {
    gain: 0.472, tick: [0, 0.8], bright: [1700, 4200], pair: 0.3,
    bands: [[0.136, 8], [1.515, 5], [0.985, 3.5], [0, 2], [0, 1], [0, 1]],
    soft: { slow: 6, pat: [3, 11, 380], drops: 0, crumbs: { level: 2.98, ms: 24, high: 2800 }, muffle: 1900 },
  },
  /** Into water: no knock at all, but a soft splash and the round plop of a bubble. No scenery is all water: src/spots.ts says where it is. */
  water: {
    gain: 0.327, tick: [0, 0.8], bright: [1500, 4200], pair: 0.45,
    bands: [[0.25, 9], [0.12, 5], [0, 3], [0, 1.5], [0, 1], [0, 1]],
    soft: { slow: 2.5, pat: [1.2, 14, 1500], drops: 0.16, plop: [0.9, 20, 430, 900], muffle: 2600 },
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
  /** Tall, damp grass: a soft pat without a knock, and the rustle of the blades. Two dice are muffled here too. */
  grass: {
    gain: 0.497, tick: [0, 0.8], bright: [2800, 6500], pair: 0.3,
    bands: [[0.162, 8], [0.781, 5], [0.352, 3.5], [0, 2], [0, 1], [0, 1]],
    soft: { slow: 5, pat: [2, 10, 420], drops: 0, rustle: { level: 0.254, ms: 24, high: 5000 }, muffle: 1900 },
  },
  /** The glass of the screen, for dice that lie on it (see tumble.ts): a hard, bright click with hardly anything low in it. */
  glass: {
    gain: 0.5, tick: [0.3, 0.4], bright: [6000, 16000], pair: 0.8,
    bands: [[0.02, 7], [0.1, 5], [0.5, 3], [1, 2.4], [0.7, 2], [0.2, 1.5]],
  },
} satisfies Record<string, Knock>;
/** The name of a sound. */
export type KnockId = keyof typeof KNOCKS;

/** How many takes each sound has, and how many samples a second they have. */
const TAKES = 8;
const RATE = 44100;
/** The loudest that the hardest hit may get (1 is the most a speaker can play). */
const LOUDEST = 0.9;

/** How far a sound that starts slowly has come, from 0 to 1, after so many samples. `slow` is in milliseconds; 0 is at once. */
function rise(i: number, slow: number): number {
  return slow ? 1 - Math.exp((-1000 * i) / (slow * RATE)) : 1;
}

/** Adds what soft ground does to a tap that starts at this sample: a dull pat, and right behind it a few tiny drops of water, the plop of a bubble, crumbs of soil or blades of grass. */
function addSoft(samples: Float32Array, start: number, hard: number, { slow, pat: [loud, ms, high], drops, crumbs, rustle, plop }: Soft, random: () => number) {
  // The pat is noise that is smoothed twice, so only the dull part is left. That takes a lot of its volume, so it starts louder.
  const follow = 1 - Math.exp((-2 * Math.PI * high) / RATE);
  const patFade = Math.exp(-1000 / (ms * RATE));
  let once = 0;
  let twice = 0;
  for (let i = 0, a = (loud * hard) / Math.sqrt(follow); a > 1e-4; i++, a *= patFade) {
    once += follow * (random() * 2 - 1 - once);
    twice += follow * (once - twice);
    samples[start + i]! += a * twice * rise(i, slow);
  }
  const dropFade = Math.exp(-1000 / (2.2 * RATE));
  for (let n = 0; drops && n < 4; n++) {
    const at = start + Math.round((0.004 + random() * 0.026) * RATE);
    const turn = (2 * Math.PI * (700 + random() * 1100)) / RATE;
    // A drop is a note that goes up in pitch, like a bubble.
    for (let i = 0, a = drops * hard * (0.4 + random()); i < 0.012 * RATE; i++, a *= dropFade) {
      samples[at + i]! += a * Math.sin(turn * i * (1 + i / (0.03 * RATE))) * Math.min(1, i / 20);
    }
  }
  if (plop) {
    const [level, long, from, to] = plop;
    const size = 0.85 + random() * 0.3; // (a bigger or a smaller bubble)
    const plopFade = Math.exp(-1000 / (long * RATE));
    // It sounds round because the pitch goes up while it dies away. The first moments swell up, so it doesn't click.
    for (let i = 0, turned = 0, a = level * hard; a > 1e-4 && start + i < samples.length; i++, a *= plopFade) {
      turned += (2 * Math.PI * size * (to - (to - from) * Math.exp((-1000 * i) / (long * RATE)))) / RATE;
      samples[start + i]! += a * Math.sin(turned) * rise(i, 2 * slow);
    }
  }
  // Crumbling soil is many tiny grains, most of them right after the hit, each a bit of noise that is brighter or duller than the next.
  for (let n = 0; crumbs && n < 36; n++) {
    const late = random() ** 1.5 * crumbs.ms; // (most of them at once, none after `ms`)
    const at = start + Math.round((0.002 * RATE) + (late * RATE) / 1000);
    const high = 1 - Math.exp((-2 * Math.PI * crumbs.high * (0.35 + random())) / RATE);
    const grainFade = Math.exp(-1000 / ((0.5 + random() * 1.3) * RATE));
    let once = 0;
    let twice = 0;
    let dull = 0;
    // (A few grains are much louder than the rest: that's what makes it crumble instead of hiss.)
    for (let i = 0, a = crumbs.level * hard * (0.2 + random() ** 2) * (1 - (0.9 * late) / crumbs.ms) * rise(at - start, slow); a > 1e-4 && at + i < samples.length; i++, a *= grainFade) {
      once += high * (random() * 2 - 1 - once);
      twice += high * (once - twice);
      dull += 0.08 * (twice - dull); // (the low part, which the pat has already)
      samples[at + i]! += a * (twice - dull) * Math.min(1, i / 12);
    }
  }
  // Blades of grass brush past the die: a few soft swishes on top of each other, each with its own pitch, that swell up and fade away.
  for (let n = 0; rustle && n < 12; n++) {
    const late = random() ** 1.5; // (0: with the hit, 1: the last one)
    const at = start + Math.round((late * rustle.ms * RATE) / 1000);
    const turn = (2 * Math.PI * rustle.high * (0.35 + 0.65 * random())) / RATE;
    const swish = Math.round((0.006 + random() * 0.008) * RATE);
    const loudness = rustle.level * hard * (0.5 + random() * 0.5) * (1 - 0.8 * late);
    // Noise around one pitch: each sample leans on the two before it.
    let [before, last] = [0, 0];
    for (let i = 0; i < swish; i++) {
      const next = 1.5 * Math.cos(turn) * last - 0.5625 * before + (random() * 2 - 1);
      [before, last] = [last, next];
      samples[at + i]! += loudness * next * Math.sin((Math.PI * i) / swish) ** 2 * (1 - i / swish);
    }
  }
}

/** Works out one take: the samples of a hit. `pair`: two dice hit each other, which sounds higher, and without the table. */
export function makeTake(id: KnockId, pair: boolean, random: () => number = Math.random): Float32Array<ArrayBuffer> {
  const k: Knock = KNOCKS[id];
  // When the die taps, and how hard: the hit itself, and often the next corner right behind it.
  // (Not on soil or grass, or in water: there it sounds like an echo.)
  const taps: [at: number, level: number][] = [[0, 1]];
  if (!k.soft?.crumbs && !k.soft?.rustle && !k.soft?.plop && random() < 0.6) taps.push([0.005 + random() * 0.009, 0.3 + random() * 0.4]);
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
        // (On soft ground the hits are more alike: only a few notes are left of them, so one weak note would be a weak hit.)
        const level = k.soft ? (0.55 + random() * 0.45) * (random() < 0.5 ? -1 : 1) * 1.25 : (random() * 2 - 1) * 1.7;
        let a = (loud * hard * level) / Math.sqrt(notes);
        for (let i = start; i < samples.length && Math.abs(a) > 5e-5; i++, a *= softer) samples[i]! += a * Math.sin(turn * (i - start)) * rise(i - start, k.soft?.slow ?? 0);
      }
    });
    if (k.soft) addSoft(samples, start, hard, k.soft, random);
  }
  // The notes sometimes add up to more than a speaker can play, which would crackle: then all of it is made softer.
  const loudest = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0) * k.gain;
  return loudest > LOUDEST ? samples.map((x) => (x * LOUDEST) / loudest) : samples;
}

/** The takes that were worked out so far, for each sound. */
const made = new Map<string, AudioBuffer[]>();
/** The takes of a sound so far. Two dice hitting each other share theirs, on every ground: like the bare, dry die. */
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
  const ground: Knock = KNOCKS[id];
  const k: Knock = h.dice ? KNOCKS.dry : ground;
  const sound = c.createBufferSource();
  sound.buffer = last;
  sound.playbackRate.value = 0.93 + Math.random() * 0.14; // (a little higher or lower each time)
  const tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.Q.value = 0.5;
  // (Soft ground also muffles two dice that hit each other: little above `muffle` is left of them.)
  tone.frequency.value = h.dice && ground.soft ? ground.soft.muffle : k.bright[0] * (k.bright[1] / k.bright[0]) ** h.force;
  const volume = c.createGain();
  volume.gain.value = k.gain * h.force ** 1.15 * (h.dice ? ground.pair : 1);
  const pan = c.createStereoPanner();
  pan.pan.value = Math.max(-0.7, Math.min(0.7, h.x / 10));
  sound.connect(tone).connect(volume).connect(pan).connect(out);
  sound.start(at);
}
