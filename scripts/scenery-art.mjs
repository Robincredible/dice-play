// The seven sceneries, each drawn by its own function with the tools of scenery-kit.mjs. They are seen
// from above, like the maps people play tabletop games on (Table is just the wood), and all of it is made up here: no picture is
// loaded. Every scenery draws itself wide (for computers) or tall (for phones). The middle stays calm in
// all of them, because the dice lie there.
import { along, begin, blend, blob, box, bush, c, cloud, edges, fade, fill, fire, glow, grown, H, hatch, ink, inside, leaf, line, mix, moved, noise, patches, pick, pixels, planks, R, rock, rr, shadow, slab, smooth, straight, tree, vary, W, wash, wedge } from './scenery-kit.mjs';

/** Whether the picture is taller than wide. */
const tall = () => H > W;
/** A place on the picture, from 0 to 1: one for a wide picture, another for a tall one. */
const place = (wide, high) => { const [x, y] = tall() ? high : wide; return [x * W, y * H]; };
/** How far it is between two points. */
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** How far a point is from a line of points. */
const farFrom = (p, pts) => Math.min(...pts.map((q) => apart(p, q)));
/** Places all around the picture, near its edge. `step`: how far from each other, `deep`: how far in at most. */
function around(step, deep) {
  const out = [];
  for (let x = 0; x <= W; x += step) out.push([x + rr(-20, 20), rr(-10, deep)], [x + rr(-20, 20), H - rr(-10, deep)]);
  for (let y = step; y < H; y += step) out.push([rr(-10, deep), y + rr(-20, 20)], [W - rr(-10, deep), y + rr(-20, 20)]);
  return out;
}

// ---------------------------------------------------------------- Map

const SEPIA = '#3b2414';

/** A mountain in pen: a peak with a shaded right side. */
function peak(x, y, s) {
  const [l, t, r] = [[x - s * rr(0.75, 0.95), y], [x + rr(-0.1, 0.1) * s, y - s * rr(1, 1.35)], [x + s * rr(0.75, 0.95), y]];
  const ridge = [[t[0], t[1]], [t[0] + s * 0.12, y - s * 0.7], [t[0] - s * 0.04, y - s * 0.4], [t[0] + s * 0.14, y - s * 0.08]];
  fill(straight([l, t, r]), '#dcb777');
  inside(straight([...ridge, r]), () => { fill(straight([...ridge, r]), fade(SEPIA, 0.2)); hatch(x + s * 0.4, y - s * 0.4, s, { turn: 1.05, gap: 4.5, colour: fade(SEPIA, 0.75), width: 1.4, long: 1 }); });
  ink([l, [mix(l[0], t[0], 0.5) - 2, mix(l[1], t[1], 0.5) + 3], t, [mix(t[0], r[0], 0.5) + 3, mix(t[1], r[1], 0.5) - 2], r], { width: 3, colour: SEPIA, closed: false });
  ink(ridge, { width: 2, colour: SEPIA, closed: false });
}

/** A little round tree in pen. */
function mapTree(x, y, s) {
  ink([[x, y], [x, y - s * 0.6]], { width: 2.4, colour: SEPIA, closed: false });
  const crown = blob(x, y - s, s * 0.52, s * 0.6, 0.12, 9);
  fill(smooth(crown), '#cfae6d');
  inside(smooth(crown), () => hatch(x + s * 0.25, y - s * 0.85, s * 0.45, { gap: 3.5, colour: fade(SEPIA, 0.7), width: 1.2, long: 1 }));
  ink(crown, { width: 2.2, colour: SEPIA });
}

/** A small castle in pen. */
function castle(x, y, s) {
  for (const [dx, w, h] of [[-0.7, 0.4, 1], [0.7, 0.4, 1], [0, 0.62, 1.5]]) {
    const [a, b] = [x + (dx - w / 2) * s, x + (dx + w / 2) * s];
    const body = [[a, y], [a, y - h * s], [b, y - h * s], [b, y]];
    fill(straight(body), '#e0bd80');
    inside(straight(body), () => hatch(b - s * 0.05, y - h * s * 0.5, s * 0.6, { turn: 1.57, gap: 4, colour: fade(SEPIA, 0.6), width: 1.2, long: 0.8 }));
    ink(body, { width: 2.4, colour: SEPIA, corners: true });
    const roof = [[a - 3, y - h * s], [(a + b) / 2, y - (h + 0.62) * s], [b + 3, y - h * s]];
    fill(straight(roof), '#8a3b22');
    ink(roof, { width: 2.4, colour: SEPIA, corners: true });
  }
  fill(smooth([[x - s * 0.12, y], [x - s * 0.13, y - s * 0.4], [x + s * 0.13, y - s * 0.4], [x + s * 0.12, y]]), SEPIA);
}

/** Writing on the map, spaced out, on a gentle arc when `bend` isn't 0. */
function label(text, x, y, size, { bend = 0, turn = 0, colour = SEPIA, wide = 0.08, font = 'IM Fell English SC' } = {}) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.font = `${size}px "${font}"`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const letters = [...text];
  const widths = letters.map((l) => c.measureText(l).width + size * wide);
  const all = widths.reduce((a, b) => a + b, 0);
  let at = -all / 2;
  letters.forEach((l, i) => {
    const mid = at + widths[i] / 2;
    c.save();
    c.translate(mid, bend * ((mid / all) ** 2) * 4);
    c.rotate(Math.atan(bend * 8 * mid / all / all));
    c.strokeStyle = 'rgba(224,190,130,.75)'; c.lineWidth = size * 0.22; c.lineJoin = 'round'; c.strokeText(l, 0, 0);
    c.fillStyle = colour; c.fillText(l, 0, 0);
    c.restore();
    at += widths[i];
  });
  c.restore();
}

/** A compass rose with sixteen points. */
function compass(x, y, r) {
  for (const q of [0.56, 0.6, 0.97, 1.02]) ink(blob(x, y, r * q, r * q, 0, 40), { width: 2.4, colour: SEPIA, shake: 0.3 });
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    line(straight([[x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97], [x + Math.cos(a) * r * (i % 4 ? 0.92 : 0.86), y + Math.sin(a) * r * (i % 4 ? 0.92 : 0.86)]], false), SEPIA, 1.4);
  }
  for (const [turn, long, wide] of [[Math.PI / 8, 0.6, 0.12], [Math.PI / 4, 0.84, 0.17], [0, 1.28, 0.2]]) {
    for (let i = 0; i < (turn === Math.PI / 8 ? 8 : 4); i++) {
      const a = turn + i * (turn === Math.PI / 8 ? Math.PI / 4 : Math.PI / 2);
      const tip = [x + Math.cos(a) * r * long, y + Math.sin(a) * r * long];
      for (const side of [-1, 1]) {
        const b = [x + Math.cos(a + side * Math.PI / 4) * r * wide, y + Math.sin(a + side * Math.PI / 4) * r * wide];
        fill(straight([[x, y], b, tip]), side > 0 ? '#7a2f1c' : '#e6c68c');
        ink([[x, y], b, tip], { width: 2, colour: SEPIA, corners: true, shake: 0.2 });
      }
    }
  }
  fill(smooth(blob(x, y, r * 0.09, r * 0.09, 0, 12)), '#e6c68c');
  ink(blob(x, y, r * 0.09, r * 0.09, 0, 12), { width: 2.4, colour: SEPIA });
  label('N', x, y - r * 1.47, r * 0.32);
}

/** A sea serpent: a head and humps that come out of the waves, each smaller than the one before. */
function serpent(x, y, s) {
  for (let i = 3; i >= 0; i--) {
    const [mx, w] = [x + s * (0.75 + i * 0.82 - i * i * 0.05), s * (0.42 - i * 0.055)];
    const h = s * (0.78 - i * 0.14);
    /** The arch at some distance from its middle line. */
    const arch = (q) => Array.from({ length: 11 }, (_, k) => { const a = Math.PI + (k / 10) * Math.PI; return [mx + Math.cos(a) * w * q, y + Math.sin(a) * h * q]; });
    const body = [...arch(1), ...arch(0.45).reverse()];
    fill(straight(body), '#c79f5f');
    inside(straight(body), () => { for (let k = 1; k < 12; k++) { const a = Math.PI + (k / 12) * Math.PI; ink([[mx + Math.cos(a) * w * 0.45, y + Math.sin(a) * h * 0.45], [mx + Math.cos(a + 0.12) * w, y + Math.sin(a + 0.12) * h]], { width: 1.7, colour: SEPIA, closed: false }); } });
    ink(arch(1), { width: 3, colour: SEPIA, closed: false });
    ink(arch(0.45), { width: 2.4, colour: SEPIA, closed: false });
    for (let k = 2; k < 9; k += 1.4) { const a = Math.PI + (k / 10) * Math.PI; const [px, py] = [mx + Math.cos(a) * w, y + Math.sin(a) * h]; const fin = [[px - s * 0.05, py], [px + s * 0.03, py - s * 0.13], [px + s * 0.06, py]]; fill(straight(fin), '#7a2f1c'); ink(fin, { width: 1.6, colour: SEPIA, corners: true }); }
  }
  // The neck and head, looking left.
  const neck = [[0.12, 0], [0.1, -0.55], [-0.02, -0.95], [-0.24, -1.12], [-0.62, -1.06], [-0.86, -0.92], [-0.84, -0.84], [-0.5, -0.86], [-0.76, -0.74], [-0.7, -0.68], [-0.36, -0.72], [-0.24, -0.5], [-0.26, 0]].map(([a, b]) => [x + a * s, y + b * s]);
  fill(straight(along(neck, 5)), '#c79f5f');
  inside(straight(along(neck, 5)), () => { for (let k = 0; k < 9; k++) ink([[x - s * 0.3, y - k * s * 0.09], [x + s * 0.14, y - k * s * 0.09 - s * 0.05]], { width: 1.7, colour: SEPIA, closed: false }); });
  ink(neck, { width: 3, colour: SEPIA });
  fill(smooth(blob(x - s * 0.38, y - s * 0.98, s * 0.045, s * 0.045, 0, 8)), SEPIA);
  for (const k of [0, 1]) ink([[x - s * (0.16 - k * 0.1), y - s * (1.08 - k * 0.1)], [x + s * 0.02 + k * s * 0.08, y - s * (1.3 - k * 0.12)], [x + s * 0.2 + k * s * 0.08, y - s * (1.34 - k * 0.12)]], { width: 4, colour: SEPIA, closed: false });
  for (let i = -1; i < 9; i++) wave(x + i * s * 0.42, y + rr(2, 12), s * 0.2);
}

/** A little wave. */
const wave = (x, y, s) => ink([[x - s, y], [x - s * 0.5, y - s * 0.4], [x, y], [x + s * 0.5, y - s * 0.4], [x + s, y]], { width: 2.2, colour: fade(SEPIA, 0.75), closed: false });

/** A sailing ship. */
function ship(x, y, s) {
  const hull = [[-1, -0.3], [-0.72, 0.16], [0.6, 0.2], [1.02, -0.42], [0.62, -0.16], [-0.6, -0.12]].map(([a, b]) => [x + a * s, y + b * s]);
  for (const [dx, h, w] of [[-0.42, 1.2, 0.4], [0.2, 1.55, 0.5]]) {
    ink([[x + dx * s, y - s * 0.1], [x + dx * s, y - h * s]], { width: 3.4, colour: SEPIA, closed: false });
    for (const [a, b, m] of [[0.28, 0.72, 1], [0.78, 1, 0.7]]) {
      const [t, u] = [y - b * h * s, y - a * h * s];
      const sail = [[x + (dx - w * m) * s, u], [x + (dx - w * m * 0.55) * s, (t + u) / 2], [x + (dx - w * m * 0.8) * s, t], [x + (dx + w * m * 0.7) * s, t], [x + (dx + w * m * 1.12) * s, (t + u) / 2], [x + (dx + w * m * 0.85) * s, u]];
      fill(smooth(sail), '#ead0a0');
      inside(smooth(sail), () => hatch(x + (dx + w * 0.5) * s, (t + u) / 2, s * 0.34, { turn: 1.4, gap: 5, colour: fade(SEPIA, 0.5), width: 1.3 }));
      ink(sail, { width: 2.4, colour: SEPIA });
    }
    ink([[x + dx * s, y - h * s], [x + (dx + 0.2) * s, y - (h + 0.06) * s], [x + (dx + 0.36) * s, y - h * s]], { width: 5, colour: '#7a2f1c', closed: false });
  }
  fill(straight(hull), '#a87641');
  inside(straight(hull), () => { for (const k of [0, 0.1, 0.2]) ink([[x - s, y - s * (0.12 - k)], [x + s, y - s * (0.16 - k)]], { width: 1.8, colour: SEPIA, closed: false }); });
  ink(hull, { width: 3, colour: SEPIA, corners: true });
  for (let i = -2; i < 3; i++) wave(x + i * s * 0.5, y + s * 0.3 + rr(-3, 3), s * 0.2);
}

/** A corner of the frame: scrolls with leaves. `sx`, `sy`: which way is inwards. */
function corner(x, y, s, sx, sy) {
  c.save();
  c.translate(x, y);
  c.scale(sx, sy);
  for (const flip of [false, true]) {
    c.save();
    if (flip) c.transform(0, 1, 1, 0, 0, 0);
    /** A spiral that starts on a line and rolls up. */
    const scroll = (px, py, r, from, way) => Array.from({ length: 26 }, (_, i) => { const m = i / 25; const a = from + way * m * 7.6; return [px + Math.cos(a) * r * (1 - m * 0.88), py + Math.sin(a) * r * (1 - m * 0.88)]; });
    ink([[s * 0.1, s * 0.1], [s * 0.45, s * 0.12], ...scroll(s * 0.72, s * 0.3, s * 0.2, -1.8, 1)], { width: 5, colour: SEPIA, closed: false });
    ink([[s * 0.4, s * 0.11], [s * 0.9, s * 0.05], ...scroll(s * 1.22, s * 0.16, s * 0.11, -1.8, 1)], { width: 4, colour: SEPIA, closed: false });
    for (const [a, b, long, turn] of [[0.5, 0.14, 0.24, 1.1], [0.36, 0.13, 0.2, 0.7], [0.95, 0.07, 0.17, 0.9], [0.84, 0.06, 0.15, 1.5]]) leaf(a * s, b * s, long * s, turn, '#a8793f', SEPIA, 0.3);
    c.restore();
  }
  c.restore();
}

