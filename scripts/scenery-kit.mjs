// The drawing tools behind the sceneries: chance that can be repeated, clouds of colour, ink lines that
// swell and thin like a pen's, and the things several sceneries share (stones, trees, leaves, light).
// This runs in a browser, on a canvas. The sceneries themselves are in scenery-art.mjs.

/** What is drawn on: the pen (a canvas context) and the size of the picture in drawing units. */
export let c, W, H;
let state = 1;

/** Starts a new picture. The same seed always gives the same picture. */
export function begin(pen, width, height, seed) { [c, W, H, state] = [pen, width, height, seed]; }

/** The next random number from 0 to 1 (a small, well known generator called mulberry32). */
export function R() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** A random number from a to b. */
export const rr = (a, b) => a + (b - a) * R();
/** One of a list. */
export const pick = (list) => list[Math.floor(R() * list.length)];
/** Part m of the way from a to b. */
export const mix = (a, b, m) => a + (b - a) * m;

/** A colour (#rrggbb) as its three numbers. */
const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Part m of the way from one colour to another, as #rrggbb. */
export const blend = (a, b, m) => {
  const [p, q] = [parts(a), parts(b)];
  return `#${p.map((v, i) => Math.round(Math.max(0, Math.min(255, mix(v, q[i], m)))).toString(16).padStart(2, '0')).join('')}`;
};
/** A colour with see-throughness. */
export const fade = (hex, alpha) => `rgba(${parts(hex).join(',')},${alpha})`;
/** The same colour, by chance a little lighter or darker. */
export const vary = (hex, much = 0.12) => { const m = rr(-much, much); return blend(hex, m > 0 ? '#ffffff' : '#000000', Math.abs(m)); };

/** A random number that belongs to a grid point. */
const at = (x, y, seed) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise: random numbers on a grid, flowing into each other in between. */
export function noise(x, y, seed = 1) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((f) => f * f * (3 - 2 * f));
  return mix(mix(at(i, j, seed), at(i + 1, j, seed), u), mix(at(i, j + 1, seed), at(i + 1, j + 1, seed), u), v);
}
/** Noise with finer and finer detail on top, still from 0 to 1. */
export function cloud(x, y, seed = 1, fine = 5) {
  let [sum, size, all] = [0, 1, 0];
  for (let k = 0; k < fine; k++) { sum += noise(x * 2 ** k, y * 2 ** k, seed + k) * size; all += size; size /= 2; }
  return sum / all;
}

/** Lays patches of a colour over the picture. `from` and `to`: at which height of the noise a patch starts and is full. */
export function patches(colour, { size = 200, from = 0.45, to = 0.65, alpha = 1, seed = 7, how = 'source-over', fine = 5 } = {}) {
  const small = 3;
  const [w, h] = [Math.ceil(W / small), Math.ceil(H / small)];
  const sheet = new OffscreenCanvas(w, h);
  const pen = sheet.getContext('2d');
  const data = pen.createImageData(w, h);
  const [r, g, b] = parts(colour);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const m = Math.max(0, Math.min(1, (cloud((x * small) / size, (y * small) / size, seed, fine) - from) / (to - from)));
    data.data[i] = r; data.data[i + 1] = g; data.data[i + 2] = b; data.data[i + 3] = 255 * alpha * m * m * (3 - 2 * m);
  }
  pen.putImageData(data, 0, 0);
  c.save();
  c.globalCompositeOperation = how;
  c.imageSmoothingQuality = 'high';
  c.drawImage(sheet, 0, 0, w * small, h * small);
  c.restore();
}

/** Colours every pixel by itself. `colour` gets a place in drawing units and writes red, green and blue (0 to 255) in the list it is given. */
export function pixels(colour) {
  const { width, height } = c.canvas;
  const data = c.createImageData(width, height);
  const rgb = [0, 0, 0];
  for (let j = 0, i = 0; j < height; j++) for (let k = 0; k < width; k++, i += 4) {
    colour((k / width) * W, (j / height) * H, rgb);
    data.data[i] = rgb[0]; data.data[i + 1] = rgb[1]; data.data[i + 2] = rgb[2]; data.data[i + 3] = 255;
  }
  c.putImageData(data, 0, 0);
}

