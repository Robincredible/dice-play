// Dice that follow a tilted phone. Such a roll can't be worked out up front, because nobody knows yet how the phone
// will be moved. So this takes the same small steps as physics.ts, but just enough of them for the next picture,
// with gravity pulling to whichever side is the lowest at that moment. No browser code in here, so the tests can run it.
//
// The phone is like a jar: moving it pushes the dice, they bounce off its sides and lid, and a flick or a shake throws them. Otherwise nothing but
// gravity, the table, its edges and the other dice moves them. On a slight tilt a die that lies flat only slides down a
// little, on its side. It tips over when gravity points past the edge it lies on, like a real one: a round D20
// long before a D6, and a D4 last.
//
// It stays fair because the tilt comes after chance: a die that was held up close falls down turning at random, so that every
// side is as likely as the others when it lands. Which number is where makes no difference to what happens then.
import { addScaled, blend, cross, dot, ease, flatEnd, GRAVITY, liesFlat, makeBody, mulQuat, nearby, pairUp, randomRotation, reachOf, rotate, shapeOf, shove, speedAt, STEP, stepAll, topSide, unit, unitQuat, type Body, type DieType, type Impact, type Motion, type Pair, type Quat, type Vec3, type Wall } from './physics.ts';

/** How far the table leans to the right (x) and toward the viewer (z), see tilt.ts. */
interface Lean { x: number; z: number }

/**
 * The glass of the screen, for the "Overhead" switch: somebody who lies on their back and holds the phone over their face sees the dice
 * fall toward them, onto the glass. Then the glass is the floor and the table the lid. All sums here have their floor
 * at height 0 with up away from it, so for that time everything is counted from the glass: `at` is the middle of it on the
 * table's measures, and `turn` how a die is turned from there to here. Its walls are the sides of the picture.
 */
export interface Glass { at: Vec3; turn: Quat; walls: Wall[] }

/** Less than this is flat (0.05 is 3 degrees): dice stay where they are. */
const FLAT = 0.05;
/** How fast a die that lies flat slides down when the table stands upright, and so less for a slighter tilt. */
const CREEP = 9;
/** Sideways, gravity pulls this much harder than it would, so dice tip over at an angle at which people can still see the screen. */
const SIDE = 1.4;
/** The table's friction here. (With less, dice would only slide and never tip over.) */
const GRIP = 0.9;
/** And once the pull to the side is gone: as in any other roll. */
const USUAL = 0.38;
/** A die that got no further down than this in so many seconds has arrived. After that the pull to the side fades, in so many seconds, and it comes to rest. If the lean changes by AGAIN, it starts over. */
const NEAR = 0.3;
const PATIENCE = 0.9;
const FADE = 0.5;
const AGAIN = 0.1;
/** The same for all dice together: a crowd at the edge would keep pushing each other around for a long time. */
const ENOUGH = 1.5;
/** And however they push: this is the longest way over the table, and once there was time to slide so far the pull ends too. */
const ACROSS = 10;
/** A die that stands at a slant for so long (seconds), against the edge or another die, loses its hold and falls over: its weight then turns it this hard. */
const LEANING = 0.25;
const TOPPLE = 60;
/** If it's really stuck after so long (seconds), it's laid down, this quickly. */
const STUCK = 0.6;
const HELP = 8;
/** How hard a die that lies on others at the edge is pulled away from there when everything else has stopped, compared to gravity. */
const OFF = 0.5;
/** And if it still can't get flat between other dice for this long (seconds), it's rolled again toward the middle, like a cocked die at a real table. */
const COCKED = 3.5;
/** A die that floats in front of the viewer goes back this high over the glass, before it falls onto it. */
export const OFF_GLASS = 4;
/** How long a die that floats in front of the viewer takes to fall (seconds), and how fast it hits the table then: a bit slower than it looks, or it would jump up very high. */
const FALL = 0.5;
const LANDING = 14;
/** A flick sends dice off this fast, and a hard one this much faster. */
const FLICK = 6;
const HARDER = 7;
/** How fast a flick throws a die up that was only laid down. */
const TOSS = 9;
/**
 * How much speed dice get for every metre per second the phone changes its speed by. A real D6 is 16 millimetres thick, so that tells how
 * many of the table's measures go in a metre. This is the speed with which a die here flies as many times its own size
 * as the real one would, times LIVELY because a small screen makes everything look tamer. (How heavy a die is makes no difference:
 * a heavier one needs more force for the same speed, and that's just what the hand gives it.)
 */
