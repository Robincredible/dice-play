// The dice's physics: the shape of each die, which number is on which face, and the throw itself.
//
// A whole roll is worked out up front, in a few milliseconds, before anything is drawn. The
// result is a "recording" (where the die is at every 1/120 s, and when it hits the table), which
// table.ts then plays back. That keeps the picture and the sounds exactly in step, and a slow
// device drops pictures instead of changing the roll. No drawing or browser code in here, so the
// tests can run it too.
//
// Units: a D20's corners are 1 away from its middle. The table is the flat floor at y = 0,
// y points up and -z points away from the viewer.

/** A point or direction in space: x, y, z. */
export type Vec3 = [number, number, number];
/** A rotation as a quaternion: x, y, z, w (four numbers that turn things without the gaps angles have). */
export type Quat = [number, number, number, number];

/** a·b: how much two directions agree (1 = the same way, for unit lengths). */
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** a×b: a direction at a right angle to both. */
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a + b·s. */
const addScaled = (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
/** The same direction, with length 1. */
export const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Two rotations in one: first b, then a. */
export const mulQuat = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** A quaternion brought back to length 1 (tiny rounding errors add up otherwise). */
export const unitQuat = (q: Quat): Quat => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
/** Turns a point by a rotation. */
export function rotate(q: Quat, v: Vec3): Vec3 {
  const u: Vec3 = [q[0], q[1], q[2]];
  const t = cross(u, v);
  return addScaled(addScaled(v, t, 2 * q[3]), cross(u, t), 2);
}

// ---------------------------------------------------------------- the dice's shapes

/** The dice of a tabletop set by their number of sides; d100 is the ten-sided one with tens (00 to 90). */
export type DieType = 'd4' | 'd6' | 'd8' | 'd10' | 'd100' | 'd12' | 'd20';

/**
 * One result a die can have. `normal` is the direction (in the die's own space) that points straight
 * up when the die lies on this result: out of the face with the number, or for a D4, which lies with
 * a point up, to that point. `up` is where the number's top points.
 */
export interface Side { number: number; normal: Vec3; up: Vec3 }
/** One flat face, for drawing: its corners (counter-clockwise from outside), the way it faces, the number's top, and what is written on it (D4: three numbers, one at each corner). */
export interface Face { corners: Vec3[]; normal: Vec3; up: Vec3; numbers: { number: number; toward: Vec3 | null }[] }
/** The shape of one die. */
export interface Shape {
  type: DieType;
  corners: Vec3[];
  faces: Face[];
  sides: Side[];
  /** How far every face is from the middle, which is the die's height when it lies still. */
  rest: number;
  /** How hard it is to spin. */
  inertia: number;
  /** Every way to turn it so that it looks the same, apart from its numbers. */
  turns: Quat[];
}

/** The numbers next to each number on a real D20 (opposite sides always add up to 21). */
export const NEIGHBOURS: Record<number, [number, number, number]> = {
  1: [7, 13, 19], 2: [12, 18, 20], 3: [16, 17, 19], 4: [11, 14, 18], 5: [13, 15, 18],
  6: [9, 14, 16], 7: [1, 15, 17], 8: [10, 16, 20], 9: [6, 11, 19], 10: [8, 12, 17],
  11: [4, 9, 13], 12: [2, 10, 15], 13: [1, 5, 11], 14: [4, 6, 20], 15: [5, 7, 12],
  16: [3, 6, 8], 17: [3, 7, 10], 18: [2, 4, 5], 19: [1, 3, 9], 20: [2, 8, 14],
};

const GOLDEN = (1 + Math.sqrt(5)) / 2;
/** Every mix of plus and minus for a point, in each of the given orders of its coordinates. */
function spread(p: Vec3, orders: [number, number, number][] = [[0, 1, 2]]): Vec3[] {
  const out: Vec3[] = [];
  for (const o of orders) for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    const q: Vec3 = [p[0] * a, p[1] * b, p[2] * c];
    const v: Vec3 = [q[o[0]]!, q[o[1]]!, q[o[2]]!];
    if (!out.some((w) => Math.hypot(w[0] - v[0], w[1] - v[1], w[2] - v[2]) < 1e-9)) out.push(v);
  }
  return out;
}
/** The three ways to pass the coordinates around. */
const AROUND: [number, number, number][] = [[0, 1, 2], [2, 0, 1], [1, 2, 0]];