// ---- Shapes: lists of points

/** A smooth line through points, as a path. */
export function smooth(pts, closed = true) {
  const p = new Path2D();
  const n = pts.length;
  /** The middle between a point and the next. */
  const half = (i) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  if (closed) { p.moveTo(...half(0)); for (let i = 1; i <= n; i++) p.quadraticCurveTo(...pts[i % n], ...half(i)); p.closePath(); return p; }
  p.moveTo(...pts[0]);
  for (let i = 1; i < n - 1; i++) p.quadraticCurveTo(...pts[i], ...half(i));
  p.lineTo(...pts[n - 1]);
  return p;
}
/** Straight lines through points, as a path. */
export function straight(pts, closed = true) {
  const p = new Path2D();
  pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)));
  if (closed) p.closePath();
  return p;
}
/** A round shape that isn't quite round. `rough`: how uneven, `n`: how many points. */
export function blob(x, y, rx, ry = rx, rough = 0.12, n = 14, turn = 0) {
  const waves = [2, 3, 5].map((k) => [k, rr(0, 7), rr(0.4, 1) / k]);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    const r = 1 + rough * (waves.reduce((s, [k, o, h]) => s + Math.sin(a * k + o) * h * 1.6, 0) + rr(-0.5, 0.5));
    const [px, py] = [Math.cos(a) * rx * r, Math.sin(a) * ry * r];
    return [x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)];
  });
}
/** Points at even distances along a line, following its curve. */
export function along(pts, step = 6, closed = false) {
  const list = closed ? [...pts, pts[0], pts[1]] : pts;
  const out = [];
  for (let i = 0; i < list.length - 1; i++) {
    const [p0, p1, p2, p3] = [list[i - 1] || list[i], list[i], list[i + 1], list[i + 2] || list[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t ** 3)));
    }
  }
  if (!closed) out.push(list[list.length - 1]);
  return out;
}
/** A box, turned, with corners that are a little off. */
export function box(x, y, w, h, turn = 0, off = 0) {
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => {
    const [px, py] = [a + rr(-off, off), b + rr(-off, off)];
    return [x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)];
  });
}
/** A piece of a ring, between two distances and two angles. */
export function wedge(x, y, r0, r1, a0, a1) {
  const n = Math.max(2, Math.ceil(((a1 - a0) * r1) / 14));
  /** One edge of the piece. */
  const edge = (r) => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(mix(a0, a1, i / n)) * r, y + Math.sin(mix(a0, a1, i / n)) * r]);
  return [...edge(r1), ...edge(r0).reverse()];
}
/** The points, moved. */
export const moved = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
/** The points, grown (or shrunk) from their middle. */
export function grown(pts, by) {
  const m = [0, 1].map((d) => pts.reduce((s, p) => s + p[d], 0) / pts.length);
  return pts.map((p) => [mix(m[0], p[0], by), mix(m[1], p[1], by)]);
}

// ---- Putting them on the picture

/** Fills a path. */
export function fill(path, colour, how) {
  if (how) { c.save(); c.globalCompositeOperation = how; }
  c.fillStyle = colour;
  c.fill(path);
  if (how) c.restore();
}
/** Draws only inside a path for a while. */
export function inside(path, draw) { c.save(); c.clip(path); draw(); c.restore(); }
/** An even line. */
export function line(path, colour, width = 2) { c.strokeStyle = colour; c.lineWidth = width; c.lineJoin = c.lineCap = 'round'; c.stroke(path); }

/**
 * An ink line: it swells and thins the way a pen does, and shakes a little. It is drawn as one long thin
 * shape, with the points of its left side going there and those of its right side coming back.
 */
