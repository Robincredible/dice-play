// Dice that follow a tilted phone. Such a roll can't be worked out up front, because nobody knows yet how the phone
// will be moved. So this takes the same small steps as physics.ts, but just enough of them for the next picture,
// with gravity pulling to whichever side is the lowest at that moment. No browser code in here, so the tests can run it.
//
// It stays fair. Somebody could otherwise tip a die from a 1 to the 20 beside it with a careful hand. So whenever
// a die gets going it also makes an extra turn, drawn at random, that ends with every side exactly where another side was.
// The movement stays right, because the shape is the same, but which number is where is anybody's guess again.
import { addScaled, blend, dot, ease, flatEnd, GRAVITY, liesFlat, makeBody, mulQuat, pairUp, reachOf, rotate, shapeOf, shove, speedAt, STEP, stepAll, topSide, unitQuat, type Body, type DieType, type Impact, type Motion, type Pair, type Quat, type Vec3, type Wall } from './physics.ts';

/** How far the table leans to the right (x) and toward the viewer (z), see tilt.ts. */
interface Lean { x: number; z: number }

/** From this lean on dice roll (as FLAT in tilt.ts), and by how much it has to change before dice that got stuck try again. */
const START = 0.17;
const AGAIN = 0.15;
/** Sideways, gravity pulls this much harder than it would, so a small tilt already does something. */
const SIDE = 1.2;
/** How long the extra turn takes (seconds). */
const TURN = 0.28;
/** A die that gets no further than this in so many seconds has arrived. After that the pull to the side fades, in so many seconds, and it comes to rest. */
const NEAR = 0.7;
const PATIENCE = 0.9;
const FADE = 0.5;
/** The same for all dice together, when the lean doesn't change any more: a crowd at the edge would keep pushing each other around for a long time. */
const ENOUGH = 3;
/** Between two kicks a die gets this much time (seconds). */
const PAUSE = 0.35;
/** A die that stands at a slant for so long (seconds), against the edge or another die, is helped down onto its side, this quickly. */
const LEANING = 0.15;
const HELP = 8;
/** How hard a die that lies on others at the edge is pulled away from there, compared to gravity. */
const OFF = 0.5;
/** When the pull to the side is gone and a die still can't get flat somewhere for this long (seconds), it's rolled again toward the middle, like a cocked die at a real table. */
const COCKED = 2;
/** How long a die that floats in front of the viewer takes to fall (seconds), and how fast it hits the table then: a bit slower than it looks, or it would jump up very high. */
const FALL = 0.5;
const LANDING = 14;
/** A flick sends dice off this fast, and a hard one this much faster. */
const FLICK = 6;
const HARDER = 7;
/** The most time one picture can catch up (seconds); after a longer pause the dice just go on from where they were. */
const LONGEST = 0.05;

/** One die on the leaning table. */
interface Loose {
  body: Body;
  /** The extra turn it's making, and for how long it has been. */
  turn: { by: Quat; t: number } | null;
  /** Whether its number was drawn again since it last lay still. */
  drawn: boolean;
  /** Where it was, how the table leaned then, and how long it has been around there. */
  from: Vec3;
  lean: Lean;
  time: number;
  /** Seconds since its last kick. */
  kicked: number;
  /** For how long it has hardly moved without lying flat. */
  leaning: number;
  /** A die that still falls: where from, where to, for how long already, and the flick that waits for it to land. */
  fall: { from: Vec3; to: Vec3; t: number; push: Lean | null } | null;
}

/** A die as the page sees it. */
export interface TumblingDie {
  /** Whether it lies still. */
  rests(): boolean;
  /** Which number is on top. */
  number(): number;
  /** Where it is, how it's turned and how it moves. */
  motion(): Motion;
}
/** The dice on the leaning table. */
export interface Tumble {
  dice: TumblingDie[];
  /** Goes on for so many seconds with the table leaning like this. Gives the hits, for their sound. */
  go(seconds: number, lean: Lean): Impact[];
  /** The phone was flicked: sends all dice off that way (its length, up to 1, says how hard). Ones that still fall go once they have landed. */
  flick(way: Lean): void;
  /** Whether all dice lie still, and none is about to get going. */
  still(): boolean;
  /** Takes a die off the table. */
  drop(die: TumblingDie): void;
  /** Sets other edges for the table. */
  fit(walls: Wall[]): void;
}