/** The corners of each die, about as big next to each other as in a real set (a D20's corners are 1 from its middle). */
function makeCorners(type: DieType): Vec3[] {
  /** Makes a list of points this far from the middle. */
  const sized = (points: Vec3[], size: number) => points.map((p) => unit(p)).map((p): Vec3 => [p[0] * size, p[1] * size, p[2] * size]);
  if (type === 'd4') return sized([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 1.12);
  if (type === 'd6') return sized(spread([1, 1, 1]), 1.08);
  if (type === 'd8') return sized(spread([1, 0, 0], AROUND), 1.08);
  if (type === 'd12') return sized([...spread([1, 1, 1]), ...spread([0, 1 / GOLDEN, GOLDEN], AROUND)], 0.93);
  if (type === 'd20') return sized([-1, 1].flatMap((a) => [-GOLDEN, GOLDEN].flatMap((b): Vec3[] => [[0, a, b], [a, b, 0], [b, 0, a]])), 1);
  // Ten kites: a point above, one below, and a zigzag of ten corners around (just high enough for the kites to be flat).
  const c = Math.cos(Math.PI / 5);
  const zig = (1 - c) / (1 + c);
  const ring = Array.from({ length: 10 }, (_, i): Vec3 => [Math.cos((i * Math.PI) / 5), i % 2 ? zig : -zig, Math.sin((i * Math.PI) / 5)]);
  return ([[0, 1, 0], [0, -1, 0], ...ring] as Vec3[]).map((p): Vec3 => [p[0], p[1], p[2]]);
}

/** Finds the flat faces between the corners: every three corners that have all others on one side of them are part of one. */
function findFaces(corners: Vec3[]): { corners: Vec3[]; normal: Vec3 }[] {
  const out: { corners: Vec3[]; normal: Vec3 }[] = [];
  const n = corners.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = j + 1; k < n; k++) {
    if (i === j || i === k) continue;
    const a = corners[i]!;
    const across = cross(addScaled(corners[j]!, a, -1), addScaled(corners[k]!, a, -1));
    if (Math.hypot(...across) < 1e-6) continue;
    let normal = unit(across);
    if (dot(normal, a) < 0) normal = [-normal[0], -normal[1], -normal[2]];
    const far = dot(normal, a);
    if (corners.some((c) => dot(normal, c) > far + 1e-6) || out.some((f) => dot(f.normal, normal) > 0.9999)) continue;
    const on = corners.filter((c) => dot(normal, c) > far - 1e-6);
    // In order around the face, counter-clockwise from outside, so the graphics chip knows the front.
    const x = unit(addScaled(on[0]!, normal, -far));
    const y = cross(normal, x);
    /** The corner's angle around the middle of the face (0 for the first one). */
    const angle = (c: Vec3) => (Math.atan2(dot(c, y), dot(c, x)) + 2 * Math.PI + 1e-9) % (2 * Math.PI);
    out.push({ normal, corners: on.sort((p, q) => angle(p) - angle(q)) });
  }
  return out;
}

/** All turns after which the corners are where corners were before. */
function findTurns(corners: Vec3[]): Quat[] {
  /** The rotation that takes a to a2 and b to b2 (two directions fix a rotation). */
  const between = (a: Vec3, b: Vec3, a2: Vec3, b2: Vec3): Quat => {
    const [n, n2] = [unit(cross(a, b)), unit(cross(a2, b2))];
    const first = turnTo(unit(a), unit(a2), n);
    return mulQuat(turnTo(rotate(first, n), n2, unit(a2)), first);
  };
  const a = corners[corners.length - 1]!;
  const b = corners.find((c) => Math.hypot(...cross(a, c)) > 0.1)!;
  const out: Quat[] = [];
  for (const a2 of corners) for (const b2 of corners) {
    if (Math.abs(dot(a, b) - dot(a2, b2)) > 1e-6 || Math.abs(dot(a, a) - dot(a2, a2)) > 1e-6 || Math.abs(dot(b, b) - dot(b2, b2)) > 1e-6) continue;
    if (Math.hypot(...cross(a2, b2)) < 0.1) continue;
    const q = between(a, b, a2, b2);
    const fits = corners.every((c) => { const r = rotate(q, c); return corners.some((d) => Math.hypot(r[0] - d[0], r[1] - d[1], r[2] - d[2]) < 1e-6); });
    if (fits) out.push(q);
  }
  return out;
}