/** An old sea chart of made-up islands. */
export function map() {
  c.fillStyle = '#d9b478';
  c.fillRect(0, 0, W, H);
  patches('#f0d7a0', { size: 520, from: 0.4, to: 0.7, seed: 3 });
  patches('#a9743a', { size: 420, from: 0.5, to: 0.8, alpha: 0.32, seed: 21 });
  patches('#7d4a20', { size: 90, from: 0.6, to: 0.8, alpha: 0.3, seed: 31 });
  // The paper's fibres and the folds.
  for (let i = 0; i < 1500; i++) { const [x, y, a] = [rr(0, W), rr(0, H), rr(-0.3, 0.3)]; const l = rr(8, 40); line(straight([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], false), fade(R() < 0.5 ? '#6b431f' : '#fff0c8', rr(0.05, 0.14)), 1); }

  // The places with a name, and the dotted way between the castles that ends at a cross.
  const names = tall()
    ? [['Embermoor', 0.42, 0.36, 40], ['Saltwick', 0.6, 0.2, 27], ['Greyfen', 0.32, 0.665, 29], ['The Hollow Downs', 0.54, 0.52, 27]]
    : [['Embermoor', 0.47, 0.36, 52], ['Saltwick', 0.73, 0.3, 30], ['Greyfen', 0.25, 0.64, 32], ['The Hollow Downs', 0.55, 0.65, 30], ['Wyrmrest', 0.22, 0.29, 28]];
  const way = tall() ? [[0.6, 0.222], [0.52, 0.27], [0.62, 0.36], [0.6, 0.45], [0.36, 0.55], [0.3, 0.6], [0.42, 0.7], [0.58, 0.69]] : [[0.7, 0.33], [0.62, 0.42], [0.5, 0.46], [0.38, 0.48], [0.3, 0.56], [0.34, 0.7], [0.45, 0.75]];
  const inland = [...names.map(([, u, v]) => [u * W, v * H]), ...way.map(([u, v]) => [u * W, v * H])];
  // Open sea is kept for the compass, the ship and the serpent.
  const open = (tall() ? [[0.75, 0.86, 230], [0.86, 0.1, 190], [0.3, 0.92, 260]] : [[0.88, 0.76, 330], [0.9, 0.14, 300], [0.13, 0.86, 330], [0.3, 0.93, 240]]).map(([u, v, d]) => [u * W, v * H, d]);

  // The land: where a hilly noise is high enough, but always sea around it.
  const s = 0.0021;
  /** How high the ground is at a place (above 0 it is land). */
  const height = (x, y) => {
    const [u, v] = [(x / W - 0.5) * 2, (y / H - 0.5) * 2];
    const rim = Math.max(Math.abs(u) ** 3.2, Math.abs(v) ** 3.2);
    const away = Math.max(0, ...open.map(([a, b, d]) => 1 - Math.hypot(x - a, y - b) / d));
    const here = Math.max(0, ...inland.map(([a, b]) => 1 - Math.hypot(x - a, (y - b) * 1.2) / (tall() ? 170 : 260)));
    return cloud(x * s + 4.2, y * s + 1.7, 52, 6) - 0.42 - rim * 0.42 - away * 0.55 + here * 0.3;
  };
  const step = 5;
  // Every bit of coast, as short lines between the grid's points (this is called marching squares).
  /** The coast at some height, as one path. */
  const coast = (level) => {
    const p = new Path2D();
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
      const v = [height(x, y), height(x + step, y), height(x + step, y + step), height(x, y + step)].map((h) => h - level);
      const cut = [];
      const at = [[x, y], [x + step, y], [x + step, y + step], [x, y + step]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (v[i] > 0 !== v[j] > 0) { const m = v[i] / (v[i] - v[j]); cut.push([mix(at[i][0], at[j][0], m), mix(at[i][1], at[j][1], m)]); } }
      for (let i = 0; i + 1 < cut.length; i += 2) { p.moveTo(...cut[i]); p.lineTo(...cut[i + 1]); }
    }
    return p;
  };
  /** Fills all land above some height. */
  const land = (level, colour) => { c.fillStyle = colour; for (let y = 0; y < H; y += 3) { let from = -1; for (let x = 0; x <= W + 3; x += 3) { const on = x <= W && height(x, y) > level; if (on && from < 0) from = x; if (!on && from >= 0) { c.fillRect(from, y, x - from, 3.2); from = -1; } } } };
  land(-0.05, 'rgba(122,78,34,.14)');
  land(-0.025, 'rgba(122,78,34,.14)');
  land(0, 'rgba(245,222,170,.62)');
  line(coast(-0.05), fade(SEPIA, 0.3), 1.4);
  line(coast(-0.034), fade(SEPIA, 0.45), 1.6);
  line(coast(-0.018), fade(SEPIA, 0.6), 1.8);
  line(coast(0), SEPIA, 4);

  // Mountains along ridges, woods, and castles, from the back to the front so nearer ones cover others.
  const things = [];
  const taken = [];
  /** Whether a place is well inside the land and clear of what is there. */
  const free = (x, y, room, deep = 0.035) => x > 90 && y > 100 && x < W - 90 && y < H - 90 && height(x, y) > deep && height(x - 30, y) > 0.01 && height(x + 30, y) > 0.01 && taken.every((t) => Math.hypot(t[0] - x, (t[1] - y) * 1.5) > Math.max(room, t[2]));
  for (const [t, x, y, size] of names) for (let k = -3; k <= 3; k++) taken.push([x * W + k * size * t.length * 0.09, y * H, size * 1.5]);
  for (const [x, y] of names.slice(0, 3).map(([, a, b, z]) => [a * W, b * H - z * 0.9])) { taken.push([x, y - 20, 60]); things.push([y, () => castle(x, y, tall() ? 22 : 27)]); }
  for (let i = 0; i < 9000; i++) {
    const [x, y] = [rr(0, W), rr(0, H)];
    const ridge = Math.abs(noise(x * 0.0042, y * 0.0042, 71) - 0.5);
    if (ridge < 0.06 && free(x, y, 36, 0.045)) { taken.push([x, y, 34]); const z = rr(22, 34); things.push([y, () => peak(x, y, z)]); }
    else if (noise(x * 0.005, y * 0.005, 81) > 0.7 && free(x, y, 22)) { taken.push([x, y, 21]); const z = rr(17, 23); things.push([y, () => mapTree(x, y, z)]); }
  }
  things.sort((a, b) => a[0] - b[0]).forEach(([, draw]) => draw());
  along(way.map(([x, y]) => [x * W, y * H]), 17).forEach((p, i, all) => { const q = all[i + 1]; if (q && i % 2 === 0) ink([p, [mix(p[0], q[0], 0.5), mix(p[1], q[1], 0.5)], q], { width: 9, colour: '#8c2f1b', closed: false }); });
  const [ex, ey] = [way.at(-1)[0] * W, way.at(-1)[1] * H];
  for (const k of [-1, 1]) ink([[ex - 17, ey - 17 * k], [ex, ey], [ex + 17, ey + 17 * k]], { width: 10, colour: '#8c2f1b', closed: false });
  for (const [t, x, y, size] of names) label(t, x * W, y * H + size * 0.1, size, { bend: -size * 0.2 });

  // The sea: waves, a serpent, a ship, the compass with its lines.
  const [cx, cy] = place([0.88, 0.76], [0.75, 0.86]);
  const r = tall() ? 105 : 150;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI; line(straight([[cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35], [cx + Math.cos(a) * 3000, cy + Math.sin(a) * 3000]], false), 'rgba(122,47,28,.2)', 1.6); }
  compass(cx, cy, r);
  serpent(...place([0.07, 0.89], [0.17, 0.925]), tall() ? 62 : 84);
  ship(...place([0.9, 0.17], [0.83, 0.12]), tall() ? 50 : 72);
  for (let i = 0; i < 260; i++) { const [x, y] = [rr(70, W - 70), rr(70, H - 70)]; if (height(x, y) < -0.12 && apart([x, y], [cx, cy]) > r * 1.8) wave(x, y, rr(8, 14)); }
  label('The Sea of Lost Dice', ...place([0.3, 0.925], [0.36, 0.055]), tall() ? 30 : 42, { bend: tall() ? 0 : 16, colour: '#7a2f1c', wide: 0.14 });

  // The frame, stains, and edges that have seen a fire.
  for (const [d, w] of [[30, 7], [42, 2.4], [58, 2.4]]) ink([[d, d], [W - d, d], [W - d, H - d], [d, H - d]], { width: w, colour: SEPIA, corners: true, shake: 0.4 });
  for (const [x, y, a, b] of [[58, 58, 1, 1], [W - 58, 58, -1, 1], [58, H - 58, 1, -1], [W - 58, H - 58, -1, -1]]) corner(x, y, tall() ? 76 : 100, a, b);
  const [mx, my] = place([0.64, 0.86], [0.2, 0.8]);
  for (let i = 0; i < 3; i++) ink(blob(mx, my, 86 - i * 3, 84 - i * 3, 0.015, 26), { width: 7 - i * 2, colour: 'rgba(110,58,20,.22)', gaps: 0.2 });
  patches('#6b3a16', { size: 300, from: 0.5, to: 0.85, alpha: 0.3, seed: 99, how: 'multiply' });
  edges('#7a4418', 0.85, 0.45);
  wash('#e6b878', 0.12);
}

// ---------------------------------------------------------------- Forest

/** A small flower with a yellow middle. */
function flower(x, y, r, colour = '#fff8ec') {
  const o = rr(0, 6);
  for (let i = 0; i < 5; i++) leaf(x, y, r, o + i * 1.257, colour, '#23302c', 0.42);
  fill(smooth(blob(x, y, r * 0.22, r * 0.22, 0, 8)), '#f2b63c');
}
/** A fallen leaf with three points. */
function fallen(x, y, r, colour) {
  const o = rr(0, 6.3);
  for (const [a, l] of [[-0.85, 0.8], [0.85, 0.8], [0, 1]]) leaf(x, y, r * l, o + a, colour, '#3a1420', 0.3);
}
/** Blades of grass. */
function blades(x, y, s, colour) {
  for (let i = -2; i <= 2; i++) ink([[x + i * s * 0.16, y], [x + i * s * 0.24, y - s * 0.5], [x + i * s * 0.42, y - s * rr(0.7, 1.1)]], { width: 3.4, colour, closed: false });
}
/** A mushroom from above. */
function mushroom(x, y, r) {
  const cap = blob(x, y, r, r * 0.92, 0.06, 12);
  shadow(cap, r * 0.35, r * 0.5);
  fill(smooth(cap), '#d8452f');
  inside(smooth(cap), () => {
    fill(smooth(moved(cap, -r * 0.3, -r * 0.35)), 'rgba(255,190,140,.35)');
    for (let i = 0; i < 6; i++) fill(smooth(blob(x + rr(-0.7, 0.7) * r, y + rr(-0.7, 0.7) * r, r * rr(0.1, 0.2), r * rr(0.1, 0.18), 0.1, 8)), '#fff3e2');
  });
  ink(cap, { width: 3.2, colour: '#2a1018' });
}

/** A glade with a stream, big trees around it and sunlight in the middle. */
export function forest() {
  c.fillStyle = '#48a058';
  c.fillRect(0, 0, W, H);
  patches('#2b7d54', { size: 330, from: 0.47, to: 0.54, alpha: 0.75, seed: 5 });
  patches('#79c25c', { size: 260, from: 0.54, to: 0.59, alpha: 0.65, seed: 14 });
  patches('#1f6a52', { size: 60, from: 0.55, to: 0.66, alpha: 0.35, seed: 24 });
  // Bare ground, with pen strokes on it.
  const bare = (tall() ? [[0.2, 0.3, 190], [0.75, 0.42, 170], [0.25, 0.75, 210], [0.7, 0.8, 200]] : [[0.13, 0.72, 270], [0.62, 0.12, 220], [0.83, 0.62, 300], [0.42, 0.9, 230]]);
  for (const [u, v, r] of bare) {
    const pts = blob(u * W, v * H, r, r * 0.62, 0.3, 18, rr(-0.4, 0.4));
    fill(smooth(grown(pts, 1.07)), 'rgba(40,84,50,.5)');
    fill(smooth(pts), '#7d6048');
    inside(smooth(pts), () => {
      fill(smooth(moved(grown(pts, 0.8), -r * 0.1, -r * 0.08)), 'rgba(176,138,98,.4)');
      for (let i = 0; i < 9; i++) hatch(u * W + rr(-r, r), v * H + rr(-r, r) * 0.6, rr(50, 100), { turn: -0.35, gap: 9, colour: 'rgba(48,28,24,.4)', width: 2 });
    });
    for (const p of along(pts, 34, true)) if (R() < 0.55) blades(p[0], p[1] + 6, rr(14, 24), pick(['#2f8a50', '#5fb457', '#1f6a4c']));
  }
  // The stream: a brown bank, dark water at the sides, light water in the middle.
  const flow = along((tall() ? [[0.86, -0.05], [0.8, 0.08], [0.6, 0.14], [0.62, 0.24], [0.4, 0.3], [0.2, 0.36], [0.1, 0.46], [-0.08, 0.5]] : [[0.3, -0.06], [0.33, 0.1], [0.24, 0.24], [0.26, 0.4], [0.16, 0.54], [0.12, 0.72], [0.2, 0.86], [0.17, 1.08]]).map(([x, y]) => [x * W, y * H]), 16);
  /** The stream's shape at some width. */
  const water = (w) => {
    const [l, r] = [[], []];
    flow.forEach((p, i) => {
      const [a, b] = [flow[Math.max(0, i - 1)], flow[Math.min(flow.length - 1, i + 1)]];
      const d = apart(a, b) || 1;
      const half = w * (0.75 + 0.6 * noise(i * 0.13, 3, 8));
      l.push([p[0] - ((b[1] - a[1]) / d) * (half + 14 * noise(i * 0.5, 1, 4)), p[1] + ((b[0] - a[0]) / d) * half]);
      r.push([p[0] + ((b[1] - a[1]) / d) * (half + 14 * noise(i * 0.5, 7, 4)), p[1] - ((b[0] - a[0]) / d) * half]);
    });
    return [...l, ...r.reverse()];
  };
  const wide = tall() ? 50 : 66;
  fill(smooth(moved(water(wide + 22), 4, 8)), 'rgba(16,40,40,.4)');
  fill(smooth(water(wide + 18)), '#6d5140');
  ink(water(wide + 18), { width: 5, colour: '#1c2420' });
  fill(smooth(water(wide)), '#2f8fa6');
  inside(smooth(water(wide)), () => {
    fill(smooth(moved(water(wide * 0.82), 6, 9)), '#58c4cc');
    fill(smooth(moved(water(wide * 0.45), 4, 6)), '#8fe3dc');
    for (let i = 0; i < 90; i++) { const k = Math.floor(rr(2, flow.length - 4)); const d = rr(-0.8, 0.8) * wide; ink([0, 1, 2, 3].map((j) => [flow[k + j][0] + d, flow[k + j][1] + d * 0.4]), { width: 4, colour: R() < 0.55 ? 'rgba(236,255,250,.8)' : 'rgba(24,96,124,.5)', closed: false }); }
  });
  ink(water(wide), { width: 4, colour: '#14303a' });
  for (let i = 0; i < flow.length; i += 2) for (const side of [-1, 1]) if (R() < 0.55) rock(flow[i][0] + side * (wide + rr(6, 34)), flow[i][1] + rr(-10, 10), rr(11, 27), '#a7a7a0', { moss: R() < 0.4 ? '#5fae52' : null });
  // A bridge of planks over it.
  const [bx, by] = tall() ? [0.4 * W, 0.3 * H] : [0.255 * W, 0.4 * H];
  const lean = tall() ? 1.18 : 0.12;
  const [ux, uy] = [Math.cos(lean), Math.sin(lean)];
  const reach = wide * 2.15;
  fill(straight(box(bx + 10, by + 20, reach * 2, 96, lean)), 'rgba(10,30,36,.45)');
  planks([bx - ux * reach, by - uy * reach], [bx + ux * reach, by + uy * reach], 88, '#a97a4c', { board: 21, dark: '#2b1a16' });
  for (const side of [-1, 1]) slab(box(bx - uy * 42 * side, by + ux * 42 * side, reach * 2.1, 12, lean, 1), '#7b5233', { dark: '#2b1a16' });

  // What grows and lies in the glade. The middle gets less of it.
  const middle = [W * 0.5, H * 0.5];
  /** Whether something may lie here: not in the water, and in the middle only now and then. */
  const free = (x, y) => farFrom([x, y], flow) > wide + 40 && apart([x, y], [bx, by]) > 170 && (apart([x, y], middle) > 240 || R() < 0.3);
  for (let i = 0; i < 420; i++) { const [x, y] = [rr(0, W), rr(0, H)]; if (free(x, y)) blades(x, y, rr(16, 30), pick(['#2f8a50', '#7cc65e', '#1f6a4c', '#5cb055'])); }
  for (let i = 0; i < 150; i++) { const [x, y] = [rr(0, W), rr(0, H)]; if (free(x, y)) fallen(x, y, rr(14, 24), pick(['#e2524c', '#d8443f', '#f0894a', '#e7a044'])); }
  for (const [u, v, n, r] of (tall() ? [[0.78, 0.27, 15, 80], [0.24, 0.6, 16, 90], [0.7, 0.68, 12, 80]] : [[0.4, 0.2, 17, 110], [0.72, 0.42, 14, 100], [0.36, 0.74, 20, 120], [0.62, 0.84, 12, 90]])) {
    for (let i = 0; i < n; i++) { const [a, d] = [rr(0, 6.3), Math.sqrt(R()) * r]; const [x, y] = [u * W + Math.cos(a) * d * 1.3, v * H + Math.sin(a) * d]; if (farFrom([x, y], flow) > wide + 40) flower(x, y, rr(10, 16), R() < 0.8 ? '#fffaf0' : '#d9c8ff'); }
  }
  // A ring of mushrooms, as in the stories.
  const [rx, ry] = place([0.8, 0.6], [0.74, 0.585]);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 2 * Math.PI; mushroom(rx + Math.cos(a) * 88 * rr(0.92, 1.08), ry + Math.sin(a) * 66 * rr(0.92, 1.08), rr(11, 19)); }
  glow(rx, ry, 90, '#d8ffb0', 0.4);
  // A pond with lily pads, and boulders with moss.
  const [qx, qy] = place([0.68, 0.27], [0.24, 0.5]);
  const pond = blob(qx, qy, tall() ? 105 : 165, tall() ? 66 : 92, 0.16, 16);
  fill(smooth(grown(pond, 1.17)), '#6d5140');
  ink(grown(pond, 1.17), { width: 4.4, colour: '#1c2420' });
  fill(smooth(pond), '#2f8fa6');
  inside(smooth(pond), () => {
    fill(smooth(moved(grown(pond, 0.88), 5, 8)), '#58c4cc');
    fill(smooth(moved(grown(pond, 0.5), -12, 6)), '#8fe3dc');
    for (let i = 0; i < 7; i++) { const [a, d] = [rr(0, 6.3), rr(0.3, 0.75)]; const [u, v, z, o] = [qx + Math.cos(a) * d * (tall() ? 95 : 150), qy + Math.sin(a) * d * (tall() ? 56 : 80), rr(13, 22), rr(0, 6)]; const pad = [[u, v], ...Array.from({ length: 14 }, (_, k) => [u + Math.cos(o + k * 0.43) * z, v + Math.sin(o + k * 0.43) * z])]; fill(straight(moved(pad, 4, 6)), 'rgba(14,60,84,.45)'); fill(straight(pad), pick(['#4fa554', '#79bf58'])); ink(pad, { width: 2.4, colour: '#12241c', corners: true }); if (i < 3) flower(u, v, 13, '#ffd9ea'); }
  });
  ink(pond, { width: 3.4, colour: '#14303a' });
  for (const p of along(grown(pond, 1.14), 46, true)) if (R() < 0.62) (R() < 0.6 ? rock(p[0], p[1], rr(11, 24), '#a7a7a0', { moss: '#5fae52' }) : blades(p[0], p[1] + 8, rr(26, 40), '#2f8a50'));
  for (const [u, v, z] of tall() ? [[0.8, 0.5, 44], [0.87, 0.525, 30], [0.2, 0.68, 38]] : [[0.86, 0.36, 74], [0.905, 0.42, 50], [0.835, 0.43, 32], [0.33, 0.62, 46], [0.355, 0.66, 28], [0.53, 0.18, 36]]) rock(u * W, v * H, z, '#9da39c', { moss: '#5fae52' });
  // A fallen trunk.
  const [lx, ly] = place([0.55, 0.88], [0.3, 0.86]);
  c.save(); c.translate(lx, ly); c.rotate(-0.22);
  const trunk = box(0, 0, 330, 58, 0, 3);
  shadow(trunk, 8, 24);
  fill(straight(trunk), '#7c573c');
  inside(straight(trunk), () => { fill(straight(box(0, -16, 340, 18, 0)), 'rgba(222,170,116,.4)'); fill(straight(box(0, 22, 340, 22, 0)), 'rgba(30,14,20,.4)'); for (let i = 0; i < 26; i++) { const [x, y] = [rr(-170, 100), rr(-26, 26)]; ink([[x, y], [x + 40, y + rr(-3, 3)], [x + rr(60, 110), y]], { width: 2.4, colour: 'rgba(36,18,20,.7)', closed: false }); } for (let i = 0; i < 6; i++) fill(smooth(blob(rr(-150, 130), rr(-26, 0), rr(18, 40), rr(8, 16), 0.3, 11)), vary('#69b04c', 0.1)); });
  ink(trunk, { width: 4.4, colour: '#1f1418', corners: true });
  for (const [k, col] of [[1, '#d9ad78'], [0.68, '#b98450'], [0.36, '#d9ad78']]) { const e = blob(165, 0, 15 * k, 29 * k, 0.04, 12); fill(smooth(e), col); ink(e, { width: 2.6, colour: '#2b1a16' }); }
  c.restore();

  // The edge of the wood: bushes first, then the crowns of the trees over them.
  const greens = [['#175043', '#2f9455', '#7ccb58'], ['#1d5a3a', '#4da14a', '#b2d457'], ['#0f4a48', '#1f8462', '#5fc07c']];
  const [out, deep] = tall() ? [86, 70] : [118, 100];
  for (const [x, y] of around(out, deep + 60)) if (farFrom([x, y], flow) > wide + 100) bush(x, y, rr(60, 105), pick(greens), { size: rr(30, 40) });
  for (const [x, y] of around(out * 1.45, deep * 0.35)) if (farFrom([x, y], flow) > wide + 130) tree(x, y, rr(95, 165) * (tall() ? 0.82 : 1), pick([['#12483c', '#2c8a4c', '#86cb52'], ['#1b4f2c', '#4a9440', '#b9d64e'], ['#0e4240', '#1f7a58', '#62bd70']]), { ink: '#0d1c1c' });
  const corners = tall() ? [[0.02, 0.03, 200], [0.98, 0.985, 230], [0.0, 0.97, 180]] : [[0.99, 0.06, 300], [0.0, 0.05, 230], [0.98, 0.98, 290], [0.38, 1.02, 200]];
  for (const [u, v, r] of corners) tree(u * W, v * H, r, ['#0f4438', '#2b8748', '#a4d654'], { ink: '#0b1a1a' });

  // Sunlight falls into the glade; under the trees it is dark and blue-green.
  edges('#155060', 0.85, 0.5);
  wash('#a8c8a8', 0.2);
  glow(W * 0.5, H * 0.46, Math.min(W, H) * 0.75, '#ffe9a0', 0.42, 'soft-light', Math.min(W, H) * (tall() ? 1 : 0.6));
  for (let i = 0; i < 26; i++) glow(rr(0.15, 0.85) * W, rr(0.12, 0.88) * H, rr(24, 90), '#fff2a8', rr(0.12, 0.3), 'overlay');
}