export function ink(pts, { width = 3, colour = '#1d1420', closed = true, shake = 0.7, corners = false, gaps = 0 } = {}) {
  const line = corners ? steps(pts, 7, closed) : along(pts, 6, closed);
  const [left, right] = [[], []];
  const o = rr(0, 900);
  c.fillStyle = colour;
  /** Fills what there is of the line so far. */
  const flush = () => { if (left.length > 1) c.fill(straight([...left, ...right.reverse()])); left.length = right.length = 0; };
  line.forEach((p, i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
    const end = closed ? 1 : Math.min(1, (Math.min(i, line.length - 1 - i) + 0.4) / 4);
    const w = width * (0.25 + 0.75 * noise(o + i * 0.16, 1)) * end;
    const s = (noise(o + i * 0.35, 9) - 0.5) * 2 * shake;
    if (gaps && noise(o + i * 0.22, 5) < gaps) { flush(); return; }
    left.push([p[0] + nx * (s + w / 2), p[1] + ny * (s + w / 2)]);
    right.push([p[0] + nx * (s - w / 2), p[1] + ny * (s - w / 2)]);
  });
  flush();
}
/** Points at even distances along straight lines. */
function steps(pts, step, closed) {
  const list = closed ? [...pts, pts[0]] : pts;
  const out = [list[0]];
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]);
  }
  return out;
}
/** Short pen strokes next to each other, for shade. Draw them inside a shape. */
export function hatch(x, y, r, { turn = -0.8, gap = 7, colour = 'rgba(20,12,20,.35)', width = 1.6, long = 0.7 } = {}) {
  for (let d = -r; d < r; d += gap * rr(0.7, 1.3)) {
    const half = Math.sqrt(r * r - d * d) * long * rr(0.5, 1);
    const [mx, my] = [x - Math.sin(turn) * d + rr(-4, 4), y + Math.cos(turn) * d + rr(-4, 4)];
    const [dx, dy] = [Math.cos(turn) * half, Math.sin(turn) * half];
    ink([[mx - dx, my - dy], [mx + rr(-2, 2), my + rr(-2, 2)], [mx + dx, my + dy]], { width, colour, closed: false });
  }
}

// ---- Light