/**
 * Gives a D20's faces their numbers, like a puzzle: start with 20 anywhere, and give each touching
 * face a number that belongs next to it, going back a step when it doesn't fit.
 */
function numberD20(faces: { corners: Vec3[] }[]): number[] {
  /** Whether two faces share an edge (two corners in common). */
  const touching = (f: number, g: number) => f !== g && faces[f]!.corners.filter((c) => faces[g]!.corners.includes(c)).length === 2;
  const numbers: number[] = new Array<number>(20).fill(0);
  /** Numbers every face still without one; false when the numbers so far can't work. */
  const fill = (): boolean => {
    const next = numbers.findIndex((n, f) => !n && numbers.some((m, g) => m && touching(f, g)));
    if (next < 0) return true;
    const around = numbers.filter((m, g) => m && touching(next, g));
    for (const n of NEIGHBOURS[around[0]!]!) {
      if (numbers.includes(n) || !around.every((m) => NEIGHBOURS[n]!.includes(m))) continue;
      numbers[next] = n;
      if (fill()) return true;
      numbers[next] = 0;
    }
    return false;
  };
  numbers[0] = 20;
  fill();
  return numbers;
}

/** Numbers for all other dice: opposite faces add up to one more than the number of sides (on a D10 to 9, its 0 counting as 0). */
function numberOthers(type: DieType, faces: { normal: Vec3 }[]): number[] {
  const numbers: number[] = new Array<number>(faces.length).fill(0);
  const ten = type === 'd10' || type === 'd100';
  // (A D10 has its odd numbers around one point, like real ones.)
  const order = ten ? [1, 7, 5, 9, 3] : Array.from({ length: faces.length / 2 }, (_, i) => (i % 2 ? i + 1 : faces.length - i));
  const half = ten
    ? faces.map((_, i) => i).filter((i) => faces[i]!.normal[1] > 0).sort((a, b) => Math.atan2(faces[a]!.normal[2], faces[a]!.normal[0]) - Math.atan2(faces[b]!.normal[2], faces[b]!.normal[0]))
    : null;
  for (const n of order) {
    const f = half ? half.shift()! : numbers.indexOf(0);
    numbers[f] = n;
    const opposite = faces.findIndex((g) => dot(g.normal, faces[f]!.normal) < -0.9999);
    numbers[opposite] = ten ? (9 - n) || 10 : faces.length + 1 - n;
  }
  return numbers;
}

/** Builds one die. */
function makeShape(type: DieType): Shape {
  const corners = makeCorners(type);
  const flat = findFaces(corners);
  const rest = dot(flat[0]!.normal, flat[0]!.corners[0]!);
  const turns = findTurns(corners);
  // (Solid dice of weight 1. The two D10s are not the same around every axis: about the middle of it.)
  const inertia = { d4: 0.167, d6: 0.259, d8: 0.233, d10: 0.25, d100: 0.25, d12: 0.268, d20: 0.2894 }[type];
  if (type === 'd4') {
    // The number at each corner is what counts when that corner points up. Every face shows the numbers of its three corners.
    const faces = flat.map((f): Face => ({ ...f, up: unit(addScaled(f.corners[0]!, f.normal, -rest)), numbers: f.corners.map((c) => ({ number: corners.indexOf(c) + 1, toward: unit(addScaled(c, f.normal, -rest)) })) }));
    // (`up` is away from the face in front, so that one face looks straight at the viewer.)
    const sides = corners.map((c, i): Side => {
      const normal = unit(c);
      const front = flat.find((f) => f.corners.includes(c))!.normal;
      const side = unit(addScaled(front, normal, -dot(front, normal)));
      return { number: i + 1, normal, up: [-side[0], -side[1], -side[2]] };
    });
    return { type, corners, faces, sides, rest, inertia, turns };
  }
  const numbers = type === 'd20' ? numberD20(flat) : numberOthers(type, flat);
  const faces = flat.map((f, i): Face => {
    // The number's top points to a corner, on a D6 to an edge, and on a D10 to the point of the kite.
    let top = f.corners[0]!;
    if (type === 'd6') top = addScaled(f.corners[0]!, f.corners[1]!, 1);
    if (type === 'd10' || type === 'd100') top = f.corners.find((c) => Math.abs(c[1]) > 0.9)!;
    const up = unit(addScaled(top, f.normal, -dot(top, f.normal)));
    return { ...f, up, numbers: [{ number: numbers[i]!, toward: null }] };
  });
  return { type, corners, faces, sides: faces.map((f) => ({ number: f.numbers[0]!.number, normal: f.normal, up: f.up })), rest, inertia, turns };
}