const REAL = 0.016;
const LIVELY = 1.4;
const SWING = LIVELY * Math.sqrt((GRAVITY * SIDE * 2 * shapeOf('d6').rest) / REAL / 9.81);
/** A hand never moves a jar perfectly straight, so this part of every push along the table also goes up, and the dice tumble instead of only sliding. */
const HOP = 0.25;
/** The fastest that can make them. */
const FASTEST = 30;
/** The glass of the screen is the lid of the jar: this high over the table, and dice bounce back from it with this part of their speed. */
const LID = 5;
const BACK = 0.4;
/**
 * With the glass of the "Overhead" switch the jar is higher, so there is time to bounce dice up again and again, like a ball on a
 * racket. From this height on a die that jumps up comes toward the viewer (see near).
 */
const TALL = 8;
const COMES = 2.2;
/** A die that leaves the table faster than this turns at random in the air. */
const JUMP = 8;
/** For so long after each push (seconds) the table hardly holds the dice, so they slide on instead of stopping at once. */
const SLIDE = 0.1;
const SLIPPERY = 0.12;
/** And for so long after that it holds them firmly, so fast ones trip and tumble. */
const HOLDS = 0.5;
/** With shaking switched on, a shake also throws dice up this fast, and a hard one this much faster. Each goes a bit its own way, at most this fast. */
const UP = 9;
const HIGHER = 5;
const APART = 4;
/** A die makes at most one sound in this time (seconds): dice that are pressed against each other would rattle like a machine. */
const RATTLE = 0.06;
/** The most time one picture can catch up (seconds); after a longer pause the dice just go on from where they were. */
const LONGEST = 0.05;

/** One die on the leaning table. */
interface Loose {
  body: Body;
  /** Whether chance decided its number. */
  fair: boolean;
  /** How far down the slope it got, for the lean of that time, and for how long it hasn't got any further. */
  down: number;
  time: number;
  /** Seconds since it was pushed off the last time. */
  pushed: number;
  /** Seconds since its last hit that could be heard. */
  heard: number;
  /** For how long it has hardly moved without lying flat. */
  leaning: number;
  /** Whether it was down at the table since that is the floor. (Else it's still on its way there from the glass.) */
  below: boolean;
  /** A die in the air: where it is at each moment, for how long already, when a corner can touch the table again, how fast it's then, and the flick that waits for that. */
  fall: { at: (t: number) => Vec3; t: number; until: number; velocity: Vec3; push: Lean | null; free?: boolean } | null;
}

/** A die as the page sees it. */
export interface TumblingDie {
  /** Whether it lies still. */
  rests(): boolean;
  /** Which number is on top. */
  number(): number;
  /** Where it is, how it's turned and how it moves. */
  motion(): Motion;
  /** How far a die that jumped up from the table is on its way to the glass: 0 (not far) to 1 (there). Always 0 without a glass, or when that is the floor. */
  near(): number;
}
/** The dice on the leaning table. */
export interface Tumble {
  dice: TumblingDie[];
  /** Goes on for so many seconds with the table leaning like this, or with the glass as its floor (`over`). Gives the hits, for their sound. */
  go(seconds: number, lean: Lean, over?: boolean): Impact[];
  /** The phone was flicked: sends all dice off that way (its length, up to 1, says how hard). Ones that still fall go once they have landed. */
  flick(way: Lean): void;
  /** The phone was moved, and the dice feel a push like in a jar: this much speed to the right (x), up, and to the viewer (z), in metres per second. `turn` goes up too, but at the right side (x) and the near side (z), and down at the other. */
  jolt(push: Lean & { up?: number; turn?: Lean }): void;
  /** The phone was shaken: throws all dice up (`hard`, up to 1, says how high), however they're already going. Every one becomes a new roll. */
  shake(hard: number): void;
  /** Whether all dice lie still, and none is about to get going. */
  still(): boolean;
  /** Whether chance decided every number: not for dice that were laid down with a number and only slid or tipped from there. */
  fair(): boolean;
  /** Takes a die off the table. */
  drop(die: TumblingDie): void;
  /** Sets other edges for the table, and another glass. */
  fit(walls: Wall[], glass?: Glass): void;
}