// ---------------------------------------------------------------- Town

/** A round house from above: rings of shingles up to a cap in the middle. The side towards the fire is lit. */
function roundHouse(x, y, r, colour, light) {
  shadow(blob(x, y, r, r, 0.02, 24), r * 0.14, r * 0.2, 0.5);
  const wall = blob(x + r * 0.03, y + r * 0.06, r * 1.02, r * 1.02, 0.01, 24);
  fill(smooth(wall), '#5a3328');
  ink(wall, { width: 4 });
  const rings = Math.round(r / 21);
  for (let k = 0; k < rings; k++) {
    const [r0, r1] = [r * (1 - (k + 1.25) / (rings + 0.4)), r * (1 - k / (rings + 0.4))];
    const n = Math.max(7, Math.round((2 * Math.PI * r1) / 26));
    const o = rr(0, 1);
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [((i + o) / n) * 2 * Math.PI, ((i + 1 + o) / n) * 2 * Math.PI];
      const facing = 0.5 + 0.5 * Math.cos((a0 + a1) / 2 - light);
      const own = vary(blend(blend(colour, '#1c0f24', 0.55), blend(colour, '#ffb064', 0.35), facing * 0.85 + k * 0.03), 0.08);
      const pts = wedge(x, y, Math.max(2, r0), r1 + rr(-2, 2), a0, a1);
      fill(straight(pts), own);
      ink(pts, { width: 2.2, corners: true, colour: '#25121c' });
    }
  }
  // Beams from the cap to the edge.
  for (let i = 0; i < 6; i++) { const a = light + 0.3 + (i / 6) * 2 * Math.PI; slab(box(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.94, r * 0.075, a, 1), '#6d3c2c', { dark: '#25121c' }); }
  slab(blob(x, y, r * 0.17, r * 0.17, 0.03, 14), '#8b5238', { corners: false, dark: '#25121c' });
  fill(smooth(blob(x, y, r * 0.075, r * 0.075, 0.05, 10)), '#1a0c14');
  glow(x, y, r * 0.2, '#ff9a40', 0.6);
}

/** A house with a ridge roof, a chimney and, at its door, light. */
function gable(x, y, w, h, turn, colour) {
  c.save(); c.translate(x, y); c.rotate(turn);
  fill(straight(box(12, 22, w * 1.03, h * 1.03)), 'rgba(18,8,34,.5)');
  for (const side of [-1, 1]) {
    const rows = Math.round(h / 2 / 19);
    for (let k = 0; k < rows; k++) {
      const yy = side * mix(h / 2, 0, (k + 0.5) / rows);
      const n = Math.round(w / 24);
      for (let i = -1; i < n; i++) {
        const x0 = -w / 2 + ((i + (k % 2 ? 0.5 : 0)) / n) * w;
        const [a, b] = [Math.max(-w / 2, x0), Math.min(w / 2, x0 + w / n)];
        if (b - a < 3) continue;
        slab([[a, yy - h / rows / 4], [b, yy - h / rows / 4 + rr(-1.5, 1.5)], [b, yy + h / rows / 4 + rr(-1.5, 1.5)], [a, yy + h / rows / 4]], side < 0 ? blend(colour, '#ffd0a0', 0.12) : blend(colour, '#1c0f24', 0.4), { width: 2, worn: 0.12, light: 0.14, dark: '#25121c' });
      }
    }
  }
  ink([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], { width: 5, corners: true });
  slab(box(0, 0, w * 1.05, 14, 0, 1), '#7a4a34', { dark: '#25121c' });
  slab(box(w * 0.27, -h * 0.22, 34, 34, 0, 1), '#8d8292');
  fill(straight(box(w * 0.27, -h * 0.22, 17, 17)), '#1a0c14');
  c.restore();
}

/** A round tent of cream cloth, open on one side. */
function tent(x, y, r, open, light) {
  const n = 12;
  shadow(blob(x, y, r, r, 0.02, 20), r * 0.16, r * 0.24, 0.45);
  const carpet = [[x + Math.cos(open - 0.36) * r * 0.5, y + Math.sin(open - 0.36) * r * 0.5], [x + Math.cos(open - 0.3) * r * 1.34, y + Math.sin(open - 0.3) * r * 1.34], [x + Math.cos(open + 0.3) * r * 1.34, y + Math.sin(open + 0.3) * r * 1.34], [x + Math.cos(open + 0.36) * r * 0.5, y + Math.sin(open + 0.36) * r * 0.5]];
  fill(straight(carpet), '#a52a35');
  ink(carpet, { width: 3, corners: true });
  for (let i = 0; i < n; i++) {
    const [a0, a1] = [open + 0.36 + (i / n) * (2 * Math.PI - 0.72), open + 0.36 + ((i + 1) / n) * (2 * Math.PI - 0.72)];
    const m = (a0 + a1) / 2;
    const edge = [[x, y], [x + Math.cos(a0) * r, y + Math.sin(a0) * r], [x + Math.cos(m) * r * 0.95, y + Math.sin(m) * r * 0.95], [x + Math.cos(a1) * r, y + Math.sin(a1) * r]];
    const lit = 0.5 + 0.5 * Math.cos(m - light);
    fill(straight(edge), blend(i % 2 ? '#8f6f86' : '#a4839a', i % 2 ? '#fbe3bd' : '#fff1d2', lit));
    ink(edge, { width: 2.4, corners: true });
    ink([[x + Math.cos(m) * r * 0.3, y + Math.sin(m) * r * 0.3], [x + Math.cos(m) * r * 0.75, y + Math.sin(m) * r * 0.75]], { width: 1.8, closed: false, colour: 'rgba(60,24,40,.5)' });
  }
  slab(blob(x, y, r * 0.1, r * 0.1, 0, 10), '#c79a4a', { corners: false });
}

/** A market stall under a striped cloth, with crates of wares in front. */
function stall(x, y, w, turn, [one, two]) {
  c.save(); c.translate(x, y); c.rotate(turn);
  for (let i = 0; i < 4; i++) {
    const cx = -w * 0.38 + i * w * 0.25;
    slab(box(cx, 58, w * 0.21, 34, 0, 1.5), '#8a5a3a');
    const ware = pick(['#e8743a', '#d9403a', '#e9b93e', '#8fb648', '#b072c4']);
    for (let k = 0; k < 9; k++) { const p = blob(cx + rr(-0.075, 0.075) * w, 58 + rr(-9, 9), 6, 6, 0.1, 7); fill(smooth(p), vary(ware)); ink(p, { width: 1.8 }); }
  }
  fill(straight(box(10, 16, w, 84)), 'rgba(18,8,34,.5)');
  const n = 9;
  for (let i = 0; i < n; i++) {
    const [a, b] = [-w / 2 + (i / n) * w, -w / 2 + ((i + 1) / n) * w];
    const pts = [[a, -40], [b, -40], [b, 34], [(a + b) / 2, 45], [a, 34]];
    fill(straight(pts), i % 2 ? one : two);
    fill(straight([[a, -40], [b, -40], [b, -8], [a, -8]]), 'rgba(255,240,210,.16)');
    ink(pts, { width: 2.4, corners: true });
  }
  c.restore();
}

/** A barrel from above. */
function barrel(x, y, r) {
  const p = blob(x, y, r, r, 0.02, 14);
  shadow(p, r * 0.35, r * 0.5);
  fill(smooth(p), '#54332a');
  const top = blob(x, y, r * 0.78, r * 0.78, 0, 14);
  fill(smooth(top), '#95653f');
  inside(smooth(top), () => { for (let i = -2; i <= 2; i++) line(straight([[x + i * r * 0.36, y - r], [x + i * r * 0.36, y + r]], false), '#3a1f1c', 1.8); });
  ink(top, { width: 2.2 });
  ink(p, { width: 3 });
}

/** A string of flags and lamps from one place to another, hanging down a little. */
function flags(a, b, lamps = false) {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + apart(a, b) * 0.1];
  const cord = along([a, [mix(a[0], m[0], 0.5), mix(a[1], m[1], 0.62)], m, [mix(b[0], m[0], 0.5), mix(b[1], m[1], 0.62)], b], 9);
  line(straight(moved(cord, 8, 26), false), 'rgba(18,8,34,.3)', 4);
  for (const p of [a, b]) { shadow(blob(p[0], p[1], 10, 10, 0, 10), 7, 12); slab(blob(p[0], p[1], 10, 10, 0, 10), '#8b5a3c', { corners: false }); }
  ink(cord, { width: 3, closed: false });
  cord.forEach((p, i) => {
    if (i % 3 !== 1 || i > cord.length - 3) return;
    if (lamps) { if (i % 6 === 1) { glow(p[0], p[1] + 8, 46, '#ffb44e', 0.75); fill(smooth(blob(p[0], p[1] + 8, 7, 8.5, 0, 10)), '#ffe9a6'); ink(blob(p[0], p[1] + 8, 7, 8.5, 0, 10), { width: 2 }); } return; }
    const q = cord[i + 2];
    const pts = [p, q, [(p[0] + q[0]) / 2 + 2, (p[1] + q[1]) / 2 + 28]];
    fill(straight(pts), pick(['#5b4fd0', '#7a4fd6', '#2f9aa6', '#e0a83e', '#c93f5a']));
    ink(pts, { width: 2.2, corners: true });
  });
}