const made = new Map<DieType, Shape>();
/** The shape of a die (worked out the first time it's needed). */
export function shapeOf(type: DieType): Shape {
  let shape = made.get(type);
  if (!shape) made.set(type, shape = makeShape(type));
  return shape;
}

/**
 * The turn that shows a result to somebody looking at the die: its face straight at them (`toward` points
 * from the die to them), and the number upright (`up`: what is up for them). A D4's number is at a corner, so it
 * shows a face with that corner up.
 */
export function showSide(shape: Shape, number: number, toward: Vec3, up: Vec3): Quat {
  let { normal, up: top } = shape.sides.find((s) => s.number === number)!;
  if (shape.type === 'd4') {
    const face = shape.faces.find((f) => f.numbers.some((n) => n.number === number))!;
    normal = face.normal;
    top = face.numbers.find((n) => n.number === number)!.toward!;
  }
  const facing = turnTo(normal, toward, top);
  return mulQuat(turnTo(rotate(facing, top), up, toward), facing);
}

/** The result on top when the die is turned by q. */
export function topSide(shape: Shape, q: Quat): Side {
  return shape.sides.reduce((best, f) => (rotate(q, f.normal)[1] > rotate(q, best.normal)[1] ? f : best));
}

// ---------------------------------------------------------------- the throw

/** One hit on the table: when (seconds), how hard (0 to 1) and where (x). */
export interface Impact { t: number; force: number; x: number }
/** A finished roll: what came up, how long it took, where the die was all along, and its hits. */
export interface Roll {
  number: number;
  seconds: number;
  /** Where the die is at t seconds (it ends lying still at 0, 0; one thrown by hand, wherever it rolled). */
  at(t: number): { position: Vec3; rotation: Quat };
  impacts: Impact[];
  /** When it first touches the table. */
  touches: number;
}

const STEP = 1 / 240; // seconds per physics step
const KEEP = 2; // every 2nd step is kept in the recording (120 a second)
const GRAVITY = 42;
const BOUNCE = 0.42; // how much speed a hit gives back
const GRIP = 0.38; // friction with the table
const MAX_SECONDS = 5;

/** How a die leaves the hand: where it is, how fast it moves and spins, and how it's turned. */
export interface Launch { position: Vec3; velocity: Vec3; spin: Vec3; rotation: Quat }
/** An edge of the table, seen from above: the die's middle stays where x·nx + z·nz is at most `far`. */
export interface Wall { nx: number; nz: number; far: number }

/** A random rotation where every way up is equally likely, which is what makes the die fair. */
function randomRotation(random: () => number): Quat {
  const [a, b, c] = [random(), random() * 2 * Math.PI, random() * 2 * Math.PI];
  return [Math.sqrt(1 - a) * Math.sin(b), Math.sqrt(1 - a) * Math.cos(b), Math.sqrt(a) * Math.sin(c), Math.sqrt(a) * Math.cos(c)];
}

/** A throw by the app itself (a press on the button): the die comes flying in from behind the viewer. */
function launchFromBehind(random: () => number, speed: number): Launch {
  const heading = (random() - 0.5) * 1.2; // up to about 35 degrees left or right
  const go = speed * (0.92 + random() * 0.16);
  return {
    position: [0, 3.2 + random(), 0],
    velocity: [Math.sin(heading) * go, 1 + random() * 2, -Math.cos(heading) * go],
    rotation: randomRotation(random),
    // It tumbles forward the way it flies, with some random spin.
    spin: [-Math.cos(heading) * go * 0.7 + (random() - 0.5) * 8, (random() - 0.5) * 8, -Math.sin(heading) * go * 0.7 + (random() - 0.5) * 8],
  };
}