/**
 * Puts dice on a table that starts to lean. The ones that don't rest go on moving as they did. A die that was held up close
 * falls down first, to the place `onto` on the table, and only then goes where the table leans.
 */
export function makeTumble(dice: { type: DieType; motion: Motion; rests: boolean; onto?: Vec3 }[], walls: Wall[], lean: Lean, random: () => number = Math.random): Tumble {
  let loose = dice.map(({ type, motion, rests, onto }): Loose => {
    const body = makeBody({ shape: shapeOf(type), start: motion });
    body.rests = rests && !onto;
    // (It tumbles a little while it falls.)
    if (onto) body.spin = [(random() - 0.5) * 9, (random() - 0.5) * 9, (random() - 0.5) * 9];
    return { body, turn: null, drawn: false, from: motion.position, lean, time: 0, kicked: PAUSE, leaning: 0, fall: onto ? { from: motion.position, to: onto, t: 0, push: null } : null };
  });
  let pairs: Pair[] = pairUp(loose.map((l) => l.body));
  let left = 0; // time that wasn't enough for a whole step
  let held = { lean, time: 0 }; // how the table leaned at its last real change, and how long ago that was
  let level = false; // whether the table was flat the last time

  /** Starts the extra turn of a die: one of all the turns after which it looks the same, each as likely as the others. */
  function draw(l: Loose) {
    const { turns } = l.body.shape;
    l.turn = { by: turns[Math.min(turns.length - 1, Math.floor(random() * turns.length))]!, t: 0 };
    l.drawn = true;
  }

  /** The way a die can still go: down the slope, but not further into an edge it already lies at. */
  function wayFor({ pos }: Body): Vec3 {
    let way: Vec3 = [lean.x, 0, lean.z];
    for (const w of walls) {
      const into = way[0] * w.nx + way[2] * w.nz;
      if (into > 0 && pos[0] * w.nx + pos[2] * w.nz > w.far - 0.4) way = addScaled(way, [w.nx, 0, w.nz], -into);
    }
    return way;
  }

  /** Whether a die should get a kick: it lies there while the table leans, and has somewhere to go. */
  const wants = (l: Loose) => !l.turn && !l.fall && l.kicked >= PAUSE && l.time < PATIENCE && held.time < ENOUGH && (l.body.rests || (liesFlat(l.body) && Math.hypot(...l.body.vel) < 2)) && Math.hypot(...wayFor(l.body)) > START;

  /** Gets a lying die going: a little hop that `way`, rolling, `go` fast. (Without it most dice would only slide: a D6 doesn't tip over before 45 degrees.) */
  function kick(l: Loose, way: Vec3, go = 2 + 4 * Math.min(1, Math.hypot(...way))) {
    const b = l.body;
    const steep = Math.hypot(...way) || 1;
    const [vx, vz] = [(way[0] / steep) * go, (way[2] / steep) * go];
    /** The random part of its spin. */
    const twist = () => (random() - 0.5) * 5;
    b.rests = false;
    b.still = 0;
    b.vel = [b.vel[0] + vx, 4.5 + random() * 1.5, b.vel[2] + vz];
    b.spin = [vz * 1.2 + twist(), twist(), -vx * 1.2 + twist()];
    l.kicked = 0;
    if (!l.turn) draw(l);
  }

  /** Sends a die off after a flick. */
  function push(l: Loose, { x, z }: Lean) {
    [l.from, l.time] = [l.body.pos, 0];
    kick(l, [x, 0, z], FLICK + HARDER * Math.min(1, Math.hypot(x, z)));
  }

  /** Lets a die fall for one step, ever faster and straight to its place, so it stays at the same point of the screen. Once a corner touches the table, the physics takes over. */
  function drop(l: Loose) {
    const { body: b, fall } = l;
    if (!l.drawn) draw(l);
    fall!.t += STEP;
    const k = Math.min(1, fall!.t / FALL);
    b.pos = addScaled(fall!.from, addScaled(fall!.to, fall!.from, -1), k * k);
    turnBy(b);
    if (b.pos[1] - reachOf(b.corners, 0, -1, 0) > 0 && k < 1) return;
    b.vel = [0, -LANDING, 0];
    [l.from, l.time] = [b.pos, 0];
    if (fall!.push) push(l, fall!.push);
    l.fall = null;
  }

  /** Turns a falling die on by one step of its spin. */
  function turnBy(b: Body) {
    const d = mulQuat([...b.spin, 0], b.rot);
    b.rot = unitQuat([b.rot[0] + (d[0] * STEP) / 2, b.rot[1] + (d[1] * STEP) / 2, b.rot[2] + (d[2] * STEP) / 2, b.rot[3] + (d[3] * STEP) / 2]);
    b.corners = b.shape.corners.map((c) => rotate(b.rot, c));
  }

  /** Goes on with the extra turn of a die. At its end the die really is turned that way. */
  function turnOn(l: Loose) {
    const b = l.body;
    b.still = 0; // (it can't stop before the turn is done)
    l.turn!.t += STEP;
    if (l.turn!.t < TURN) return;
    b.rot = unitQuat(mulQuat(b.rot, l.turn!.by));
    b.corners = b.shape.corners.map((c) => rotate(b.rot, c));
    l.turn = null;
  }

  /**
   * Keeps a die on the table. In a throw a die's middle is stopped at the edge and glides back, but a tilted table
   * presses dice against it. So here the edge is a real, smooth wall that pushes back on the corners that reach it, and
   * a die that stands halfway tips over. (The wall stands as far out as a die is thick, so the die itself stays in view.)
   */
  function hold(b: Body) {
    for (const w of walls) {
      const n: Vec3 = [-w.nx, 0, -w.nz];
      const room = w.far + b.shape.rest - b.pos[0] * w.nx - b.pos[2] * w.nz;
      const over = reachOf(b.corners, w.nx, 0, w.nz) - room;
      if (over <= 0) continue;
      let hard = 0;
      for (const r of b.corners) {
        if (r[0] * w.nx + r[2] * w.nz < room) continue;
        const out = -dot(speedAt(b, r), n);
        if (out <= 0) continue;
        hard = Math.max(hard, out);
        shove(b, r, n, ((out > 1.5 ? 1.4 : 1) * out) / ease(b, r, n));
      }
      b.pos = addScaled(b.pos, n, Math.min(over, 0.03));
      if (hard > 1.5) b.impacts.push({ t: 0, force: Math.min(1, hard / 20), x: b.pos[0], dice: false });
    }
  }

  /** How a die is turned as people see it: with the part of its extra turn that is done. (That starts and ends softly.) */
  function seen({ body, turn }: Loose): Quat {
    const m = turn ? turn.t / TURN : 0;
    return m ? mulQuat(body.rot, blend([0, 0, 0, 1], turn!.by, m * m * (3 - 2 * m))) : body.rot;
  }

  /** One step for all dice. */
  function step() {
    const steep = Math.hypot(lean.x, lean.z);
    const leveled = steep < START && !level;
    level = steep < START;
    held.time += STEP;
    if (Math.hypot(lean.x - held.lean.x, lean.z - held.lean.z) > AGAIN) held = { lean, time: 0 };
    const tired = held.time > ENOUGH + FADE;
    for (const l of loose) if (l.fall) { drop(l); if (l.turn) turnOn(l); }
    const down = loose.filter((l) => !l.fall);
    for (const l of down) {
      const b = l.body;
      l.time += STEP;
      l.kicked += STEP;
      if (Math.hypot(b.pos[0] - l.from[0], b.pos[2] - l.from[2]) > NEAR || Math.hypot(lean.x - l.lean.x, lean.z - l.lean.z) > AGAIN) {
        [l.from, l.lean, l.time] = [b.pos, lean, 0];
      }
      if (wants(l)) kick(l, wayFor(b));
      else if (!b.rests && tired && l.time > COCKED && l.kicked > COCKED) kick(l, [random() - 0.5 - b.pos[0] / 8, 0, random() - 0.5 - b.pos[2] / 8]);
      // (Somebody could also level the phone just when they see the number they like.)
      else if (!b.rests && !l.turn && (l.drawn ? leveled && !liesFlat(b) : rotate(b.rot, topSide(b.shape, b.rot).normal)[1] < 0.9)) draw(l);
      const side = GRAVITY * SIDE * Math.max(0, Math.min(1, 1 - Math.max(l.time - PATIENCE, held.time - ENOUGH) / FADE));
      // (Always some of it down, also when the phone is held upright, or the dice would float.)
      b.pull = level ? [0, -GRAVITY, 0] : [lean.x * side, -GRAVITY * Math.sqrt(Math.max(0.25, 1 - steep * steep)), lean.z * side];
      // One that ended up on top of others, or between them and the edge, rolls off to the middle of the table.
      if (!side && !liesFlat(b)) for (const w of walls) {
        if (b.pos[0] * w.nx + b.pos[2] * w.nz > w.far - 1.5) b.pull = addScaled(b.pull, [w.nx, 0, w.nz], -GRAVITY * OFF);
      }
    }
    stepAll(down.map((l) => l.body), down.length < loose.length ? pairUp(down.map((l) => l.body)) : pairs, [], 0);
    for (const l of down) {
      const b = l.body;
      if (b.rests) {
        // Perfectly flat, also the last tiny bit.
        if (l.drawn || b.still) {
          b.rot = flatEnd(b);
          b.pos = [b.pos[0], b.shape.rest, b.pos[2]];
          b.corners = b.shape.corners.map((c) => rotate(b.rot, c));
        }
        l.drawn = false;
        b.still = 0;
        continue;
      }
      hold(b);
      if (tired) b.spin = [b.spin[0] * 0.993, b.spin[1], b.spin[2] * 0.993];
      l.leaning = Math.hypot(...b.vel) < 1 && Math.hypot(...b.spin) < 2 && !liesFlat(b) ? l.leaning + STEP : 0;
      if (l.leaning > LEANING && !l.turn) {
        b.rot = blend(b.rot, flatEnd(b), HELP * STEP);
        b.corners = b.shape.corners.map((c) => rotate(b.rot, c));
        b.spin = addScaled([0, 0, 0], b.spin, 0.9);
      } else if (b.still) b.rot = blend(b.rot, flatEnd(b), 0.15);
      if (l.turn) turnOn(l);
    }
  }

  /** What the page gets to see of a die. */
  const show = (l: Loose): TumblingDie => ({
    rests: () => l.body.rests,
    number: () => topSide(l.body.shape, seen(l)).number,
    /** (Halfway through its extra turn a corner could stick into the table: then the die is lifted.) */
    motion: () => {
      const { pos, vel, spin, shape } = l.body;
      const rotation = seen(l);
      const deep = l.turn ? reachOf(shape.corners.map((c) => rotate(rotation, c)), 0, -1, 0) : 0;
      return { position: [pos[0], Math.max(pos[1], deep), pos[2]], velocity: vel, spin, rotation };
    },
  });
  const shown = loose.map(show);
  const mine = new Map(shown.map((die, i) => [die, loose[i]!]));

  return {
    dice: shown,
    /** Takes as many whole steps as fit in the time, and keeps the rest for the next picture. */
    go(seconds, now) {
      lean = now;
      left += Math.min(LONGEST, seconds);
      for (; left >= STEP; left -= STEP) step();
      return loose.flatMap((l) => l.body.impacts.splice(0));
    },
    /** (The table counts as moved, so nobody is tired.) */
    flick(way) {
      held = { lean, time: 0 };
      for (const l of loose) if (l.fall) l.fall.push = way; else push(l, way);
    },
    still: () => loose.every((l) => l.body.rests && !wants(l)),
    /** The others go on without it. */
    drop(die) {
      loose = loose.filter((l) => l !== mine.get(die));
      pairs = pairUp(loose.map((l) => l.body));
    },
    /** Dice that are outside of them are pushed in at the next step. */
    fit(now) { walls = now; },
  };
}