/** A village at dusk around its fire. */
export function town() {
  c.fillStyle = '#7b5576';
  c.fillRect(0, 0, W, H);
  patches('#5d4470', { size: 260, from: 0.42, to: 0.6, seed: 4 });
  patches('#9a7a5a', { size: 200, from: 0.58, to: 0.7, alpha: 0.6, seed: 17 });
  const fireAt = place([0.5, 0.5], [0.5, 0.45]);
  const [fx, fy] = fireAt;
  // The trodden ground of the village and the ways out of it.
  const ground = tall() ? blob(fx, fy, W * 0.5, H * 0.32, 0.07, 26) : blob(fx, fy, W * 0.4, H * 0.42, 0.06, 26);
  const roads = (tall() ? [[[0.5, 0.6], [0.44, 0.8], [0.54, 1.06]], [[0.5, 0.3], [0.62, 0.12], [0.56, -0.06]]] : [[[0.5, 0.7], [0.47, 0.88], [0.53, 1.08]], [[0.6, 0.3], [0.68, 0.1], [0.66, -0.08]], [[0.2, 0.5], [0.08, 0.56], [-0.05, 0.52]], [[0.8, 0.52], [0.92, 0.47], [1.05, 0.5]]]).map((p) => along(p.map(([x, y]) => [x * W, y * H]), 20));
  const road = tall() ? 120 : 165;
  for (const [colour, more] of [['#4a2c40', 14], ['#9d5a4c', 0]]) { for (const p of roads) line(smooth(p, false), colour, road + more * 2); fill(smooth(grown(ground, 1 + more / 480)), colour); }
  patches('#c07a56', { size: 170, from: 0.5, to: 0.64, alpha: 0.4, seed: 33, how: 'soft-light' });
  patches('#5a2f3c', { size: 80, from: 0.56, to: 0.68, alpha: 0.35, seed: 34 });
  for (let i = 0; i < 240; i++) { const p = [rr(0, W), rr(0, H)]; if (roads.some((q) => farFrom(p, q) < road * 0.55)) { const s = blob(p[0], p[1], rr(5, 14), rr(4, 10), 0.2, 8); fill(smooth(s), vary('#a58a94', 0.15)); ink(s, { width: 2 }); } }

  // The square: rings of paving stones, benches, the fire.
  const r = tall() ? 190 : 235;
  fill(smooth(blob(fx, fy, r * 1.17, r * 1.17, 0.02, 30)), 'rgba(40,18,36,.6)');
  for (let k = 0; k < 6; k++) {
    const [r0, r1] = [r * (0.24 + k * 0.152), r * (0.24 + (k + 1) * 0.152)];
    const n = Math.round((2 * Math.PI * r1) / (k === 5 ? 62 : 48));
    const o = rr(0, 1);
    for (let i = 0; i < n; i++) if (k < 5 || R() < 0.93) slab(wedge(fx, fy, r0 + 2, r1 - 1, ((i + o) / n) * 2 * Math.PI + 0.01, ((i + 1 + o) / n) * 2 * Math.PI - 0.01).map(([x, y]) => [x + rr(-1.5, 1.5), y + rr(-1.5, 1.5)]), k === 5 ? '#a38d9a' : blend('#c98a6c', '#a0707a', k / 5), { width: 2.2, dark: '#3a1c2c', worn: 0.35 });
  }
  for (let i = 0; i < 6; i++) { const a = 0.35 + (i / 6) * 2 * Math.PI; const b = box(fx + Math.cos(a) * r * 0.7, fy + Math.sin(a) * r * 0.7, 84, 21, a + Math.PI / 2, 1); shadow(b, 6, 9); slab(b, '#8c5638', { dark: '#2b1420' }); }
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 2 * Math.PI; slab(blob(fx + Math.cos(a) * 43, fy + Math.sin(a) * 43, 15, 12, 0.14, 8, a), '#d9c9c0', { corners: false }); }
  for (let i = 0; i < 4; i++) slab(box(fx, fy, 74, 13, i * 0.8 + 0.3, 1.5), '#6d3a26', { dark: '#1f0d14' });
  fire(fx, fy, 27);

  // A walled garden.
  const [gx, gy] = place([0.24, 0.79], [0.22, 0.735]);
  const [gw, gh] = tall() ? [290, 180] : [390, 230];
  c.save(); c.translate(gx, gy); c.rotate(-0.08);
  fill(straight(box(0, 0, gw, gh)), '#4c3a4a');
  for (let k = 0; k < 4; k++) {
    const y = -gh / 2 + (k + 0.5) * (gh / 4);
    fill(straight(box(0, y, gw * 0.9, gh * 0.15, 0, 3)), '#6b4640');
    for (let i = 0; i < gw / 37; i++) { const x = -gw * 0.42 + i * 34; if (k % 2) bush(x, y, 17, ['#2c5a4a', '#4c9a62', '#a8cf6a'], { size: 15 }); else { const p = blob(x, y, 12, 11, 0.08, 9); fill(smooth(p), pick(['#e6833c', '#dd7431'])); ink(p, { width: 2.4 }); leaf(x, y - 4, 15, rr(-2.5, -0.6), '#6ea654'); } }
  }
  for (const [x0, y0, x1, y1] of [[-gw / 2, -gh / 2, gw / 2, -gh / 2], [-gw / 2, gh / 2, gw / 2, gh / 2], [-gw / 2, -gh / 2, -gw / 2, gh / 2], [gw / 2, -gh / 2, gw / 2, gh / 2]]) {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 27);
    for (let i = 0; i <= n; i++) slab(box(mix(x0, x1, i / n), mix(y0, y1, i / n), 27, 23, 0, 2.5), '#b3a5b8');
  }
  c.restore();

  // Houses, tents and stalls around the square, each lit from the fire's side.
  /** The direction from a place to the fire. */
  const toFire = (x, y) => Math.atan2(fy - y, fx - x);
  const houses = tall() ? [[0.17, 0.27, 138], [0.86, 0.335, 128], [0.9, 0.61, 132]] : [[0.235, 0.3, 178], [0.77, 0.25, 168], [0.79, 0.76, 186]];
  for (const [u, v, size] of houses) roundHouse(u * W, v * H, size, pick(['#a4432f', '#9c4a34']), toFire(u * W, v * H));
  const gables = tall() ? [[0.6, 0.2, 230, 150, 0.1], [0.68, 0.775, 240, 150, -0.12]] : [[0.43, 0.13, 290, 180, -0.05], [0.61, 0.89, 280, 170, 0.12], [0.075, 0.33, 220, 160, 1.4], [0.94, 0.63, 230, 160, 1.68]];
  for (const [u, v, w, h, t] of gables) gable(u * W, v * H, w, h, t, pick(['#5b5c86', '#6a5580']));
  for (const [u, v, size] of tall() ? [[0.13, 0.415, 72], [0.13, 0.555, 76], [0.42, 0.665, 70], [0.88, 0.47, 62]] : [[0.345, 0.42, 82], [0.625, 0.24, 76], [0.36, 0.7, 80], [0.675, 0.62, 78]]) tent(u * W, v * H, size, toFire(u * W, v * H), toFire(u * W, v * H));
  for (const [u, v, w, t, set] of tall() ? [[0.3, 0.165, 180, -0.1, ['#3c57a8', '#8fd0c4']], [0.7, 0.655, 170, 0.1, ['#6a3fb0', '#e6c9ef']]] : [[0.68, 0.43, 200, 1.35, ['#3c57a8', '#8fd0c4']], [0.47, 0.8, 210, 0.02, ['#6a3fb0', '#e6c9ef']]]) stall(u * W, v * H, w, t, set);
  // A well.
  const [wx, wy] = place([0.33, 0.56], [0.68, 0.565]);
  for (let i = 0; i < 12; i++) slab(wedge(wx, wy, 24, 43, (i / 12) * 6.283 + 0.03, ((i + 1) / 12) * 6.283 - 0.03), '#a89ab0');
  fill(smooth(blob(wx, wy, 23, 23, 0, 14)), '#26365e');
  fill(smooth(blob(wx - 5, wy - 6, 10, 7, 0.1, 9)), 'rgba(170,210,240,.6)');
  for (const [u, v] of tall() ? [[0.3, 0.59], [0.34, 0.6], [0.7, 0.4], [0.73, 0.412], [0.31, 0.3]] : [[0.3, 0.44], [0.315, 0.46], [0.7, 0.68], [0.715, 0.66], [0.58, 0.2], [0.39, 0.26], [0.405, 0.275]]) barrel(u * W, v * H, rr(16, 20));

  // The wood around the village, in autumn colours.
  const autumn = [['#4a3a5c', '#7d7a5a', '#c9b45a'], ['#5a3a4c', '#b8763a', '#efb04e'], ['#3c3a60', '#5e6a78', '#9cae80'], ['#4a2f50', '#a4553c', '#e88a48'], ['#2f4a58', '#5a8a5c', '#b4c868']];
  const [step, deep] = tall() ? [120, 26] : [150, 40];
  /** Whether a tree would stand on a road or a house. */
  const blocked = ([x, y]) => roads.some((q) => farFrom([x, y], q) < road * 0.5 + 95) || houses.some(([u, v, s]) => apart([x, y], [u * W, v * H]) < s + 60) || gables.some(([u, v]) => apart([x, y], [u * W, v * H]) < (tall() ? 150 : 195));
  for (const p of around(step * 0.7, deep + 80)) if (!blocked(p)) { for (let k = 0; k < 6; k++) fallen(p[0] + rr(-90, 90), p[1] + rr(-90, 90), rr(11, 18), pick(['#e8702e', '#d9482f', '#f0a23c'])); }
  for (const p of around(step, deep)) if (!blocked(p)) tree(...p, rr(85, 145) * (tall() ? 0.8 : 1), pick(autumn), { ink: '#1c1026' });

  // Dusk: violet everywhere, warm where the fire's light reaches, lamps on strings.
  wash('#a890d0', 0.5);
  edges('#3a2068', 0.85, 0.45);
  glow(fx, fy, Math.min(W, H) * 0.95, '#ff9448', 0.75, 'soft-light');
  glow(fx, fy, Math.min(W, H) * 0.56, '#ff7a30', 0.42);
  fire(fx, fy, 25);
  for (const [a, b, l] of tall() ? [[[0.3, 0.3], [0.74, 0.33], true], [[0.3, 0.745], [0.86, 0.7], false], [[0.02, 0.35], [0.5, 0.27], false]] : [[[0.31, 0.24], [0.68, 0.2], true], [[0.33, 0.8], [0.69, 0.79], false], [[0.07, 0.42], [0.29, 0.47], false], [[0.74, 0.4], [0.97, 0.36], true]]) flags([a[0] * W, a[1] * H], [b[0] * W, b[1] * H], l);
  for (const [u, v, s] of houses) { const a = toFire(u * W, v * H); glow(u * W + Math.cos(a) * s, v * H + Math.sin(a) * s, 90, '#ffb050', 0.6); }
  for (let i = 0; i < 70; i++) { const [a, d] = [rr(0, 6.3), rr(20, 420)]; const [x, y] = [fx + Math.cos(a) * d, fy + Math.sin(a) * d]; glow(x, y, rr(5, 11), '#ffc46a', 0.9); }
}

// ---------------------------------------------------------------- Dungeon

const BONE = '#c3ab86';
const DARK = '#171217';

/** A band of light stone let into the floor along a line, with its joints. */
function tracery(pts, width) {
  const p = along(pts, 9);
  line(straight(moved(p, 2, 4), false), 'rgba(0,0,0,.45)', width + 8);
  line(straight(p, false), DARK, width + 5);
  line(straight(p, false), BONE, width);
  line(straight(moved(p, -1.2, -1.6), false), 'rgba(255,236,200,.28)', width * 0.45);
  for (let i = 3; i < p.length - 1; i += 4 + Math.floor(R() * 3)) {
    const [a, b] = [p[i - 1], p[i + 1]];
    const d = apart(a, b) || 1;
    const [nx, ny] = [(-(b[1] - a[1]) / d) * width * 0.5, ((b[0] - a[0]) / d) * width * 0.5];
    line(straight([[p[i][0] - nx, p[i][1] - ny], [p[i][0] + nx, p[i][1] + ny]], false), 'rgba(40,26,24,.75)', 1.8);
  }
}

/** Points on part of a circle. */
const arc = (x, y, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(mix(a0, a1, i / n)) * r, y + Math.sin(mix(a0, a1, i / n)) * r]);

/** A pillar from above: an eight-sided foot with a round shaft on it. */
function pillar(x, y, r) {
  shadow(blob(x, y, r * 1.1, r * 1.1, 0, 12), r * 0.4, r * 0.55, 0.65, '#050308');
  slab(arc(x, y, r * 1.12, Math.PI / 8, Math.PI * 2.125, 8).slice(0, 8), '#7f6f5e', { dark: DARK, width: 3.4 });
  slab(arc(x, y, r * 0.9, 0, Math.PI * 2, 8).slice(0, 8), '#97846c', { dark: DARK });
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; slab(blob(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.2, r * 0.2, 0, 10), '#b59f80', { corners: false, dark: DARK, width: 2 }); }
  slab(blob(x, y, r * 0.55, r * 0.55, 0, 18), '#c6b08c', { corners: false, dark: DARK, width: 3 });
  ink(blob(x, y, r * 0.38, r * 0.38, 0, 16), { width: 2, colour: fade(DARK, 0.6) });
}

/** An iron bowl on feet with a fire in it. */
function brazier(x, y, r) {
  for (let i = 0; i < 3; i++) { const a = 0.5 + i * 2.094; ink([[x, y], [x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9], [x + Math.cos(a) * r * 1.45, y + Math.sin(a) * r * 1.45]], { width: 11, colour: '#0e0b10', closed: false, shake: 0.2 }); }
  fill(smooth(blob(x, y, r * 1.08, r * 1.08, 0, 18)), '#0e0b10');
  fill(smooth(blob(x, y, r * 0.94, r * 0.94, 0, 18)), '#4a3c3a');
  fill(smooth(blob(x, y, r * 0.8, r * 0.8, 0, 18)), '#2a0f0c');
  for (let i = 0; i < 12; i++) { const [a, d] = [rr(0, 6.3), rr(0, 0.62) * r]; fill(smooth(blob(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.16, r * 0.13, 0.2, 7)), pick(['#ff7a1e', '#c03a12', '#3a1814'])); }
  fire(x, y, r * 0.78);
}

/** A skull, looking up. */
function skull(x, y, s, turn) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(s / 20, s / 20);
  const head = [[-17, -6], [-13, -19], [0, -24], [13, -19], [17, -6], [13, 6], [8, 9], [8, 18], [-8, 18], [-8, 9], [-13, 6]];
  fill(smooth(moved(head, 5, 7)), 'rgba(0,0,0,.5)');
  fill(smooth(head), '#d9cbb0');
  fill(smooth(grown(moved(head, -3, -5), 0.6)), 'rgba(255,255,240,.35)');
  ink(head, { width: 2.8, colour: DARK });
  for (const k of [-1, 1]) fill(smooth(blob(k * 6.5, -2, 4.6, 5.2, 0.08, 9)), DARK);
  fill(straight([[0, 3], [-2.5, 8], [2.5, 8]]), DARK);
  for (const k of [-4, 0, 4]) line(straight([[k, 11], [k, 17]], false), DARK, 1.5);
  c.restore();
}

/** A chain between two points. */
function chain(pts, size = 9) {
  along(pts, size * 1.5).forEach((p, i, all) => {
    const q = all[i + 1] || all[i - 1];
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const link = blob(p[0], p[1], size, i % 2 ? size * 0.25 : size * 0.55, 0, 10, a);
    line(smooth(moved(link, 3, 5)), 'rgba(0,0,0,.4)', 4);
    line(smooth(link), '#0f0c10', 5.4);
    line(smooth(link), '#6d6468', 2.4);
  });
}

/** A stone beast with wings that crouches over the hall, seen from above and in front. One half is drawn twice, the second time mirrored. */
function gargoyle(x, y, s) {
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100);
  fill(smooth(blob(8, 30, 205, 92, 0.05, 20)), 'rgba(4,2,8,.6)');
  const stone = '#b9ada2';
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1);
    /** A muscle or limb: filled, shaded on its far side, inked. */
    const part = (pts, m = 0) => {
      const p = smooth(pts);
      fill(p, blend(stone, '#3a3038', m + (side > 0 ? 0.16 : 0)));
      inside(p, () => {
        fill(smooth(moved(grown(pts, 0.72), -7 * side, -9)), 'rgba(255,248,230,.2)');
        const [mx, my] = [0, 1].map((d) => pts.reduce((n, q) => n + q[d], 0) / pts.length);
        hatch(mx + 9 * side, my + 11, 34, { gap: 5, colour: 'rgba(28,18,26,.45)', width: 1.7 });
      });
      ink(pts, { width: 3.6, colour: DARK });
    };
    // The wing: its skin hangs between five fingers that start at the wrist.
    const wrist = [118, -92];
    const tips = [[214, -42], [206, 28], [172, 62], [132, 66], [92, 44]];
    const skin = [[34, -34], [70, -74], wrist];
    tips.forEach((t, i) => { skin.push(t); const n = tips[i + 1]; if (n) skin.push([mix(mix(t[0], n[0], 0.5), wrist[0], 0.2), mix(mix(t[1], n[1], 0.5), wrist[1], 0.2)]); });
    skin.push([52, 16]);
    fill(straight(skin), blend('#8c7f80', '#3a3038', side > 0 ? 0.3 : 0.1));
    inside(straight(skin), () => {
      tips.forEach((t, i) => { const n = tips[i + 1] || [50, 20]; fill(straight([wrist, t, [mix(t[0], n[0], 0.45), mix(t[1], n[1], 0.45)]]), 'rgba(20,12,22,.36)'); });
      for (let i = 0; i < 12; i++) { const t = pick(tips); const m = rr(0.3, 0.9); const [px, py] = [mix(wrist[0], t[0], m), mix(wrist[1], t[1], m)]; ink([[px, py], [px - 9, py + 9], [px - 20, py + 11]], { width: 1.7, colour: 'rgba(24,14,22,.6)', closed: false }); }
    });
    ink(skin, { width: 3.6, colour: DARK, corners: true });
    for (const t of tips) { const m = [mix(wrist[0], t[0], 0.5) + 7, mix(wrist[1], t[1], 0.5) - 5]; line(smooth([wrist, m, t], false), DARK, 9); line(smooth([wrist, m, t], false), blend(stone, '#3a3038', side > 0 ? 0.2 : 0), 4.6); }
    line(smooth([[30, -30], [64, -76], wrist], false), DARK, 19);
    line(smooth([[30, -30], [64, -76], wrist], false), blend(stone, '#3a3038', side > 0 ? 0.2 : 0), 13);
    leaf(wrist[0], wrist[1] - 4, 36, -1.2, '#cfc2b0', DARK, 0.2);
    // Legs, arm, shoulder, chest.
    part([[14, 46], [46, 34], [66, 56], [56, 88], [30, 90], [14, 72]], 0.22);
    part([[34, 84], [54, 82], [60, 104], [44, 112], [30, 104]], 0.12);
    for (const k of [0, 1, 2]) leaf(38 + k * 9, 106, 15, 1.35 - k * 0.1, '#2c242a', DARK, 0.3);
    part([[46, -26], [72, -14], [80, 18], [68, 54], [52, 52], [54, 18]], 0.1);
    part([[50, 46], [70, 46], [68, 70], [52, 74], [44, 62]], 0.04);
    for (const k of [0, 1, 2]) leaf(49 + k * 8, 68, 14, 1.5, '#2c242a', DARK, 0.3);
    part([[14, -42], [44, -46], [64, -26], [58, -2], [34, 4], [14, -10]]);
    part([[1, -26], [28, -22], [34, 6], [22, 26], [1, 28]], 0.06);
    part([[1, 24], [20, 24], [22, 50], [10, 62], [1, 62]], 0.16);
    c.restore();
  }
  // The head: horns, ears, a heavy brow, a beak.
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1);
    const horn = [[10, -54], [26, -62], [36, -82], [30, -104], [42, -82], [36, -56], [20, -42]];
    fill(smooth(horn), '#6d5f58'); ink(horn, { width: 3, colour: DARK });
    leaf(20, -38, 30, -0.35, '#a99c92', DARK, 0.3);
    c.restore();
  }
  const face = [[0, -66], [17, -60], [24, -42], [18, -24], [8, -8], [0, 0], [-8, -8], [-18, -24], [-24, -42], [-17, -60]];
  fill(smooth(moved(face, 3, 9)), 'rgba(8,4,10,.5)');
  fill(smooth(face), '#c9bdae');
  inside(smooth(face), () => { fill(straight([[0, -70], [30, -70], [30, 4], [0, 4], [5, -24]]), 'rgba(30,18,30,.3)'); hatch(14, -26, 20, { gap: 4, colour: 'rgba(28,18,26,.5)', width: 1.5 }); });
  ink(face, { width: 3.6, colour: DARK });
  for (const side of [-1, 1]) {
    fill(straight([[side * 4, -28], [side * 17, -36], [side * 15, -27], [side * 7, -23]]), '#1a0c0e');
    glow(side * 10.5, -29, 11, '#ff5a20', 0.95);
    fill(smooth(blob(side * 10.5, -29, 2.4, 1.9, 0, 7)), '#ffcf70');
    ink([[side * 2, -29], [side * 11, -38], [side * 20, -39]], { width: 4.6, colour: DARK, closed: false });
  }
  ink([[-8, -13], [0, -9], [8, -13]], { width: 3, colour: DARK, closed: false });
  ink([[0, -30], [2, -20], [0, -13]], { width: 2.6, colour: DARK, closed: false });
  c.restore();
}