/** A round glow. */
export function glow(x, y, r, colour, alpha = 0.5, how = 'screen', ry = r) {
  c.save();
  c.globalCompositeOperation = how;
  c.translate(x, y);
  c.scale(1, ry / r);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, fade(colour, alpha * (1 - i / 8) ** 2));
  c.fillStyle = g;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
}
/** A colour over the whole picture. */
export function wash(colour, alpha, how = 'multiply') {
  c.save(); c.globalCompositeOperation = how; c.globalAlpha = alpha; c.fillStyle = colour; c.fillRect(0, 0, W, H); c.restore();
}
/** Darker towards the edges. `open`: how much of the middle stays as it is. */
export function edges(colour, alpha = 0.8, open = 0.45) {
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.translate(W / 2, H / 2);
  c.scale(W / 2, H / 2);
  const g = c.createRadialGradient(0, 0, open, 0, 0, 1.42);
  g.addColorStop(0, fade(colour, 0));
  g.addColorStop(0.45, fade(colour, alpha * 0.45));
  g.addColorStop(1, fade(colour, alpha));
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// ---- Things

/** The shadow of a shape on the ground. */
export const shadow = (pts, dx = 12, dy = 16, alpha = 0.38, colour = '#120a22') => fill(smooth(moved(pts, dx, dy)), fade(colour, alpha), 'multiply');

/** A flat stone: its own shade of the colour, worn spots, a light edge above, a dark one below, and an ink line around it. */
export function slab(pts, colour, { width = 2.4, dark = '#241a26', worn = 0.5, corners = true, light = 0.22, spread = 0.1 } = {}) {
  const path = corners ? straight(pts) : smooth(pts);
  const own = vary(colour, spread);
  fill(path, own);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(4, Math.min(x1 - x0, y1 - y0));
  inside(path, () => {
    for (let i = 0; i < 3; i++) if (R() < worn) fill(smooth(blob(rr(x0, x1), rr(y0, y1), size * rr(0.2, 0.5), size * rr(0.12, 0.35), 0.4, 9, rr(0, 3))), fade(R() < 0.5 ? '#ffffff' : dark, rr(0.05, 0.12)));
    c.save(); c.translate(1.6, 2); line(path, fade('#fff2d8', light), width * 1.4); c.restore();
    c.save(); c.translate(-1.8, -2.4); line(path, fade(dark, 0.32), width * 1.6); c.restore();
    if (R() < worn * 0.45) {
      const [a, b] = [[rr(x0, x1), y0], [rr(x0, x1), y1]];
      ink([a, [mix(a[0], b[0], 0.35) + rr(-9, 9), mix(y0, y1, 0.35)], [mix(a[0], b[0], 0.7) + rr(-9, 9), mix(y0, y1, 0.7)], b].slice(0, R() < 0.5 ? 3 : 4), { width: 1.8, colour: fade(dark, 0.75), closed: false });
    }
  });
  ink(pts, { width, colour: dark, corners, shake: 0.5 });
}

/** A boulder: dark sides, a lighter top that is a bit up and to the left, cracks, and moss when a colour for it is given. */
export function rock(x, y, r, colour, { dark = '#221a2a', moss = null } = {}) {
  const pts = blob(x, y, r, r * rr(0.7, 0.9), 0.22, 9, rr(0, 3));
  shadow(pts, r * 0.18, r * 0.24);
  const path = smooth(pts);
  fill(path, blend(colour, dark, 0.45));
  inside(path, () => {
    hatch(x + r * 0.35, y + r * 0.4, r * 0.7, { gap: Math.max(4, r * 0.09), colour: fade(dark, 0.5), width: 2 });
    const top = grown(moved(pts, -r * 0.1, -r * 0.14), 0.78).map(([a, b]) => [a + rr(-r, r) * 0.06, b + rr(-r, r) * 0.06]);
    fill(smooth(top), colour);
    fill(smooth(grown(moved(top, -r * 0.1, -r * 0.1), 0.6)), fade('#ffffff', 0.14));
    if (moss) for (let i = 0; i < 3; i++) fill(smooth(blob(x + rr(-0.5, 0.3) * r, y + rr(-0.5, 0.3) * r, r * rr(0.2, 0.45), r * rr(0.15, 0.3), 0.35, 11)), vary(moss, 0.1));
    ink(top, { width: Math.min(3, 1 + r * 0.03), colour: fade(dark, 0.8), gaps: 0.35 });
    ink([[x - r * 0.2, y - r * 0.3], [x + rr(-0.1, 0.1) * r, y], [x + r * 0.25, y + r * 0.35]], { width: 2, colour: fade(dark, 0.7), closed: false });
  });
  ink(pts, { width: Math.min(5, 2 + r * 0.05), colour: dark });
}

/** A tuft of leaves seen from above: a small cloud with bumps, and ink along its shady side. */
function tuft(x, y, r, colour, dark) {
  const n = 6 + Math.floor(R() * 4);
  const o = rr(0, 6);
  const pts = Array.from({ length: n * 2 }, (_, i) => {
    const a = o + (i / (n * 2)) * 2 * Math.PI;
    const far = r * (i % 2 ? 0.74 : 1.06) * rr(0.88, 1.1);
    return [x + Math.cos(a) * far, y + Math.sin(a) * far];
  });
  fill(smooth(pts), colour);
  ink(pts.filter((p) => p[0] + p[1] > x + y - r * 0.55), { width: Math.min(3.2, 1.2 + r * 0.05), colour: dark, closed: false, gaps: 0.18 });
  // A few leaves' edges inside it.
  for (let i = 0; i < 2; i++) {
    const [a, d] = [rr(0, 6.3), r * rr(0.1, 0.5)];
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d];
    ink([[px - r * 0.18, py], [px, py + r * 0.14], [px + r * 0.18, py - r * 0.02]], { width: 1.8, colour: fade(dark, 0.7), closed: false });
  }
}

/** A tree from above: tufts of leaves in layers, dark and wide at the bottom, light and small at the top. `colours`: dark, middle, light. */
export function tree(x, y, r, [dark, middle, light], { ink: line = '#1c1426', cast = 0.3 } = {}) {
  shadow(blob(x, y, r * 0.96, r * 0.94, 0.05, 16), r * 0.1, r * 0.15, cast);
  fill(smooth(blob(x, y, r * 0.9, r * 0.9, 0.1, 16)), blend(dark, line, 0.35));
  for (let layer = 0; layer < 4; layer++) {
    const reach = r * (0.86 - layer * 0.22);
    const n = Math.round(15 - layer * 3.4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI + rr(-0.25, 0.25);
      const d = reach * (layer ? rr(0.35, 1) : rr(0.82, 1.03));
      const m = layer / 3 + rr(-0.12, 0.12);
      // (The side away from the light, down and to the right, stays darker.)
      const lit = m - 0.22 * Math.max(0, Math.cos(a - 0.9)) * (1 - layer / 4);
      const own = lit < 0.5 ? blend(dark, middle, Math.max(0, lit * 2)) : blend(middle, light, Math.min(1, lit * 2 - 1));
      tuft(x - layer * r * 0.045 + Math.cos(a) * d, y - layer * r * 0.06 + Math.sin(a) * d, r * rr(0.17, 0.25) * (1 - layer * 0.08), own, fade(line, 0.85));
    }
  }
}