/**
 * Works out one throw: the die flies, bounces, tumbles and comes to rest.
 * Each step moves the die a little, then every corner that is in the table pushes back: up, so it
 * bounces, and against its sliding, so it starts to roll. With `walls` it also bounces off the
 * edges of the table and its places are the real ones; without, the whole path is moved so that it
 * ends in the middle. Null when it hasn't stopped in time.
 */
function throwOnce(shape: Shape, launch: Launch, walls?: Wall[]): Roll | null {
  const { corners: CORNERS, inertia: INERTIA } = shape;
  let { position: pos, velocity: vel, rotation: rot, spin } = launch;

  const path: { p: Vec3; q: Quat }[] = [];
  const impacts: Impact[] = [];
  let still = 0;
  let touches = 0;
  for (let i = 0; still < 24; i++) {
    if (i * STEP > MAX_SECONDS) return null;
    if (i % KEEP === 0) path.push({ p: pos, q: rot });
    vel = [vel[0], vel[1] - GRAVITY * STEP, vel[2]];

    // The corners touching the table, and how fast each should leave it (its bounce).
    const touching = CORNERS.map((c) => rotate(rot, c)).filter((r) => pos[1] + r[1] < 0.004).map((r) => {
      const down = addScaled(vel, cross(spin, r), 1)[1];
      return { r, leave: down < -1.2 ? -down * BOUNCE : 0, push: 0 };
    });
    if (touching.length) touches ||= i * STEP;
    let hit = 0;
    for (let round = 0; round < 6; round++) for (const c of touching) {
      // Up: enough push that the corner stops going down (or bounces), never pulling it down.
      const v = addScaled(vel, cross(spin, c.r), 1);
      const lever = cross(c.r, [0, 1, 0]);
      const push = Math.max(0, c.push + (c.leave - v[1]) / (1 + dot(lever, lever) / INERTIA));
      const more = push - c.push;
      c.push = push;
      hit += more;
      vel = [vel[0], vel[1] + more, vel[2]];
      spin = addScaled(spin, lever, more / INERTIA);
      // Sideways: friction slows the corner's sliding, by at most GRIP times the push up.
      const s = addScaled(vel, cross(spin, c.r), 1);
      const slide = Math.hypot(s[0], s[2]);
      if (slide < 1e-6) continue;
      const back: Vec3 = [-s[0] / slide, 0, -s[2] / slide];
      const turn = cross(c.r, back);
      const rub = Math.min(slide / (1 + dot(turn, turn) / INERTIA), (GRIP * c.push) / 2);
      vel = addScaled(vel, back, rub);
      spin = addScaled(spin, turn, rub / INERTIA);
    }
    if (hit > 1.1) impacts.push({ t: i * STEP, force: Math.min(1, hit / 16), x: pos[0] });

    // At an edge of the table it bounces back like off a wall, and its spin turns along. (A die let
    // go beyond the edge glides back in.)
    for (const w of walls || []) {
      const over = pos[0] * w.nx + pos[2] * w.nz - w.far;
      if (over <= 0) continue;
      const out = vel[0] * w.nx + vel[2] * w.nz;
      if (out > 0) {
        vel = [vel[0] - 1.55 * out * w.nx, vel[1], vel[2] - 1.55 * out * w.nz];
        spin = [vel[2] * 0.7, spin[1] * 0.6, -vel[0] * 0.7];
        if (out > 1.5) impacts.push({ t: i * STEP, force: Math.min(1, out / 20), x: pos[0] });
      }
      const back = Math.min(over, 14 * STEP);
      pos = [pos[0] - back * w.nx, pos[1], pos[2] - back * w.nz];
    }

    // Move and turn by this step's speed, then lift the die out of the table if it sank in.
    pos = addScaled(pos, vel, STEP);
    const [sx, sy, sz] = spin;
    const d = mulQuat([sx, sy, sz, 0], rot);
    rot = unitQuat([rot[0] + d[0] * STEP / 2, rot[1] + d[1] * STEP / 2, rot[2] + d[2] * STEP / 2, rot[3] + d[3] * STEP / 2]);
    const lowest = Math.min(...CORNERS.map((c) => pos[1] + rotate(rot, c)[1]));
    if (lowest < 0) pos = [pos[0], pos[1] - lowest, pos[2]];
    spin = [sx * 0.9992, sy * 0.997, sz * 0.9992];

    const quiet = Math.hypot(...vel) < 0.25 && Math.hypot(...spin) < 0.3 && rotate(rot, topSide(shape, rot).normal)[1] > 0.999;
    still = quiet ? still + 1 : 0;
  }

  // Lie perfectly flat at the end: the last tiny tilt is turned away over the last moments.
  const top = topSide(shape, rot);
  const n = rotate(rot, top.normal);
  const flat = mulQuat(unitQuat([-n[2], 0, n[0], 1 + n[1]]), rot);
  path.push({ p: [pos[0], shape.rest, pos[2]], q: flat });
  const last = path.length - 1;
  const EASE = 14;
  for (let k = Math.max(0, last - EASE); k < last; k++) path[k]!.q = blend(path[k]!.q, flat, 1 - (last - k) / EASE);

  // Without walls the whole path is moved so that it ends in the middle: that's how the die always stops in view.
  const end: Vec3 = walls ? [0, 0, 0] : path[last]!.p;
  const rate = 1 / (STEP * KEEP);
  return {
    number: top.number,
    seconds: last / rate,
    touches,
    impacts: impacts.map((h) => ({ ...h, x: h.x - end[0] })),
    /** Reads the recording, blending between the two nearest moments. */
    at(t) {
      const f = Math.max(0, Math.min(last, t * rate));
      const [a, b] = [path[Math.floor(f)]!, path[Math.ceil(f)]!];
      const m = f - Math.floor(f);
      const p = addScaled(a.p, addScaled(b.p, a.p, -1), m);
      return { position: [p[0] - end[0], p[1], p[2] - end[2]], rotation: blend(a.q, b.q, m) };
    },
  };
}