/** A gothic hall under the ground: pillars, fire bowls, a seal in the floor, and something of stone that watches. */
export function dungeon() {
  c.fillStyle = '#2f2a31';
  c.fillRect(0, 0, W, H);
  const seal = place([0.5, 0.54], [0.5, 0.45]);
  const [x, y] = seal;
  const r = tall() ? 330 : 400;
  // The floor: slates on their corner, warmer ones in the middle.
  const tile = 50;
  for (let j = -1; j < H / tile * 2 + 1; j++) for (let i = -1; i < W / tile + 1; i++) {
    const [px, py] = [i * tile + (j % 2 ? tile / 2 : 0), j * tile / 2];
    const near = Math.max(0, 1 - apart([px, py], seal) / (r * 1.7));
    const h = tile / 2 - 1.4;
    slab([[px, py - h], [px + h, py], [px, py + h], [px - h, py]], blend(blend('#3f4756', '#565050', cloud(px / 260, py / 260, 6)), '#7d6750', near * 0.75), { width: 1.8, dark: DARK, worn: 0.25, light: 0.12, spread: 0.13 });
  }
  patches('#0f0d14', { size: 220, from: 0.48, to: 0.72, alpha: 0.5, seed: 8, how: 'multiply' });
  // The window pattern around the seal: rings, eight pointed arches, leaves of three.
  tracery(arc(x, y, r, 0, 2 * Math.PI, 40), 21);
  tracery(arc(x, y, r * 0.88, 0, 2 * Math.PI, 40), 9);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI + Math.PI / 8;
    /** A point by its angle from this arch's middle and its distance from the seal's. */
    const p = (da, d) => [x + Math.cos(a + da) * r * d, y + Math.sin(a + da) * r * d];
    tracery([p(-0.39, 0.4), p(-0.36, 0.6), p(-0.2, 0.76), p(0, 0.87)], 11);
    tracery([p(0.39, 0.4), p(0.36, 0.6), p(0.2, 0.76), p(0, 0.87)], 11);
    tracery([...arc(...p(0, 0.6), r * 0.095, 0, 2 * Math.PI, 16)], 8);
    for (const k of [0, 2.094, 4.189]) { const [qx, qy] = p(0, 0.6); fill(smooth(blob(qx + Math.cos(a + k) * r * 0.042, qy + Math.sin(a + k) * r * 0.042, r * 0.034, r * 0.034, 0, 10)), '#5c2018'); }
    // A point that leaves the ring.
    tracery([p(-0.2, 1), p(-0.1, 1.09), p(0, 1.24)], 11);
    tracery([p(0.2, 1), p(0.1, 1.09), p(0, 1.24)], 11);
  }
  // The seal: rusty iron, a star with eight points, old writing around it.
  const iron = blob(x, y, r * 0.385, r * 0.385, 0, 36);
  fill(smooth(moved(iron, 4, 7)), 'rgba(0,0,0,.55)');
  fill(smooth(iron), '#3a2622');
  inside(smooth(iron), () => { for (let i = 0; i < 60; i++) fill(smooth(blob(x + rr(-1, 1) * r * 0.38, y + rr(-1, 1) * r * 0.38, rr(8, 34), rr(6, 24), 0.35, 9)), fade(pick(['#8a3a1c', '#5a2416', '#1c1416', '#a5522a']), 0.26)); });
  ink(iron, { width: 7, colour: DARK });
  for (const q of [0.34, 0.255]) line(smooth(blob(x, y, r * q, r * q, 0, 36)), '#b0622e', 4);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * 2 * Math.PI;
    c.save(); c.translate(x + Math.cos(a) * r * 0.297, y + Math.sin(a) * r * 0.297); c.rotate(a + Math.PI / 2); c.scale(r / 400, r / 400);
    const rune = [[[0, -11], [0, 11]], ...Array.from({ length: 2 }, () => { const q = rr(-10, 2); return [[0, q], [pick([-8, 8]), q + rr(-7, 8)]]; })];
    for (const s of rune) line(straight(s, false), '#d98a48', 3);
    c.restore();
  }
  for (const [n, long, wide, o] of [[8, 0.235, 0.075, Math.PI / 8], [8, 0.32, 0.06, 0]]) for (let i = 0; i < n; i++) {
    const a = o + (i / n) * 2 * Math.PI;
    for (const side of [-1, 1]) { const b = [x + Math.cos(a + side * Math.PI / 8) * r * wide * 1.4, y + Math.sin(a + side * Math.PI / 8) * r * wide * 1.4]; const pts = [[x, y], b, [x + Math.cos(a) * r * long, y + Math.sin(a) * r * long]]; fill(straight(pts), side < 0 ? '#a8683c' : '#4c2a22'); ink(pts, { width: 2, colour: DARK, corners: true, shake: 0.2 }); }
  }
  slab(blob(x, y, r * 0.055, r * 0.055, 0, 14), '#d08a4a', { corners: false, dark: DARK });

  // The walls: a thick rim of blocks with a dark inner edge, and doors with bars.
  const thick = tall() ? 62 : 92;
  const inner = [[thick, thick], [W - thick, thick], [W - thick, H - thick], [thick, H - thick]];
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.moveTo(...inner[0]); for (const p of [inner[3], inner[2], inner[1]]) c.lineTo(...p); c.closePath(); c.clip();
  c.fillStyle = '#1a151b'; c.fillRect(0, 0, W, H);
  for (let k = 0; k < 3; k++) for (const across of [true, false]) {
    const long = across ? W : H;
    for (let q = -rr(0, 50); q < long;) {
      const w = rr(52, 105);
      const d = (k + 0.5) * thick / 3;
      for (const far of [false, true]) { const m = far ? (across ? H : W) - d : d; if (across || (q > thick - 40 && q < H - thick)) slab(across ? box(q + w / 2, m, w - 3, thick / 3 - 3, 0, 1.5) : box(m, q + w / 2, thick / 3 - 3, w - 3, 0, 1.5), ['#5b5048', '#75685a', '#8c7c68'][k], { dark: DARK, worn: 0.4 }); }
      q += w;
    }
  }
  c.restore();
  ink(inner, { width: 9, colour: DARK, corners: true });
  c.save(); c.beginPath(); c.rect(thick, thick, W - 2 * thick, H - 2 * thick); c.clip();
  for (let i = 0; i < 9; i++) { c.strokeStyle = 'rgba(4,2,8,.13)'; c.lineWidth = 18 + i * 18; c.strokeRect(thick, thick, W - 2 * thick, H - 2 * thick); }
  c.restore();
  for (const [u, v, w, h] of tall() ? [[0.5, 1, 230, 0], [0, 0.72, 0, 190], [1, 0.72, 0, 190]] : [[0.5, 1, 290, 0], [0, 0.54, 0, 230], [1, 0.54, 0, 230]]) {
    const [px, py] = [u * W, v * H];
    const door = h ? [u ? W - thick - 6 : -4, py - h / 2, thick + 10, h] : [px - w / 2, H - thick - 6, w, thick + 10];
    c.fillStyle = '#08060a'; c.fillRect(...door);
    const n = Math.round((w || h) / 27);
    for (let i = 1; i < n; i++) { const m = i / n; const bar = h ? [[door[0], door[1] + h * m], [door[0] + door[2], door[1] + h * m]] : [[door[0] + w * m, door[1]], [door[0] + w * m, door[1] + door[3]]]; line(straight(moved(bar, 2, 4), false), '#000', 8); line(straight(bar, false), '#5a5054', 5); }
    ink([[door[0], door[1]], [door[0] + door[2], door[1]], [door[0] + door[2], door[1] + door[3]], [door[0], door[1] + door[3]]], { width: 10, colour: '#4a3c36', corners: true });
  }
  // Steps down to the door below.
  const [sw, sy] = [tall() ? 300 : 420, H - thick - 6];
  for (let k = 3; k >= 0; k--) slab(box(W / 2, sy - 12 - k * 25, sw - (3 - k) * 26 + 60, 26, 0, 1), blend('#5a4e48', '#94836c', k / 3), { dark: DARK });

  for (let i = 0; i < 110; i++) { const p = [rr(thick, W - thick), rr(thick, H - thick)]; if (apart(p, seal) > r * 1.25) rock(...p, rr(3, 9), '#7d7068', { dark: DARK }); }

  // The beast on its stand, between banners.
  const [bx, by, bs] = tall() ? [W / 2, 0.142 * H, 118] : [W / 2, 0.17 * H, 128];
  slab(wedge(bx, by - bs * 0.35, bs * 0.2, bs * 1.75, 0.25, Math.PI - 0.25), '#6d6054', { dark: DARK, width: 5 });
  slab(wedge(bx, by - bs * 0.35, bs * 0.2, bs * 1.5, 0.25, Math.PI - 0.25), '#857560', { dark: DARK, width: 4 });
  gargoyle(bx, by, bs);
  for (const side of [-1, 1]) {
    const px = bx + side * (tall() ? 365 : 455);
    const cloth = [[px - 38, thick - 34], [px + 38, thick - 34], [px + 41, thick + 142], [px, thick + 176], [px - 41, thick + 142]];
    fill(straight(moved(cloth, 12, 16)), 'rgba(0,0,0,.5)');
    fill(straight(cloth), '#7e1f22');
    inside(straight(cloth), () => { for (const k of [-24, 2, 26]) fill(straight(box(px + k, thick + 60, 11, 260, 0.03)), 'rgba(20,4,12,.34)'); line(straight(grown(cloth, 0.84)), '#c98b3e', 4); });
    for (const k of [-1, 1]) { const d = [[px, thick + 26], [px + k * 20, thick + 62], [px, thick + 100]]; fill(straight(d), k < 0 ? '#d79c4c' : '#94622c'); ink(d, { width: 2, colour: DARK, corners: true }); }
    ink(cloth, { width: 4, colour: DARK, corners: true });
  }
  // Pillars, fire bowls, chains to the seal, and those who came before.
  const pillars = tall() ? [[0.13, 0.27], [0.87, 0.27], [0.13, 0.63], [0.87, 0.63], [0.16, 0.86], [0.84, 0.86]] : [[0.12, 0.25], [0.88, 0.25], [0.12, 0.83], [0.88, 0.83], [0.29, 0.17], [0.71, 0.17], [0.29, 0.9], [0.71, 0.9]];
  for (const [u, v] of pillars) pillar(u * W, v * H, tall() ? 50 : 68);
  for (const side of [-1, 1]) chain([[x + side * r * 0.36, y - r * 0.12], [x + side * r * 0.8, y - r * 0.5], [x + side * r * (tall() ? 1.05 : 1.5), y - r * (tall() ? 0.95 : 0.62)], tall() ? [W / 2 + side * W * 0.38, 0.29 * H] : [W / 2 + side * W * 0.35, 0.27 * H]], 11);
  for (const [u, v, t] of tall() ? [[0.25, 0.9, 0.4], [0.3, 0.915, -0.6], [0.78, 0.76, 0.2], [0.12, 0.17, 0.5]] : [[0.2, 0.86, 0.4], [0.215, 0.9, -0.7], [0.8, 0.88, 0.3], [0.2, 0.13, 0.6], [0.93, 0.4, -0.3]]) skull(u * W, v * H, rr(18, 23), t);
  // Dark and cold, but warm around every fire.
  wash('#a598ac', 0.5);
  edges('#181024', 0.88, 0.45);
  glow(x, y, r * 1.9, '#ffae60', 0.5, 'soft-light');
  const fires = tall() ? [[0.12, 0.35], [0.88, 0.35], [0.12, 0.555], [0.88, 0.555], [0.3, 0.8], [0.7, 0.8]] : [[0.2, 0.3], [0.8, 0.3], [0.2, 0.76], [0.8, 0.76], [0.4, 0.93], [0.6, 0.93]];
  for (const [u, v] of fires) { glow(u * W, v * H, tall() ? 260 : 340, '#ff9440', 0.85, 'soft-light'); glow(u * W, v * H, 210, '#ff7a28', 0.3); brazier(u * W, v * H, tall() ? 27 : 33); }
  glow(x, y, r * 0.5, '#ff6a20', 0.26);
}

// ---------------------------------------------------------------- Temple

/** A broken column that lies on the ground: some drums in a row, the last ones further off. */
function lying(x, y, long, r, turn) {
  c.save(); c.translate(x, y); c.rotate(turn);
  const n = Math.round(long / (r * 1.5));
  let at = -long / 2;
  for (let i = 0; i < n; i++) {
    const w = (long / n) * rr(0.85, 1);
    const dy = i > n - 3 ? rr(-14, 14) : rr(-2, 2);
    const drum = box(at + w / 2, dy, w, r * 2, i > n - 3 ? rr(-0.16, 0.16) : 0, 2);
    fill(straight(moved(drum, 12, 22)), 'rgba(34,14,44,.42)');
    fill(straight(drum), vary('#d6b489', 0.05));
    inside(straight(drum), () => {
      for (let k = -4; k <= 4; k++) { const q = Math.sin((k / 4.6) * Math.PI / 2) * r; line(straight([[at - 9, dy + q], [at + w + 9, dy + q]], false), 'rgba(80,42,48,.55)', 2.6); line(straight([[at - 9, dy + q + 3.4], [at + w + 9, dy + q + 3.4]], false), 'rgba(255,240,206,.4)', 2.4); }
      fill(straight(box(at + w / 2, dy + r * 0.75, w * 1.3, r * 0.7)), 'rgba(60,24,58,.36)');
      fill(straight(box(at + w / 2, dy - r * 0.66, w * 1.3, r * 0.4)), 'rgba(255,240,200,.28)');
    });
    ink(drum, { width: 3.6, colour: '#33182a', corners: true });
    at += long / n + (i > n - 4 ? rr(5, 16) : 0);
  }
  c.restore();
}