/**
 * Puts dice on a table that starts to lean. The ones that don't rest go on moving as they did. A die that was held up close
 * falls down first, to the place `onto` on the table, and only then goes where the table leans. `fair`: whether its number came from a roll.
 * With a `glass` the dice can also lie on that, and do from the start when `over`.
 */
export function makeTumble(dice: { type: DieType; motion: Motion; rests: boolean; fair?: boolean; onto?: Vec3 }[], edges: Wall[], leaning: Lean, random: () => number = Math.random, glass: Glass | null = null, over = false): Tumble {
  over &&= Boolean(glass);
  let walls = over ? glass!.walls : edges;
  let lean = seen(leaning);
  let loose = dice.map(({ type, motion, rests, fair = true, onto }): Loose => {
    const start = over ? toGlass(motion) : motion;
    const body = makeBody({ shape: shapeOf(type), start });
    body.rests = rests && !onto;
    const l: Loose = { body, fair, down: -Infinity, time: 0, pushed: COCKED, heard: RATTLE, leaning: 0, below: false, fall: null };
    if (onto && over) {
      // Up close is on this side of the glass. So it first goes back in, softly, and then falls.
      const [from, to] = [start.position, toGlass({ ...motion, position: onto }).position];
      const way = addScaled(to, from, -1);
      l.fall = { at: (t) => addScaled(from, way, (t / FALL) ** 2 * (3 - (2 * t) / FALL)), t: 0, until: FALL, velocity: [0, 0, 0], push: null, free: true };
      turnAtRandom(l, FALL);
    } else if (onto) {
      // (Until it's so low that a corner could touch the table. It goes ever faster and straight to its place, so it stays at the same point of the screen.)
      const until = FALL * Math.sqrt((motion.position[1] - body.shape.reach) / (motion.position[1] - onto[1]));
      const way = addScaled(onto, motion.position, -1);
      l.fall = { at: (t) => addScaled(motion.position, way, (t / FALL) ** 2), t: 0, until, velocity: [0, -LANDING, 0], push: null };
      turnAtRandom(l, until);
    }
    return l;
  });
  let pairs: Pair[] = pairUp(loose.map((l) => l.body));
  let near = pairs; // the ones that could touch soon (looked up for every picture)
  let left = 0; // time that wasn't enough for a whole step
  let held = lean; // how the table leaned at its last real change
  let quiet = 0; // for how long no die has got any further down since then
  let since = 0; // and how long ago that change was
  let slide = -HOLDS; // for how much longer the dice slide on after a swing

  /** A lean of the page as it is on the floor of that moment: from the glass, the bottom of the page is the other way. */
  function seen({ x, z }: Lean): Lean { return over ? { x, z: -z } : { x, z }; }

  /** The turn back, from here to the glass. */
  function back(): Quat { const [x, y, z, w] = glass!.turn; return [-x, -y, -z, w]; }

  /** How a die moves, counted from the glass instead of the table. */
  function toGlass({ position, velocity, spin, rotation }: Motion): Motion {
    const q = back();
    return { position: rotate(q, addScaled(position, glass!.at, -1)), velocity: rotate(q, velocity), spin: rotate(q, spin), rotation: mulQuat(q, rotation) };
  }

  /** And the other way round. */
  function fromGlass({ position, velocity, spin, rotation }: Motion): Motion {
    const q = glass!.turn;
    return { position: addScaled(glass!.at, rotate(q, position), 1), velocity: rotate(q, velocity), spin: rotate(q, spin), rotation: mulQuat(q, rotation) };
  }

  /** The phone was turned over: the other side is the floor now. The dice stay where they are, and fall from there. */
  function flip() {
    for (const l of loose) {
      const b = l.body;
      if (l.fall) {
        const { at, t } = l.fall;
        b.vel = addScaled(l.fall.velocity, l.fall.velocity, -1);
        if (t > STEP) b.vel = addScaled(b.vel, addScaled(at(t), at(t - STEP), -1), 1 / STEP);
        l.fall = null;
      }
      const m = { position: b.pos, velocity: b.vel, spin: b.spin, rotation: b.rot };
      const now = over ? fromGlass(m) : toGlass(m);
      [b.pos, b.vel, b.spin, b.rests, b.still] = [now.position, now.velocity, now.spin, false, 0];
      turned(b, now.rotation);
      [l.down, l.time, l.leaning, l.below] = [-Infinity, 0, 0, false];
    }
    over = !over;
    walls = over ? glass!.walls : edges;
    quiet = since = 0;
  }

  /** The number that counts. On the glass that's the one the viewer sees through it, so the one at the bottom. (A D4 has none there that counts: as always, it's the one at the tip.) */
  function numberOf({ shape, rot }: Body): number {
    if (!over || shape.sides.length === 4) return topSide(shape, rot).number;
    return shape.sides.reduce((best, f) => (rotate(rot, f.normal)[1] < rotate(rot, best.normal)[1] ? f : best)).number;
  }

  /** Gives a die in the air just the spin with which it's turned some way or other after so many seconds, every way as likely. That makes its number fair, and looks like any toss. */
  function turnAtRandom(l: Loose, seconds: number) {
    const [x, y, z, w] = mulQuat(randomRotation(random), [-l.body.rot[0], -l.body.rot[1], -l.body.rot[2], l.body.rot[3]]);
    const sign = w < 0 ? -1 : 1; // (the short way round)
    const fast = (2 * Math.acos(Math.min(1, Math.abs(w)))) / seconds;
    const axis = unit([x * sign, y * sign, z * sign]);
    l.body.spin = [axis[0] * fast, axis[1] * fast, axis[2] * fast];
    l.fair = true;
  }

  /** The way a die can still go: down the slope, but not further into an edge it already touches. */
  function wayFor({ pos, corners, shape }: Body): Vec3 {
    let way: Vec3 = [lean.x, 0, lean.z];
    for (const w of walls) {
      const into = way[0] * w.nx + way[2] * w.nz;
      if (into > 0 && pos[0] * w.nx + pos[2] * w.nz + reachOf(corners, w.nx, 0, w.nz) > w.far + shape.rest - 0.03) way = addScaled(way, [w.nx, 0, w.nz], -into);
    }
    return way;
  }

  /** Whether a die has somewhere to go: the table leans, and nothing has held it up for long. */
  const goes = (l: Loose) => l.time < PATIENCE && quiet < ENOUGH && Math.hypot(...wayFor(l.body)) > FLAT;

  /** Sends a die off, this fast and rolling: after a flick or a shake, or when it's cocked. */
  function push(l: Loose, x: number, z: number, go: number, up = 3.5 + random() * 2) {
    const b = l.body;
    const long = Math.hypot(x, z) || 1;
    const [vx, vz] = [(x / long) * go, (z / long) * go];
    /** The random part of its spin. */
    const twist = () => (random() - 0.5) * 4;
    b.rests = false;
    b.still = 0;
    b.vel = [vx, up, vz];
    b.spin = [vz * 0.9 + twist(), twist(), -vx * 0.9 + twist()];
    if (!l.fair) toss(l, vx, vz);
    [l.time, l.pushed, l.leaning] = [0, 0, 0];
  }

  /** Throws a die that was only laid down a bit higher, and turning at random: its number has to become a matter of chance. */
  function toss(l: Loose, vx: number, vz: number) {
    const { pos, shape } = l.body;
    const until = (TOSS + Math.sqrt(TOSS ** 2 - 2 * GRAVITY * (shape.reach - shape.rest))) / GRAVITY;
    l.fall = { at: (t) => [pos[0] + vx * t, pos[1] + TOSS * t - (GRAVITY / 2) * t * t, pos[2] + vz * t], t: 0, until, velocity: [vx, TOSS - GRAVITY * until, vz], push: null };
    turnAtRandom(l, until);
  }

  /** Sends a die off after a flick. */
  const flick = (l: Loose, { x, z }: Lean) => push(l, x, z, FLICK + HARDER * Math.min(1, Math.hypot(x, z)));

  /** Throws a die up after a shake. It really flies, so it can hit others, and it turns in the air just so that it comes down some way or other, whatever it showed before. */
  function shake(l: Loose, hard: number) {
    /** How much it goes its own way. */
    const own = () => (random() - 0.5) * 2 * APART;
    const up = (UP + HIGHER * hard) * (0.85 + random() * 0.3);
    const { vel, shape } = l.body;
    Object.assign(l.body, { vel: [vel[0] + own(), up, vel[2] + own()], rests: false, still: 0 });
    turnAtRandom(l, (up + Math.sqrt(Math.max(0, up ** 2 - 2 * GRAVITY * (shape.reach - shape.rest)))) / GRAVITY);
    [l.time, l.pushed, l.leaning] = [0, 0, 0];
  }

  /** How high the lid is now. (From the glass, the table is the lid.) */
  const lid = () => (glass && !over ? TALL : LID);

  /** How long a die that goes up this fast stays in the air, also when it bounces off the lid. */
  function flight(up: number, reach: number): number {
    const room = lid() - 2 * reach;
    const rest = up ** 2 - 2 * GRAVITY * room; // (what is left of its speed at the lid, squared)
    if (rest <= 0) return (2 * up) / GRAVITY;
    const back = Math.sqrt(rest) * BACK;
    return (up - Math.sqrt(rest) + Math.sqrt(back ** 2 + 2 * GRAVITY * room) - back) / GRAVITY;
  }

  /** Gives a die speed when the phone is moved, on top of what it has. One that falls down from up close keeps it for when it lands, and one that was only laid down is tossed, so chance decides. */
  function jolt(l: Loose, x: number, up: number, z: number) {
    const b = l.body;
    const from = l.fall ? l.fall.velocity : b.vel;
    const to = addScaled(from, [x, l.fall ? 0 : up, z], 1);
    const slower = Math.min(1, FASTEST / (Math.hypot(...to) || 1));
    const vel: Vec3 = [to[0] * slower, to[1] * slower, to[2] * slower];
    if (l.fall) l.fall.velocity = vel;
    else if (!l.fair && Math.hypot(vel[0], vel[2]) > FLICK) toss(l, vel[0], vel[2]);
    else {
      [b.vel, b.rests, b.still] = [vel, false, 0];
      // (Bounced straight up it would hardly turn, and come down on the same number.)
      if (glass && !over && up > 0 && vel[1] > JUMP && b.pos[1] < COMES) turnAtRandom(l, flight(vel[1], b.shape.reach));
    }
    [l.time, l.leaning] = [0, 0];
  }

  /** Moves a die in the air on by one step. Once a corner can touch the table, the physics takes over. */
  function drop(l: Loose) {
    const { body: b, fall } = l;
    fall!.t = Math.min(fall!.until, fall!.t + STEP);
    turn(b);
    const [x, y, z] = fall!.at(fall!.t);
    b.pos = [x, fall!.free ? y : Math.max(y, reachOf(b.corners, 0, -1, 0)), z]; // (right after a flick a corner could still be in the table)
    if (fall!.t < fall!.until) return;
    b.vel = fall!.velocity;
    l.fall = null;
    if (fall!.push) flick(l, fall!.push);
  }

  /** Turns a falling die on by one step of its spin. */
  function turn(b: Body) {
    const d = mulQuat([...b.spin, 0], b.rot);
    turned(b, unitQuat([b.rot[0] + (d[0] * STEP) / 2, b.rot[1] + (d[1] * STEP) / 2, b.rot[2] + (d[2] * STEP) / 2, b.rot[3] + (d[3] * STEP) / 2]));
  }

  /** Turns a die to this rotation. */
  function turned(b: Body, rot: Quat) {
    b.rot = rot;
    b.corners = b.shape.corners.map((c) => rotate(rot, c));
  }

  /**
   * Keeps a die on the table. In a throw a die's middle is stopped at the edge and glides back, but a tilted table
   * presses dice against it. So here the edge is a real, smooth wall that pushes back on the corners that reach it, and
   * a die that stands halfway tips over. (The wall stands as far out as a die is thick, so the die itself stays in view.)
   */
  function hold(b: Body) {
    for (const w of walls) {
      const n: Vec3 = [-w.nx, 0, -w.nz];
      const room = w.far + (w.slope ?? 0) * b.pos[1] + b.shape.rest - b.pos[0] * w.nx - b.pos[2] * w.nz;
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

  /** Sets how gravity and the table work on a die in this step. */
  function pull(l: Loose) {
    const b = l.body;
    l.time += STEP;
    l.pushed += STEP;
    const steep = Math.hypot(lean.x, lean.z);
    const down = b.pos[0] * lean.x + b.pos[2] * lean.z;
    if (steep > FLAT && down > l.down + NEAR * steep) { l.down = down; l.time = 0; if (since < ENOUGH + ACROSS / (CREEP * steep)) quiet = 0; }
    if (b.rests && goes(l)) { b.rests = false; b.still = 0; }
    const strong = steep > FLAT ? Math.max(0, Math.min(1, 1 - Math.max(l.time - PATIENCE, quiet - ENOUGH) / FADE)) : 0;
    const way = wayFor(b);
    b.grip = slide > 0 ? SLIPPERY : strong || slide > -HOLDS ? GRIP : USUAL;
    b.creep = { x: way[0] * CREEP * strong, z: way[2] * CREEP * strong };
    // (Always some of it down, also when the phone is held upright, or the dice would float.)
    const heavy = 1 - strong + strong * Math.sqrt(Math.max(0.25, 1 - steep * steep));
    // One that lies flat against the edge is held by it.
    const [x, z] = liesFlat(b) ? [way[0], way[2]] : [lean.x, lean.z];
    b.pull = [x * GRAVITY * SIDE * strong, -GRAVITY * heavy, z * GRAVITY * SIDE * strong];
    if (strong) return;
    if (loose.length > 1 && !b.rests && l.time > COCKED && l.pushed > COCKED && Math.hypot(...b.vel) < 1) push(l, random() - 0.5 - b.pos[0] / 8, random() - 0.5 - b.pos[2] / 8, 7);
    if (liesFlat(b)) return;
    // One that ended up on top of others rolls off to the middle of the table.
    if (b.pos[1] > b.shape.reach + 0.05) for (const w of walls) {
      if (b.pos[0] * w.nx + b.pos[2] * w.nz > w.far - 1.5) b.pull = addScaled(b.pull, [w.nx, 0, w.nz], -GRAVITY * OFF);
    }
  }

  /** Helps a die that hardly moves to lie down: a real one doesn't stay standing on an edge. */
  function settle(l: Loose) {
    const b = l.body;
    l.leaning = Math.hypot(...b.vel) < 1 && Math.hypot(...b.spin) < 2 && !liesFlat(b) ? l.leaning + STEP : Math.max(0, l.leaning - 2 * STEP);
    if (b.still) b.rot = blend(b.rot, flatEnd(b), 0.15);
    if (l.leaning < LEANING || liesFlat(b)) return;
    if (l.leaning > STUCK) turned(b, blend(b.rot, flatEnd(b), HELP * STEP));
    else {
      const axis = cross(rotate(b.rot, topSide(b.shape, b.rot).normal), [0, 1, 0]);
      b.spin = addScaled(b.spin, unit(axis), TOPPLE * STEP);
    }
  }

  /** One step for all dice. */
  function step() {
    quiet += STEP;
    since += STEP;
    slide -= STEP;
    if (since > ENOUGH + ACROSS / (CREEP * Math.max(FLAT, Math.hypot(lean.x, lean.z)))) quiet = Math.max(quiet, ENOUGH + STEP);
    if (Math.hypot(lean.x - held.x, lean.z - held.z) > AGAIN) {
      [held, quiet, since] = [lean, 0, 0];
      for (const l of loose) [l.down, l.time] = [-Infinity, 0];
    }
    for (const l of loose) if (l.fall) { drop(l); quiet = since = 0; }
    const down = loose.filter((l) => !l.fall);
    for (const l of down) pull(l);
    stepAll(down.map((l) => l.body), down.length < loose.length ? nearby(pairUp(down.map((l) => l.body))) : near, [], 0);
    for (const l of down) {
      const b = l.body;
      if (b.rests) {
        // Perfectly flat, also the last tiny bit.
        if (b.still) {
          turned(b, flatEnd(b));
          b.pos = [b.pos[0], b.shape.rest, b.pos[2]];
        }
        b.still = 0;
        continue;
      }
      hold(b);
      l.below ||= b.pos[1] < COMES;
      if (b.vel[1] > 0 && b.pos[1] + reachOf(b.corners, 0, 1, 0) > lid()) {
        if (glass && !over && l.below) b.impacts.push({ t: 0, force: Math.min(1, b.vel[1] / 20), x: b.pos[0], dice: false, glass: true });
        b.vel = [b.vel[0], -b.vel[1] * BACK, b.vel[2]];
      }
      if (quiet > ENOUGH + FADE) b.spin = [b.spin[0] * 0.993, b.spin[1], b.spin[2] * 0.993];
      settle(l);
      if (goes(l)) b.still = 0; // (one that slides slowly isn't there yet)
    }
  }

  /** What the page gets to see of a die. */
  const show = (l: Loose, b = l.body): TumblingDie => ({
    rests: () => b.rests,
    number: () => numberOf(b),
    near: () => (glass && !over && !l.fall && l.below ? Math.max(0, Math.min(1, (b.pos[1] - COMES) / (TALL - b.shape.reach - COMES))) : 0),
    /** (Always on the table's measures, also from the glass.) */
    motion() {
      const m = { position: b.pos, velocity: b.vel, spin: b.spin, rotation: b.rot };
      return over ? fromGlass(m) : m;
    },
  });
  const shown = loose.map((l) => show(l));
  const mine = new Map(shown.map((die, i) => [die, loose[i]!]));

  return {
    dice: shown,
    /** Takes as many whole steps as fit in the time, and keeps the rest for the next picture. */
    go(seconds, now, turnedOver = false) {
      if (glass && turnedOver !== over) flip();
      lean = seen(now);
      left += Math.min(LONGEST, seconds);
      near = nearby(pairs);
      for (; left >= STEP; left -= STEP) step();
      return loose.flatMap((l) => {
        const hits = l.body.impacts.splice(0).sort((a, b) => b.force - a.force);
        l.heard = l.heard >= RATTLE && hits.length ? 0 : l.heard + seconds;
        return l.heard ? [] : hits.slice(0, 1).map((h) => (over ? { t: h.t, force: h.force, x: h.x, dice: h.dice } : h)); // (the hardest; and on the glass there is no water or grass)
      });
    },
    /** (The table counts as moved, so nobody is tired.) */
    flick(way) {
      quiet = since = 0;
      for (const l of loose) if (l.fall) l.fall.push = way; else flick(l, way);
    },
    /** (Nobody is tired after this either. A push that only presses them down does nothing to the ones that lie still.) */
    jolt({ x, z, up = 0, turn = { x: 0, z: 0 } }) {
      const wide = Math.max(1, ...walls.map((w) => w.far * Math.abs(w.nx)));
      const long = Math.max(1, ...walls.map((w) => w.far * Math.abs(w.nz)));
      if (x || z) slide = SLIDE;
      for (const l of loose) {
        const { pos, rests } = l.body;
        // (Up from the page is down onto the glass.)
        const way = over ? -1 : 1;
        const lift = HOP * Math.hypot(x, z) + way * (up + (turn.x * pos[0]) / wide + (way * turn.z * pos[2]) / long);
        if (!x && !z && (lift <= 0 && rests || !lift)) continue;
        quiet = since = 0;
        jolt(l, x * SWING, lift * SWING, way * z * SWING);
      }
    },
    /** (Ones that still fall are turning at random already.) */
    shake(hard) {
      quiet = since = 0;
      for (const l of loose) if (!l.fall) shake(l, hard);
    },
    still: () => loose.every((l) => l.body.rests && !goes(l)),
    fair: () => loose.every((l) => l.fair),
    /** The others go on without it. */
    drop(die) {
      loose = loose.filter((l) => l !== mine.get(die));
      pairs = pairUp(loose.map((l) => l.body));
    },
    /** Dice that are outside of them are pushed in at the next step. */
    fit(now, newGlass) {
      edges = now;
      if (glass && newGlass) glass = newGlass;
      walls = over ? glass!.walls : edges;
    },
  };
}