/** One leaf from its stalk to its point, half of it in shade. */
export function leaf(x, y, long, turn, colour, dark = '#12241c', wide = 0.34) {
  const [cx, sx] = [Math.cos(turn), Math.sin(turn)];
  /** A place on the leaf: how far along it, and how far aside. */
  const p = (a, b) => [x + (cx * a - sx * b) * long, y + (sx * a + cx * b) * long];
  const pts = [p(0, 0), p(0.3, -wide), p(0.68, -wide * 0.72), p(1, 0), p(0.68, wide * 0.72), p(0.3, wide)];
  const path = new Path2D();
  path.moveTo(...pts[0]); path.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); path.bezierCurveTo(...pts[4], ...pts[5], ...pts[0]);
  fill(path, colour);
  const shade = new Path2D();
  shade.moveTo(...pts[0]); shade.lineTo(...pts[3]); shade.bezierCurveTo(...pts[4], ...pts[5], ...pts[0]);
  fill(shade, fade(dark, 0.28));
  line(path, dark, Math.min(2.6, 1 + long * 0.025));
  ink([p(0.05, 0), p(0.5, 0.02), p(0.85, 0)], { width: 1.6, colour: fade(dark, 0.7), closed: false });
}

/** A bush of single leaves that point outwards, the lower ones darker. */
export function bush(x, y, r, [dark, middle, light], { size = 34, line = '#0e2019' } = {}) {
  shadow(blob(x, y, r, r * 0.95, 0.12), r * 0.12, r * 0.18, 0.4, '#08201c');
  fill(smooth(blob(x, y, r * 0.8, r * 0.78, 0.12)), blend(dark, line, 0.55));
  for (let ring = 0; ring < 5; ring++) {
    const d = r * (0.82 - ring * 0.19);
    const n = Math.max(3, Math.round((2 * Math.PI * d) / (size * 0.52)));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI + rr(-0.3, 0.3);
      const m = ring / 4 + rr(-0.18, 0.18) - 0.15 * Math.cos(a - 0.9);
      const own = m < 0.5 ? blend(dark, middle, Math.max(0, m * 2)) : blend(middle, light, Math.min(1, m * 2 - 1));
      leaf(x - ring * 2 + Math.cos(a) * d * rr(0.8, 1), y - ring * 3 + Math.sin(a) * d * rr(0.8, 1), size * rr(0.8, 1.25), a + rr(-0.5, 0.5), own, line, 0.42);
    }
  }
}

/** Planks next to each other, across the line from a to b. */
export function planks(a, b, wide, colour, { board = 13, dark = '#24151a' } = {}) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const n = Math.max(1, Math.round(long / board));
  for (let i = 0; i < n; i++) {
    const m = (i + 0.5) / n;
    const pts = box(mix(a[0], b[0], m), mix(a[1], b[1], m), long / n - 1, wide * rr(0.95, 1.05), turn, 1.2);
    slab(pts, colour, { width: 2, dark, worn: 0.3, light: 0.16 });
  }
}

/** A fire: light on the ground, then flames from red to nearly white. */
export function fire(x, y, r) {
  glow(x, y, r * 3.2, '#ff8a2a', 0.75);
  for (const [size, colour] of [[1, '#d8401c'], [0.76, '#f4791f'], [0.52, '#ffbf3a'], [0.28, '#fff3b8']]) {
    const n = 14;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI;
      const far = r * size * (i % 2 ? rr(0.55, 0.7) : rr(0.9, 1.25));
      return [x + Math.cos(a) * far, y + Math.sin(a) * far - r * 0.05];
    });
    fill(smooth(pts), colour);
  }
}