/** What is left standing of a column: its square foot and a broken round top. */
function stump(x, y, r) {
  const foot = box(x, y, r * 2.5, r * 2.5, rr(-0.1, 0.1), 3);
  fill(straight(moved(foot, r * 0.5, r * 0.75)), 'rgba(34,14,44,.45)');
  slab(foot, '#c09a78', { dark: '#33182a', width: 3.6 });
  slab(blob(x, y, r * 1.1, r * 1.1, 0.01, 22), '#d3b087', { corners: false, dark: '#33182a', width: 3 });
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 2 * Math.PI; fill(smooth(blob(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93, r * 0.13, r * 0.13, 0, 8)), 'rgba(70,34,44,.55)'); }
  slab(blob(x - 2, y - 3, r * 0.78, r * 0.78, 0.09, 12), '#ecd0a0', { corners: false, dark: '#33182a', worn: 1 });
}

/** A ruined temple that has lost its roof, with evening sun across a round floor. */
export function temple() {
  c.fillStyle = '#5a4238';
  c.fillRect(0, 0, W, H);
  const mid = place([0.5, 0.5], [0.5, 0.46]);
  const [x, y] = mid;
  const r = tall() ? 350 : 430;
  const line3 = '#3a1e2c';
  // The floor: big flags of different sizes, laid askew, some gone.
  c.save(); c.translate(x, y); c.rotate(-0.62);
  const far = Math.hypot(W, H) * 0.62;
  const cell = 58;
  const used = new Set();
  const n = Math.ceil(far / cell);
  for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
    if (used.has(`${i},${j}`)) continue;
    let [w, h] = pick([[1, 1], [2, 1], [1, 2], [2, 2], [2, 1], [3, 2]]);
    while (w > 1 && used.has(`${i + w - 1},${j}`)) w--;
    for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) used.add(`${i + a},${j + b}`);
    const [px, py] = [(i + w / 2) * cell, (j + h / 2) * cell];
    const d = Math.hypot(px, py);
    if (d > far || d < r * 0.88 || R() < 0.035) continue;
    slab(box(px, py, w * cell - 5, h * cell - 5, 0, 3.4), pick(['#c49c78', '#b88e70', '#cfaa80', '#a98270']), { dark: line3, width: 3, worn: 0.6 });
  }
  c.restore();
  patches('#7d9440', { size: 120, from: 0.58, to: 0.63, alpha: 0.5, seed: 12, how: 'multiply', fine: 6 });
  // The round floor, two steps up: rings of stones around a sun, broken on one side.
  for (const [q, colour] of [[1.1, '#a5806a'], [1.03, '#caa67e']]) { const p = blob(x, y, r * q, r * q, 0.005, 44); fill(smooth(moved(p, 13, 20)), 'rgba(40,14,40,.5)'); fill(smooth(p), colour); ink(p, { width: 5, colour: line3 }); for (let i = 0; i < 46; i++) { const a = (i / 46) * 2 * Math.PI + rr(-0.02, 0.02); line(straight([[x + Math.cos(a) * r * (q - 0.07), y + Math.sin(a) * r * (q - 0.07)], [x + Math.cos(a) * r * q, y + Math.sin(a) * r * q]], false), fade(line3, 0.8), 2.4); } }
  const rings = 8;
  for (let k = 0; k < rings; k++) {
    const [r0, r1] = [r * (0.2 + (k / rings) * 0.77), r * (0.2 + ((k + 1) / rings) * 0.77)];
    const m = Math.round((2 * Math.PI * r1) / (k === 3 || k === 6 ? 34 : rr(58, 84)));
    const o = rr(0, 1);
    for (let i = 0; i < m; i++) {
      const a = ((i + 0.5 + o) / m) * 2 * Math.PI;
      const hole = apart([x + Math.cos(a) * r0, y + Math.sin(a) * r0], [x + r * 0.5, y + r * 0.02]) < r * 0.2 * (0.7 + 0.6 * R());
      if (hole) { rock(x + Math.cos(a) * (r0 + r1) / 2 + rr(-9, 9), y + Math.sin(a) * (r0 + r1) / 2 + rr(-9, 9), rr(9, 21), '#a8826e', { dark: line3 }); continue; }
      const own = k === 3 ? (i % 2 ? '#b5533a' : '#e6c58e') : k === 6 ? (i % 2 ? '#4a8a86' : '#e6c58e') : pick(['#e2bf8d', '#d8b080', '#ecd09c', '#caa078']);
      const off = R() < 0.07 ? rr(-7, 7) : 0;
      slab(moved(wedge(x, y, r0 + 1.5, r1 - 1.5, ((i + o) / m) * 2 * Math.PI + 1.6 / r1, ((i + 1 + o) / m) * 2 * Math.PI - 1.6 / r1), off, off), own, { dark: line3, width: 2.4, worn: 0.6 });
    }
  }
  fill(smooth(blob(x, y, r * 0.2, r * 0.2, 0, 26)), '#caa06c');
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI; const l = i % 2 ? 0.14 : 0.19; for (const side of [-1, 1]) { const pts = [[x, y], [x + Math.cos(a + side * 0.2) * r * 0.09, y + Math.sin(a + side * 0.2) * r * 0.09], [x + Math.cos(a) * r * l, y + Math.sin(a) * r * l]]; fill(straight(pts), side < 0 ? '#e9b04a' : '#b5632f'); ink(pts, { width: 1.8, colour: line3, corners: true, shake: 0.2 }); } }
  slab(blob(x, y, r * 0.065, r * 0.065, 0, 16), '#f4d68c', { corners: false, dark: line3 });
  // Long cracks, with moss and weeds in them.
  for (const [a0, a1] of [[0.1, 2.5], [-0.5, -2.2], [0.35, 1.2]]) { const pts = [[x + r * 0.5, y], ...[0.25, 0.5, 0.75, 1].map((m) => [mix(x + r * 0.5, x + Math.cos(a1) * r * 1.05, m) + rr(-28, 28), mix(y, y + Math.sin(a1) * r * 1.05, m) + rr(-28, 28) + a0])]; ink(pts, { width: 7, colour: '#2f1626', closed: false }); for (const p of along(pts, 30)) if (R() < 0.5) fill(smooth(blob(p[0], p[1], rr(6, 19), rr(5, 12), 0.4, 9)), fade('#7d9a35', 0.75)); }
  for (let i = 0; i < 120; i++) { const [px, py] = [rr(0, W), rr(0, H)]; if (apart([px, py], mid) > r * 1.08) { if (R() < 0.55) blades(px, py, rr(14, 26), pick(['#8fae3a', '#5f8a36', '#c2c94a'])); else rock(px, py, rr(5, 17), '#bb9478', { dark: line3 }); } }

  // The walls that still stand around it, two stones thick, with gaps where the ways in were.
  const [wx, wy] = tall() ? [W * 0.6, H * 0.53] : [W * 0.535, H * 0.56];
  /** A place on the wall: how far around (0 to 2 pi), and how far out. */
  const onWall = (a, q) => { const k = 1 / (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** 0.2; return [W / 2 + Math.cos(a) * wx * k * 0.93 * q, H / 2 + Math.sin(a) * wy * k * 0.92 * q]; };
  for (const [q0, q1, colour, dark] of [[0.86, 0.95, '#9a6f60', 0.3], [0.945, 1.05, '#b98a6e', 0], [1.05, 1.18, '#7d5a5a', 0.2]]) {
    const m = tall() ? 92 : 104;
    for (let i = 0; i < m; i++) {
      const a = (i / m) * 2 * Math.PI;
      if (noise(i * 0.12, q0 * 20, 6) < 0.3 + (q0 < 0.9 ? 0.16 : 0)) { if (R() < 0.6) rock(...onWall(a, rr(q0 - 0.06, q1)), rr(14, 34), '#a97f6c', { dark: line3, moss: R() < 0.4 ? '#8aa23a' : null }); continue; }
      const b = ((i + 0.96) / m) * 2 * Math.PI;
      const pts = [onWall(a, q0), onWall(b, q0), onWall(b, q1), onWall(a, q1)].map(([u, v]) => [u + rr(-3, 3), v + rr(-3, 3)]);
      fill(straight(moved(pts, 9, 15)), 'rgba(36,12,44,.45)');
      slab(pts, blend(colour, '#3a1e3a', dark * R()), { dark: line3, width: 3.4, worn: 0.8 });
    }
  }
  // Columns: some stand, two fell.
  for (const [u, v] of tall() ? [[0.14, 0.2], [0.5, 0.135], [0.86, 0.2], [0.13, 0.74], [0.87, 0.73], [0.62, 0.83]] : [[0.2, 0.2], [0.36, 0.13], [0.64, 0.13], [0.8, 0.2], [0.8, 0.8], [0.64, 0.88], [0.2, 0.62]]) stump(u * W, v * H, tall() ? 34 : 44);
  lying(...place([0.24, 0.85], [0.33, 0.83]), tall() ? 330 : 440, tall() ? 34 : 44, -0.3);
  lying(...place([0.87, 0.5], [0.8, 0.255]), tall() ? 240 : 330, tall() ? 30 : 40, tall() ? 0.5 : 1.25);

  // Light: a violet shade over everything, with the sun's way cut out of it. Then the sun itself.
  const sheet = new OffscreenCanvas(Math.ceil(W / 4), Math.ceil(H / 4));
  const pen = sheet.getContext('2d');
  pen.scale(0.25, 0.25);
  pen.fillStyle = '#7a64a4';
  pen.fillRect(0, 0, W, H);
  pen.globalCompositeOperation = 'destination-out';
  pen.filter = 'blur(2.5px)';
  const beam = tall() ? [[-0.05, 0.06], [0.22, 0.1], [0.98, 0.49], [0.72, 0.72], [0.4, 0.84], [-0.05, 0.6]] : [[-0.05, -0.1], [0.24, -0.1], [0.72, 0.52], [0.63, 0.84], [0.5, 1.1], [0.27, 1.1], [-0.05, 0.42]];
  pen.fill(straight(beam.map(([u, v]) => [u * W, v * H])));
  pen.globalCompositeOperation = 'source-over';
  pen.filter = 'blur(3px)';
  pen.fillStyle = 'rgba(122,100,164,.9)';
  // (Shadows of leaves that hang into the light.)
  for (let i = 0; i < 60; i++) { const [a, b] = tall() ? [rr(-0.05, 0.4), rr(0.05, 0.3)] : [rr(-0.05, 0.36), rr(-0.05, 0.36)]; pen.fill(smooth(blob(a * W, b * H, rr(12, 40), rr(9, 24), 0.4, 9))); }
  c.save(); c.globalCompositeOperation = 'multiply'; c.imageSmoothingQuality = 'high'; c.drawImage(sheet, 0, 0, W, H); c.restore();
  glow(...place([0.36, 0.42], [0.36, 0.4]), Math.min(W, H) * 0.95, '#ffd060', 0.62, 'soft-light');
  glow(...place([0.36, 0.42], [0.36, 0.4]), Math.min(W, H) * 0.8, '#ff9a2e', 0.2);

  // Trees that moved in, bright where the sun is on them.
  const sunny = [['#3d5a1f', '#93ad2c', '#e6e052'], ['#2f5426', '#79a02c', '#d3dc4a']];
  const shady = [['#1b3040', '#2f5a4e', '#5f8a56'], ['#22304a', '#3a5a5a', '#7a9a5c']];
  for (const [u, v, s, sun] of tall() ? [[0.03, 0.03, 165, 1], [0.3, 0.0, 120, 1], [0.95, 0.04, 170, 0], [0.02, 0.62, 120, 1], [0.0, 0.93, 170, 1], [0.27, 0.95, 120, 1], [0.98, 0.9, 165, 0], [1, 0.47, 90, 0], [0.7, 0.99, 105, 0]] : [[0.02, 0.05, 230, 1], [0.13, -0.01, 150, 1], [0.97, 0.05, 240, 0], [0.84, 0.0, 140, 0], [0.02, 0.93, 220, 1], [0.13, 0.98, 150, 1], [0.98, 0.95, 230, 0], [0.86, 1.0, 140, 0], [0.5, 0.0, 110, 0], [0.4, 1.0, 130, 1]]) tree(u * W, v * H, s, pick(sun ? sunny : shady), { ink: sun ? '#2a2418' : '#14142a' });
  edges('#3a2258', 0.8, 0.55);
}

// ---------------------------------------------------------------- Table

/**
 * Old boards of dark wood. Real boards show the tree's year rings as long lines that bend around knots.
 * So every board here gets a hilly landscape, very stretched along the board, with a steep hill at each
 * knot. The rings are its height lines, like those on a hiking map.
 */
export function table() {
  // The boards, from the top down: where each starts, how high it is, its shade, and its knots.
  const boards = [];
  for (let y = tall() ? -30 : -70; y < H;) {
    const high = tall() ? rr(150, 270) : rr(190, 330);
    const knots = Array.from({ length: pick(tall() ? [0, 0, 1, 1] : [0, 1, 1, 2]) }, () => ({ x: rr(0.04, 0.96) * W, y: y + high * rr(0.25, 0.75), size: rr(0.55, 1.25) }));
    boards.push({ y, high, knots, shade: rr(0.84, 1.1), red: rr(-0.035, 0.05), seed: Math.floor(rr(1, 9000)), lines: rr(6, 9) });
    y += high;
  }
  let b = boards[0];
  pixels((x, y, rgb) => {
    if (y < b.y || y >= b.y + b.high) b = boards.find((q) => y >= q.y && y < q.y + q.high) || boards[boards.length - 1];
    const s = b.seed;
    // The landscape, and how near the closest knot is.
    let hill = (y - b.y) / 120 + 2.3 * noise(x / 760, y / 105, s) + 0.5 * noise(x / 210, y / 34, s + 1) + 0.07 * noise(x / 40, y / 7, s + 2);
    let near = 0;
    for (const k of b.knots) {
      const [dx, dy] = [(x - k.x) / k.size, (y - k.y) / k.size];
      const wide = Math.exp(-((dx / 175) ** 2 + (dy / 52) ** 2));
      const core = Math.exp(-((dx / 27) ** 2 + (dy / 17) ** 2));
      hill += 1.5 * wide + 1.1 * core;
      near = Math.max(near, core);
    }
    // A ring gets slowly darker and then stops at once.
    const ring = hill * b.lines;
    const part = ring - Math.floor(ring);
    const late = part < 0.86 ? (part / 0.86) ** 2.4 : 1 - (part - 0.86) / 0.14;
    const strong = 0.35 + 0.65 * noise(Math.floor(ring) * 7.3, x / 900, s + 3);
    // Fibres: very long and thin; and pores, short dark dashes.
    const fibre = noise(x / 70, y / 1.5, s + 4) * 0.6 + noise(x / 22, y / 0.9, s + 5) * 0.4 - 0.5;
    const pore = Math.max(0, noise(x / 19, y / 1.25, s + 6) - 0.76) * 2.6;
    const broad = cloud(x / 420, y / 120, s + 7, 3) - 0.5;
    let light = b.shade * (1 - 0.3 * late * strong + 0.26 * fibre + 0.46 * broad - pore * 0.55);
    light *= 1 - 0.62 * near ** 1.4;
    // The gap to the next board: rounded edges into a dark line.
    const edge = Math.min(y - b.y, b.y + b.high - y) + 1.6 * (noise(x / 46, b.y, s + 8) - 0.5);
    if (edge < 9) light *= 0.42 + 0.58 * Math.min(1, Math.max(0, edge - 1.5) / 7.5);
    if (y - b.y > 3 && y - b.y < 7) light *= 1.1;
    if (edge < 2.6) light *= 0.2;
    rgb[0] = 142 * light * (1 + b.red);
    rgb[1] = (98 + 5 * fibre) * light * (1 - 0.05 * late);
    rgb[2] = 70 * light * (1 - b.red - 0.1 * late);
  });
  // Cracks through the knots, splits along the edges, holes of nails and worms, scratches.
  const deep = '#1a0d08';
  for (const { y, high, knots } of boards) {
    for (const k of knots) {
      const [a, l] = [pick([-1, 1]) * rr(0.35, 1), rr(24, 50) * k.size];
      const crack = [[-1, 0.04], [-0.7, -0.07], [-0.45, 0.07], [-0.2, -0.03], [0, 0.05], [0.3, -0.08], [0.55, 0.06], [0.8, -0.02], [1, 0.03]].map(([u, v]) => [k.x + (u * Math.cos(a) - v * Math.sin(a)) * l, k.y + (u * Math.sin(a) + v * Math.cos(a)) * l * 0.7]);
      ink(moved(crack, 1, 2.4), { width: 4, colour: 'rgba(226,170,112,.3)', closed: false });
      ink(crack, { width: 5 * k.size, colour: deep, closed: false, shake: 1.2 });
      fill(smooth(blob(k.x, k.y, 7 * k.size, 5 * k.size, 0.3, 9)), fade(deep, 0.85));
    }
    if (R() < 0.55) { const x = rr(0.1, 0.9) * W; const l = rr(50, 130); fill(smooth([[x - l, y + 1], [x - l * 0.3, y + rr(5, 9)], [x + l * 0.1, y + rr(8, 14)], [x + l * 0.4, y + 5], [x + l, y + 1], [x, y - 3]]), deep); }
    for (let i = 0; i < 3; i++) if (R() < 0.6) { const [px, py, r] = [rr(0, W), y + rr(0.15, 0.85) * high, rr(2, 4.6)]; glow(px, py, r * 4, deep, 0.5, 'multiply'); fill(smooth(blob(px, py, r, r * 0.85, 0.15, 8)), deep); }
    for (let i = 0; i < 4; i++) { const [px, py, l] = [rr(0, W), y + rr(0.1, 0.9) * high, rr(30, 190)]; ink([[px, py], [px + l * 0.5, py + rr(-5, 5)], [px + l, py + rr(-14, 14)]], { width: 1.8, colour: R() < 0.6 ? 'rgba(236,186,130,.22)' : 'rgba(26,12,8,.3)', closed: false }); }
  }
  // Rings that wet cups left, and lamp light from above.
  for (const [u, v, r] of tall() ? [[0.18, 0.83, 74], [0.9, 0.2, 66]] : [[0.13, 0.76, 92], [0.185, 0.82, 88], [0.7, 0.13, 84]]) for (let i = 0; i < 3; i++) ink(blob(u * W, v * H, r - i * 2.5, r - i * 2.5, 0.01, 30), { width: 6 - i * 1.5, colour: 'rgba(24,10,6,.2)', gaps: 0.25 });
  glow(W * 0.46, H * 0.36, Math.max(W, H) * 0.62, '#ffeedd', 0.6, 'soft-light');
  edges('#20130f', 0.9, 0.45);
}