/** A rotation part of the way from a (m = 0) to b (m = 1). */
export function blend(a: Quat, b: Quat, m: number): Quat {
  // (q and -q are the same rotation: take the one on a's side, or it would go the long way round.)
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -m : m;
  return unitQuat([a[0] * (1 - m) + b[0] * s, a[1] * (1 - m) + b[1] * s, a[2] * (1 - m) + b[2] * s, a[3] * (1 - m) + b[3] * s]);
}

/** The shortest turn from direction a to direction b (`axis`: what to turn around when they are opposite). */
function turnTo(a: Vec3, b: Vec3, axis: Vec3): Quat {
  const c = cross(a, b);
  return dot(a, b) < -0.9999 ? [...axis, 0] : unitQuat([c[0], c[1], c[2], 1 + dot(a, b)]);
}

/**
 * The turn after which the die looks the same but has side `a` where side `b` was. Where there are
 * several, the one that has the number's top pointing away from the viewer the most, for a die that
 * lies turned by `end`.
 */
function swapSides(shape: Shape, a: Side, b: Side, end: Quat): Quat {
  let best: Quat = [0, 0, 0, 1];
  let away = 2;
  for (const q of shape.turns) {
    if (dot(rotate(q, a.normal), b.normal) < 0.999) continue;
    const z = rotate(end, rotate(q, a.up))[2];
    if (z < away) { away = z; best = q; }
  }
  return best;
}

/** How many throws are tried for a number that isn't crooked (a D10 can't be helped by swapping, so it takes the best of these). */
const TRIES = 16;

/**
 * Rolls a die. `speed` is how fast it comes in (faster = from further away).
 *
 * Whatever lands on top is the result. Only with `wanted` is that decided beforehand (for the dice that
 * lie ready when the page opens): the numbers are then swapped around on the die so that the wanted
 * one ends up on top, which works because every side has the same shape.
 *
 * The same trick turns the number that came up so it isn't upside down for the viewer. Throws
 * where it would still be too crooked are thrown again. That stays fair: which way a number
 * points has nothing to do with which number it is.
 */
export function rollDie(type: DieType, speed = 15, random: () => number = Math.random, wanted?: number): Roll {
  const shape = shapeOf(type);
  let best: Roll | null = null;
  let crooked = 2;
  for (let i = 0; i < TRIES * 3; i++) {
    if (best && i >= TRIES) break;
    const thrown = throwOnce(shape, launchFromBehind(random, speed));
    if (!thrown) continue;
    const end = thrown.at(thrown.seconds).rotation;
    const top = topSide(shape, end);
    const side = shape.sides.find((f) => f.number === (wanted ?? top.number)) || top;
    const swap = swapSides(shape, side, top, end);
    const z = rotate(mulQuat(end, swap), side.up)[2];
    if (z > crooked) continue;
    crooked = z;
    best = {
      ...thrown,
      number: side.number,
      /** The throw as it was, with the numbers swapped around. */
      at(t) { const p = thrown.at(t); return { position: p.position, rotation: mulQuat(p.rotation, swap) }; },
    };
    if (z < -0.8) break;
  }
  if (!best) throw new Error('The die never stopped rolling');
  return best;
}

/** The fastest a hand can throw. */
const MAX_HAND = 30;

/**
 * Rolls a die that was in somebody's hand: from where they let go, the way they swung it (hardly
 * moving = it just drops), between the edges of the table.
 *
 * Every number is as likely as any other, however the die was held or put down: the number is drawn
 * first. The hand's throw is worked out, and then, before the die first touches the table, it tumbles
 * a little extra so that the drawn number is where the top will be. (That extra tumble ends with every
 * side exactly where another side was, so the rest of the throw stays right.) The same goes for the
 * number not being too crooked, as in rollDie, and for `free`: it says whether a die may lie at a
 * place, so that several dice thrown together don't end up on each other.
 */
export function rollFromHand(type: DieType, hand: { position: Vec3; velocity: Vec3; rotation: Quat }, walls: Wall[], random: () => number = Math.random, free: (place: Vec3) => boolean = () => true): Roll {
  const shape = shapeOf(type);
  const fast = Math.hypot(hand.velocity[0], hand.velocity[2]);
  const k = fast > MAX_HAND ? MAX_HAND / fast : 1;
  const [vx, vz] = [hand.velocity[0] * k, hand.velocity[2] * k];
  const side = shape.sides[Math.min(shape.sides.length - 1, Math.floor(random() * shape.sides.length))]!;
  // (A drop spins little, so the die stays close to where it was let go.)
  const wild = Math.min(24, 7 + fast * 1.4);
  /** The random part of the spin: any way round. */
  const twist = () => (random() - 0.5) * wild;
  let best: Roll | null = null;
  let badness = 9;
  for (let i = 0; i < TRIES * 3; i++) {
    if (best && i >= TRIES && badness < 2) break;
    const thrown = throwOnce(shape, {
      position: hand.position,
      velocity: [vx, 3 + random() * 1.5, vz],
      spin: [vz * 0.7 + twist(), twist(), -vx * 0.7 + twist()],
      rotation: hand.rotation,
    }, walls);
    if (!thrown) continue;
    const { position: place, rotation: end } = thrown.at(thrown.seconds);
    const swap = swapSides(shape, side, topSide(shape, end), end);
    // Lying on another die is worse than any crooked number.
    const bad = rotate(mulQuat(end, swap), side.up)[2] + (free(place) ? 0 : 4);
    if (bad > badness) continue;
    badness = bad;
    const air = thrown.touches || 0.1;
    best = {
      ...thrown,
      number: side.number,
      /** The throw with the extra tumble, which starts and ends softly. */
      at(t) {
        const p = thrown.at(t);
        const m = Math.max(0, Math.min(1, t / air));
        return { position: p.position, rotation: mulQuat(p.rotation, blend([0, 0, 0, 1], swap, m * m * (3 - 2 * m))) };
      },
    };
    if (bad < -0.8) break;
  }
  // (Never seen to happen: a normal throw then, so there is always a result.)
  return best || rollDie(type, 15, random);
}