// ---------------------------------------------------------------- Tavern

const OAK = '#2a1510';

/** Flames that lick upwards, from a wide red bottom to a small pale heart. */
function flames(x, y, s) {
  for (const [size, colour] of [[1, '#d2401a'], [0.8, '#f3761c'], [0.58, '#ffb431'], [0.34, '#fff0a8']]) {
    const tongues = [[-0.62, 0.62], [-0.34, 1.05], [0, 1.5], [0.32, 1.12], [0.62, 0.7]];
    const pts = [[x - s * size * 0.86, y + s * 0.2]];
    tongues.forEach(([dx, h], i) => {
      pts.push([x + (dx + rr(-0.05, 0.1)) * s * size, y + s * 0.2 - h * s * size * rr(0.92, 1.1)]);
      const n = tongues[i + 1];
      if (n) pts.push([x + ((dx + n[0]) / 2) * s * size, y + s * 0.2 - Math.min(h, n[1]) * s * size * 0.52]);
    });
    pts.push([x + s * size * 0.86, y + s * 0.2], [x + s * size * 0.4, y + s * (0.2 + 0.34 * size)], [x - s * size * 0.4, y + s * (0.2 + 0.34 * size)]);
    const p = new Path2D();
    // (Curves that lean on the tips, so those stay sharp.)
    pts.forEach((q, i) => { if (!i) { p.moveTo(...q); return; } const l = pts[i - 1]; p.quadraticCurveTo(mix(l[0], q[0], 0.5) + (i % 2 ? -1 : 1) * s * 0.05, mix(l[1], q[1], 0.35), ...q); });
    p.closePath();
    fill(p, colour);
  }
}

/** A mug of beer from above. */
function mug(x, y, s = 1) {
  const a = rr(0, 6.3);
  fill(smooth(blob(x + 4 * s, y + 5 * s, 11 * s, 11 * s, 0, 12)), 'rgba(12,4,6,.45)');
  line(smooth(blob(x + Math.cos(a) * 12 * s, y + Math.sin(a) * 12 * s, 6 * s, 5 * s, 0, 9)), OAK, 5.5 * s);
  line(smooth(blob(x + Math.cos(a) * 12 * s, y + Math.sin(a) * 12 * s, 6 * s, 5 * s, 0, 9)), '#b9a38c', 2.4 * s);
  slab(blob(x, y, 11 * s, 11 * s, 0, 12), '#9a6a40', { corners: false, dark: OAK, width: 2.4 });
  fill(smooth(blob(x, y, 7.6 * s, 7.6 * s, 0.08, 11)), pick(['#f6e2b4', '#e2a03a', '#f6e2b4']));
}
/** A plate with something to eat. */
function plate(x, y, s = 1) {
  const p = blob(x, y, 17 * s, 17 * s, 0.01, 16);
  fill(smooth(moved(p, 3, 5)), 'rgba(12,4,6,.45)');
  slab(p, '#c2ab8c', { corners: false, dark: OAK });
  line(smooth(blob(x, y, 12 * s, 12 * s, 0, 14)), 'rgba(60,30,20,.4)', 1.6);
  if (R() < 0.5) { const m = blob(x, y, 8 * s, 6 * s, 0.15, 9, rr(0, 3)); fill(smooth(m), '#8c4526'); ink(m, { width: 2, colour: OAK }); line(straight([[x + 5 * s, y], [x + 13 * s, y - 5 * s]], false), '#efe0c4', 3.4 * s); } else for (let i = 0; i < 4; i++) { const m = blob(x + rr(-6, 6) * s, y + rr(-6, 6) * s, 4.6 * s, 4 * s, 0.1, 8); fill(smooth(m), pick(['#c9913f', '#8aa04a', '#d9603a', '#e8c46a'])); ink(m, { width: 1.6, colour: OAK }); }
}
/** A twenty-sided die the size of a nut: somebody is playing here. */
function smallDie(x, y, r, colour) {
  const o = rr(0, 1);
  const hex = Array.from({ length: 6 }, (_, i) => [x + Math.cos(o + i * Math.PI / 3) * r, y + Math.sin(o + i * Math.PI / 3) * r]);
  fill(straight(moved(hex, 3, 4)), 'rgba(12,4,6,.5)');
  fill(straight(hex), colour);
  const inner = [0, 2, 4].map((i) => [mix(x, hex[i][0], 0.62), mix(y, hex[i][1], 0.62)]);
  fill(straight(inner), 'rgba(255,255,255,.3)');
  line(straight(inner), OAK, 1.4);
  for (const i of [0, 2, 4]) line(straight([inner[i / 2], hex[i]], false), OAK, 1.2);
  line(straight(hex), OAK, 2);
}

/** A chair from above; `turn` is the way it faces. */
function chair(x, y, turn, s = 1) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(s, s);
  fill(straight(box(5, 8, 48, 46)), 'rgba(12,4,6,.42)');
  slab([[-20, -21], [22, -18], [22, 18], [-20, 21]], '#8a532e', { dark: OAK, width: 3 });
  for (const k of [-8, 2, 11]) line(straight([[-17, k], [20, k * 0.9]], false), 'rgba(42,21,16,.45)', 1.6);
  slab(wedge(24, 0, 40, 53, Math.PI - 0.56, Math.PI + 0.56), '#a9693a', { dark: OAK, width: 3 });
  c.restore();
}

/** A round table with chairs. Its candle is put on the list `lit`, so that it can shine later. */
function roundTable(x, y, r, chairs, lit, set) {
  const o = rr(0, 6.3);
  for (let i = 0; i < chairs; i++) { const a = o + (i / chairs) * 2 * Math.PI + rr(-0.16, 0.16); const d = r * rr(1.12, 1.24); chair(x + Math.cos(a) * d, y + Math.sin(a) * d, a + Math.PI + rr(-0.15, 0.15), r / 82); }
  const top = blob(x, y, r, r, 0.006, 30);
  shadow(top, r * 0.12, r * 0.19, 0.5, '#0c0408');
  fill(smooth(top), '#a5673a');
  const lean = rr(-0.6, 0.6);
  inside(smooth(top), () => {
    c.save(); c.translate(x, y); c.rotate(lean);
    const board = r / 3.2;
    for (let q = -r; q < r; q += board) {
      fill(straight(box(0, q + board / 2, r * 2.1, board)), vary('#a5673a', 0.09));
      for (let i = 0; i < 4; i++) { const [a, b] = [rr(-r, r * 0.4), q + rr(3, board - 3)]; ink([[a, b], [a + r * 0.3, b + rr(-2, 2)], [a + r * rr(0.5, 0.9), b]], { width: 1.8, colour: 'rgba(58,26,16,.5)', closed: false }); }
      line(straight([[-r, q], [r, q]], false), OAK, 2.4);
    }
    c.restore();
    c.save(); c.translate(2, 3); line(smooth(top), 'rgba(255,214,150,.35)', 4); c.restore();
  });
  ink(top, { width: 4.4, colour: OAK });
  if (set) set(x, y, r);
  else for (let i = 0; i < chairs; i++) { const a = o + (i / chairs) * 2 * Math.PI + rr(-0.2, 0.2); const p = [x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62]; if (R() < 0.5) plate(...p, r / 90); else mug(...p, r / 82); if (R() < 0.5) mug(x + Math.cos(a + 0.55) * r * 0.66, y + Math.sin(a + 0.55) * r * 0.66, r / 86); }
  lit.push([x, y]);
}

/** A candle on a dish. */
function candle(x, y) {
  slab(blob(x, y, 13, 13, 0, 12), '#b08a44', { corners: false, dark: OAK });
  fill(smooth(blob(x, y, 7, 7, 0.06, 10)), '#fff1cc');
  leaf(x, y + 4, 15, -1.57, '#ffb838', '#c4521a', 0.3);
}

/** A woven rug with a border, a diamond and fringes. */
function rug(x, y, w, h, turn, [ground, border, light]) {
  c.save(); c.translate(x, y); c.rotate(turn);
  for (const side of [-1, 1]) for (let q = -h / 2 + 3; q < h / 2; q += 6) line(straight([[side * w / 2, q], [side * (w / 2 + 11), q + rr(-3, 3)]], false), '#c7a77a', 2.2);
  fill(straight(box(0, 0, w, h, 0, 2)), border);
  fill(straight(box(0, 0, w - 26, h - 26)), ground);
  for (const q of [16, 34]) line(straight(box(0, 0, w - q, h - q)), light, 2.2);
  for (let q = -w / 2 + 40; q < w / 2 - 25; q += 26) for (const side of [-1, 1]) fill(straight([[q - 7, side * (h / 2 - 27)], [q, side * (h / 2 - 34)], [q + 7, side * (h / 2 - 27)], [q, side * (h / 2 - 20)]]), light);
  for (const [m, col] of [[0.3, light], [0.24, border], [0.13, light]]) fill(straight([[-w * m, 0], [0, -h * m], [w * m, 0], [0, h * m]]), col);
  for (let q = -h / 2; q < h / 2; q += 4) line(straight([[-w / 2, q], [w / 2, q]], false), 'rgba(20,6,10,.13)', 1.2);
  ink(box(0, 0, w, h), { width: 3, colour: OAK, corners: true });
  c.restore();
}

/** A winding staircase: steps around a post, each one up a bit lighter, with a rail on the outside. */
function windingStairs(x, y, r, from) {
  shadow(blob(x, y, r * 1.02, r * 1.02, 0, 26), r * 0.09, r * 0.13, 0.6, '#0a0306');
  fill(smooth(blob(x, y, r, r, 0, 30)), '#160a0a');
  const n = 17;
  for (let i = 0; i < n; i++) {
    const [a0, a1] = [from + (i / n) * 5.55, from + ((i + 1) / n) * 5.55];
    const pts = wedge(x, y, r * 0.14, r * 0.96, a0, a1 + 0.02);
    slab(pts, blend('#7a4628', '#dc9a5c', i / (n - 1)), { dark: OAK, width: 3, worn: 0.3 });
    for (let k = 0; k < 2; k++) { const m = mix(a0, a1, rr(0.25, 0.8)); ink([[x + Math.cos(m) * r * 0.3, y + Math.sin(m) * r * 0.3], [x + Math.cos(m) * r * 0.9, y + Math.sin(m) * r * 0.9]], { width: 1.7, colour: 'rgba(42,21,16,.5)', closed: false }); }
  }
  for (const [w, col] of [[15, OAK], [9, '#a9693a'], [3, '#d99a5c']]) line(straight(Array.from({ length: 40 }, (_, i) => [x + Math.cos(from + 0.3 + i * 0.135) * r, y + Math.sin(from + 0.3 + i * 0.135) * r]), false), col, w);
  for (let i = 0; i < 12; i++) { const a = from + 0.3 + i * 0.475; slab(blob(x + Math.cos(a) * r, y + Math.sin(a) * r, 9, 9, 0, 9), '#8a532e', { corners: false, dark: OAK }); }
  slab(blob(x, y, r * 0.15, r * 0.15, 0, 14), '#b9763f', { corners: false, dark: OAK, width: 3.4 });
  slab(blob(x, y, r * 0.075, r * 0.075, 0, 12), '#e0a263', { corners: false, dark: OAK });
}

/** A bottle that stands on a shelf, seen from the front. */
function bottle(x, y, h, colour) {
  const w = h * 0.36;
  const pts = [[x - w / 2, y], [x - w / 2, y - h * 0.55], [x - w * 0.18, y - h * 0.72], [x - w * 0.18, y - h], [x + w * 0.18, y - h], [x + w * 0.18, y - h * 0.72], [x + w / 2, y - h * 0.55], [x + w / 2, y]];
  fill(straight(pts), colour);
  line(straight([[x - w * 0.24, y - h * 0.1], [x - w * 0.24, y - h * 0.5]], false), 'rgba(255,244,210,.55)', 2.4);
  fill(straight(box(x + w * 0.04, y - h * 0.3, w * 0.62, h * 0.2)), 'rgba(240,220,176,.8)');
  ink(pts, { width: 2.2, colour: OAK, corners: true });
}

/** The end of a keg on its side, with a tap. */
function keg(x, y, r) {
  slab(blob(x, y, r, r, 0, 18), '#6d4026', { corners: false, dark: OAK, width: 3.4 });
  const lid = blob(x, y, r * 0.8, r * 0.8, 0, 18);
  fill(smooth(lid), '#b27743');
  inside(smooth(lid), () => { for (let q = -r; q < r; q += r * 0.36) line(straight([[x - r, y + q], [x + r, y + q]], false), 'rgba(42,21,16,.75)', 2); });
  ink(lid, { width: 2.4, colour: OAK });
  slab(box(x, y + r * 0.5, r * 0.18, r * 0.5, 0, 0.5), '#d9a441', { dark: OAK, width: 2 });
  slab(box(x, y + r * 0.34, r * 0.5, r * 0.15, 0, 0.5), '#d9a441', { dark: OAK, width: 2 });
}

/** The wall behind the bar: shelves full of bottles over a row of kegs. Its top left corner is at x, y. */
function shelves(x, y, w) {
  slab(box(x + w / 2, y + 60, w, 132, 0, 1), '#4c2a1a', { dark: OAK, width: 4, worn: 0.1 });
  for (const [dy, h] of [[44, 34], [118, 0]]) {
    for (let q = x + 18; q < x + w - 14;) {
      if (h) { if (R() < 0.86) bottle(q, y + dy, h * rr(0.75, 1.05), pick(['#3f7a4a', '#7d2a2c', '#c98a2e', '#3c6a86', '#6a3f7a', '#d9c79a'])); q += rr(15, 24); } else { keg(q + 14, y + dy - 34, 29); q += 68; }
    }
    slab(box(x + w / 2, y + dy + 5, w + 8, 11, 0, 1), '#9a5f36', { dark: OAK, width: 2.6 });
  }
  for (const q of [0, 1]) slab(box(x + w * q, y + 58, 15, 142, 0, 1), '#8a532e', { dark: OAK });
}

/** The top of the bar: long boards with mugs, bottles and a bowl on them. `pts`: from end to end, `wide`: how deep it is. */
function counter(pts, wide) {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const [long, turn] = [apart(a, b) + wide, Math.atan2(b[1] - a[1], b[0] - a[0])];
    c.save(); c.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); c.rotate(turn);
    fill(straight(box(9, 20, long, wide)), 'rgba(10,3,6,.55)');
    slab(box(0, 0, long, wide, 0, 1), '#7a4526', { dark: OAK, width: 4.4 });
    for (let k = 0; k < 3; k++) slab(box(0, -wide / 2 + 9 + (k + 0.5) * ((wide - 18) / 3), long - 16, (wide - 18) / 3 - 1, 0, 0.8), '#bb7841', { dark: OAK, width: 1.8, worn: 0.3 });
    for (let k = 0; k < long / 26; k++) { const [u, v] = [rr(-long / 2 + 12, long / 2 - 90), rr(-wide / 2 + 12, wide / 2 - 12)]; ink([[u, v], [u + 30, v + rr(-2, 2)], [u + rr(50, 80), v]], { width: 1.7, colour: 'rgba(58,26,16,.5)', closed: false }); }
    c.restore();
    for (let d = 30; d < long - wide; d += rr(38, 82)) { const m = d / (long - wide); const p = [mix(a[0], b[0], m) + rr(-12, 12), mix(a[1], b[1], m) + rr(-14, 14)]; if (R() < 0.75) mug(...p, 1); else plate(...p, 0.95); }
  }
}

/** A lute that leans on something. */
function lute(x, y, s, turn) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(s, s);
  const body = [[0, -34], [21, -18], [31, 10], [21, 36], [0, 44], [-21, 36], [-31, 10], [-21, -18]];
  fill(smooth(moved(body, 6, 9)), 'rgba(12,4,6,.5)');
  slab(box(0, -70, 11, 88, 0, 0.5), '#5a2f1c', { dark: OAK });
  slab(box(0, -120, 19, 20, 0, 1), '#7a4526', { dark: OAK });
  slab(body, '#cf8d49', { corners: false, dark: OAK, width: 3.4 });
  fill(smooth(blob(0, 4, 9.5, 9.5, 0, 14)), '#2a110c');
  line(smooth(blob(0, 4, 12.5, 12.5, 0, 14)), '#7a3f20', 2.4);
  slab(box(0, 29, 25, 5, 0, 0.4), '#5a2f1c', { dark: OAK, width: 1.6 });
  for (const k of [-3, -1, 1, 3]) line(straight([[k, 29], [k * 0.8, -112]], false), 'rgba(255,240,206,.75)', 0.9);
  c.restore();
}

/** An evening in a tavern: a round hearth in the middle, the bar, a winding staircase, and a table where they play. */
export function tavern() {
  c.fillStyle = '#5f3a26';
  c.fillRect(0, 0, W, H);
  const hearth = place([0.5, 0.5], [0.5, 0.445]);
  const [x, y] = hearth;
  // The floor: long boards side by side, with nails where they end.
  const board = 47;
  for (let q = 0; q < W; q += board) for (let d = -rr(0, 400); d < H;) {
    const long = rr(230, 520);
    const pts = box(q + board / 2, d + long / 2, board - 1.6, long - 1.6, 0, 0.8);
    slab(pts, pick(['#8a5a3a', '#7d5034', '#946241', '#865538']), { dark: OAK, width: 2.4, worn: 0.35, light: 0.13, spread: 0.07 });
    inside(straight(pts), () => {
      for (let i = 0; i < 6; i++) { const [a, b] = [q + rr(6, board - 6), d + rr(0, long)]; ink([[a, b], [a + rr(-3, 3), b + 40], [a, b + rr(70, 150)]], { width: 1.8, colour: 'rgba(48,22,16,.5)', closed: false }); }
      if (R() < 0.3) { const [a, b] = [q + board * rr(0.35, 0.65), d + long * rr(0.2, 0.8)]; for (const k of [1, 0.6, 0.25]) line(smooth(blob(a, b, 9 * k, 17 * k, 0.05, 10)), 'rgba(48,22,16,.6)', 1.8); }
    });
    for (const k of [-1, 1]) for (const e of [9, long - 9]) fill(smooth(blob(q + board / 2 + k * 12, d + e, 2.2, 2.2, 0, 6)), OAK);
    d += long;
  }
  patches('#2f1812', { size: 240, from: 0.5, to: 0.72, alpha: 0.4, seed: 9, how: 'multiply' });

  // The walls: boards between heavy beams, windows, the door.
  const thick = tall() ? 40 : 58;
  for (let i = 0; i < 8; i++) { c.strokeStyle = 'rgba(12,4,6,.13)'; c.lineWidth = 14 + i * 15; c.strokeRect(thick, thick, W - 2 * thick, H - 2 * thick); }
  for (const [a, b] of [[[0, thick / 2], [W, thick / 2]], [[0, H - thick / 2], [W, H - thick / 2]], [[thick / 2, 0], [thick / 2, H]], [[W - thick / 2, 0], [W - thick / 2, H]]]) {
    const across = a[1] === b[1];
    slab(box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, across ? W : thick, across ? thick : H, 0, 0), '#5c3420', { dark: OAK, width: 5, worn: 0 });
    for (const k of [-0.2, 0.2]) ink(across ? [[0, a[1] + k * thick], [W / 2, a[1] + k * thick + 2], [W, a[1] + k * thick]] : [[a[0] + k * thick, 0], [a[0] + k * thick + 2, H / 2], [a[0] + k * thick, H]], { width: 3, colour: 'rgba(42,21,16,.7)', closed: false });
    const n = Math.round((across ? W : H) / (tall() ? 240 : 300));
    for (let i = 0; i <= n; i++) slab(box(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n), thick * 1.22, thick * 1.22, 0, 1.5), '#99603a', { dark: OAK, width: 4 });
  }
  const windows = tall() ? [[0, 0.33], [1, 0.565], [0, 0.69]] : [[0, 0.3], [0, 0.7], [1, 0.7]];
  for (const [u, v] of windows) {
    const [px, py] = [u ? W - thick / 2 : thick / 2, v * H];
    slab(box(px, py, thick * 0.9, 128, 0, 1), '#99603a', { dark: OAK });
    for (const k of [-1, 0, 1]) { fill(straight(box(px, py + k * 38, thick * 0.55, 32)), '#7fa8d8'); line(straight(box(px, py + k * 38, thick * 0.55, 32)), OAK, 3); }
  }
  const [dx, dy] = [W * 0.5, H - thick / 2];
  slab(box(dx, dy, 190, thick * 1.1, 0, 1), '#3b2014', { dark: OAK, width: 5 });
  planks([dx - 82, dy], [dx + 82, dy], thick * 0.8, '#a9693a', { board: 27, dark: OAK });
  rug(dx, H - thick - 48, 170, 72, 0, ['#5d6b52', '#39443a', '#a9b08a']);

  const lit = [];
  // The bar with its shelves, stools in front.
  const [bx, bw] = tall() ? [66, 500] : [330, 860];
  shelves(bx, thick + 6, bw);
  const front = thick + (tall() ? 262 : 285);
  counter([[bx + bw + 62, thick + 40], [bx + bw + 62, front], [bx + 12, front]], 68);
  for (let i = 0; i < (tall() ? 5 : 7); i++) { const [px, py] = [bx + 60 + i * (tall() ? 112 : 124) + rr(-9, 9), front + 80 + rr(-7, 7)]; const p = blob(px, py, 25, 25, 0, 16); shadow(p, 7, 11, 0.5, '#0c0408'); slab(p, '#a9693a', { corners: false, dark: OAK, width: 3.4 }); line(smooth(blob(px, py, 17, 17, 0, 14)), 'rgba(42,21,16,.45)', 1.8); ink([[px - 18, py - 4], [px, py - 2], [px + 18, py - 5]], { width: 1.8, colour: 'rgba(42,21,16,.55)', closed: false }); }
  // (The first light is the lamp beside the stairs.)
  const lamp = tall() ? [W - 66, 350] : [W - 92, 500];
  lit.push(lamp, [bx + 150, front], [bx + bw - 90, front]);
  // The stairs in the other corner.
  const [sx, sy, sr] = tall() ? [W - 158, 190, 118] : [W - 268, 268, 200];
  windingStairs(sx, sy, sr, tall() ? 1.9 : 2.1);
  // A small stage with a lute, a drum and a stool.
  const [tx, ty, tw, th] = tall() ? [205, H - 208, 320, 280] : [262, H - 242, 400, 352];
  fill(straight(box(tx + 13, ty + 18, tw, th)), 'rgba(12,4,6,.55)');
  for (let q = 0; q < Math.round(th / 35); q++) slab(box(tx, ty - th / 2 + (q + 0.5) * (th / Math.round(th / 35)), tw, th / Math.round(th / 35) - 1, 0, 1), '#ad6c3c', { dark: OAK, width: 2.6 });
  ink(box(tx, ty, tw, th), { width: 7, colour: OAK, corners: true });
  const mat = blob(tx, ty, tw * 0.37, th * 0.36, 0, 30);
  for (const [m, col] of [[1, '#5b1f2a'], [0.88, '#c9974e'], [0.8, '#8a2f34'], [0.48, '#c9974e'], [0.4, '#2f4a5c']]) fill(smooth(grown(mat, m)), col);
  ink(mat, { width: 3, colour: OAK });
  lute(tx - tw * 0.15, ty + 14, tall() ? 0.95 : 1.2, -0.5);
  const drum = blob(tx + tw * 0.21, ty - th * 0.12, tall() ? 38 : 48, tall() ? 38 : 48, 0, 20);
  shadow(drum, 9, 13, 0.5, '#0c0408'); slab(drum, '#8c2f2c', { corners: false, dark: OAK, width: 4 }); slab(grown(drum, 0.78), '#ecd9b4', { corners: false, dark: OAK, width: 3 });
  for (const k of [-0.4, 0.5]) line(straight([[tx + tw * 0.21 - 26, ty - th * 0.12 + k * 22], [tx + tw * 0.21 + 22, ty - th * 0.12 - k * 26]], false), OAK, 7);
  for (const k of [-0.4, 0.5]) line(straight([[tx + tw * 0.21 - 26, ty - th * 0.12 + k * 22], [tx + tw * 0.21 + 22, ty - th * 0.12 - k * 26]], false), '#d9a566', 3.6);
  lit.push([tx - tw * 0.42, ty - th * 0.4], [tx + tw * 0.42, ty + th * 0.4]);

  // Rugs, then tables on and around them.
  const red = ['#8a2f2c', '#4e1a24', '#d9a45a'];
  const blue = ['#2f5162', '#1d3040', '#c9a468'];
  for (const [u, v, w, h, t, set] of tall() ? [[0.74, 0.66, 300, 190, 0.12, blue], [0.2, 0.56, 190, 130, -0.4, red]] : [[0.755, 0.735, 430, 270, -0.08, blue], [0.33, 0.6, 270, 175, 0.35, red], [0.66, 0.335, 230, 150, -0.3, red]]) rug(u * W, v * H, w, h, t, set);
  /** The table where they play: a map, dice, and cards. */
  const game = (px, py, r) => {
    c.save(); c.translate(px, py); c.rotate(-0.2);
    const sheet = box(0, 4, r * 1.12, r * 0.8, 0, 2);
    slab(sheet, '#e4c88e', { dark: OAK, width: 2 });
    for (let i = 0; i < 6; i++) line(straight([[-r * 0.56 + i * r * 0.19, -r * 0.36], [-r * 0.56 + i * r * 0.19, r * 0.44]], false), 'rgba(90,50,26,.3)', 1);
    ink(blob(-r * 0.1, 0, r * 0.3, r * 0.22, 0.25, 12), { width: 2.2, colour: '#6b3a1c' });
    for (const [u, v] of [[-0.2, 0], [-0.05, -0.08], [0.02, 0.1]]) ink([[u * r - 6, v * r + 5], [u * r, v * r - 6], [u * r + 6, v * r + 5]], { width: 2, colour: '#6b3a1c', closed: false });
    c.restore();
    smallDie(px + r * 0.36, py + r * 0.4, 12, '#d8443f'); smallDie(px + r * 0.1, py + r * 0.56, 11, '#4a86d8'); smallDie(px - r * 0.52, py + r * 0.28, 11, '#58b06a'); smallDie(px + r * 0.6, py - r * 0.12, 12, '#a45ad0');
    for (const [a, d] of [[2.6, 0.72], [-1.2, 0.74], [0.5, 0.76], [-2.3, 0.72]]) mug(px + Math.cos(a) * r * d, py + Math.sin(a) * r * d, r / 105);
  };
  const tables = tall()
    ? [[0.75, 0.655, 88, 5, game], [0.17, 0.35, 66, 3], [0.85, 0.32, 66, 3], [0.18, 0.585, 68, 3], [0.55, 0.8, 74, 4], [0.86, 0.82, 66, 3], [0.17, 0.745, 58, 3]]
    : [[0.755, 0.73, 122, 5, game], [0.1, 0.42, 88, 4], [0.285, 0.44, 88, 4], [0.36, 0.76, 92, 4], [0.7, 0.33, 88, 4], [0.92, 0.5, 86, 3], [0.6, 0.8, 80, 3], [0.925, 0.845, 84, 3]];
  for (const [u, v, r, n, set] of tables) roundTable(u * W, v * H, r, n, lit, set);
  for (const [u, v] of tall() ? [[0.07, 0.235], [0.075, 0.262], [0.94, 0.42], [0.935, 0.445], [0.93, 0.93], [0.87, 0.945]] : [[0.05, 0.085], [0.05, 0.145], [0.095, 0.085], [0.045, 0.21], [0.71, 0.075], [0.745, 0.08], [0.72, 0.13]]) barrel(u * W, v * H, rr(26, 33));

  // The hearth: two rings of field stones around embers and logs.
  const r = tall() ? 138 : 176;
  fill(smooth(blob(x, y, r * 1.14, r * 1.14, 0.03, 26)), 'rgba(14,5,6,.6)');
  for (const [q, n, size, colour] of [[0.96, 21, 0.165, '#8b8078'], [0.71, 17, 0.135, '#a8978a']]) for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI + rr(-0.03, 0.03); const p = blob(x + Math.cos(a) * r * q, y + Math.sin(a) * r * q, r * size * rr(0.75, 0.9), r * size * rr(0.85, 1.02), 0.09, 10, a); slab(p, colour, { corners: false, dark: '#1d1114', width: 4, spread: 0.16 }); }
  fill(smooth(blob(x, y, r * 0.57, r * 0.57, 0.03, 22)), '#1c0c0a');
  for (let i = 0; i < 90; i++) { const [a, d] = [rr(0, 6.3), Math.sqrt(R()) * r * 0.53]; const p = blob(x + Math.cos(a) * d, y + Math.sin(a) * d, rr(5, 11), rr(4, 9), 0.2, 7); fill(smooth(p), pick(['#3a1a14', '#6a2614', '#c4481a', '#f0801f', '#2a1210'])); }
  for (let i = 0; i < 6; i++) { const a = 0.4 + (i / 6) * 2 * Math.PI; slab(box(x + Math.cos(a) * r * 0.26, y + Math.sin(a) * r * 0.26 + 8, r * 0.46, r * 0.115, a, 1.5), '#5c3220', { dark: '#160a0a', width: 3 }); }

  // Evening: brown shade, moonlight at the windows, and everything warm that burns.
  wash('#a88a86', 0.55);
  edges('#1c0c12', 0.9, 0.42);
  for (const [u, v] of windows) { const px = u ? W - thick : thick; glow(px + (u ? -90 : 90), v * H + 20, 210, '#7fa6e8', 0.5, 'soft-light'); glow(px + (u ? -40 : 40), v * H + 6, 130, '#6f94dc', 0.3); }
  glow(x, y, Math.min(W, H) * 0.95, '#ff9a3c', 0.85, 'soft-light');
  glow(x, y, Math.min(W, H) * 0.5, '#ff7a22', 0.4);
  glow(...(tall() ? [W - 158, 190, 170] : [W - 268, 268, 290]), '#ffb060', 0.6, 'soft-light');
  for (const [px, py] of lit) { glow(px, py, 210, '#ffab4a', 0.75, 'soft-light'); glow(px, py, 95, '#ff9a38', 0.42); candle(px, py); }
  glow(x, y, r * 1.1, '#ff8a2a', 0.5);
  flames(x, y + r * 0.12, r * 0.4);
  for (let i = 0; i < 40; i++) { const [a, d] = [rr(0, 6.3), rr(0.3, 1.5) * r]; glow(x + Math.cos(a) * d, y + Math.sin(a) * d - 20, rr(4, 8), '#ffc05a', 0.9); }
}

/** All of them, by the name of their file. The seed decides everything that is left to chance. */
const SCENES = { map: [map, 11], forest: [forest, 5], town: [town, 23], dungeon: [dungeon, 8], temple: [temple, 14], table: [table, 31], tavern: [tavern, 6] };

/** Draws a scenery on a new canvas: wide (2400 by 1500 units) or tall (960 by 1920), at `scale` pixels per unit. */
export function draw(id, high, scale) {
  const [w, h] = high ? [960, 1920] : [2400, 1500];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w * scale, h * scale];
  const pen = canvas.getContext('2d');
  pen.scale(scale, scale);
  const [scene, seed] = SCENES[id];
  begin(pen, w, h, seed);
  scene();
  return canvas;
}
