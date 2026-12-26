// Makes the little pictures of the dice for the card (site/dice/<look>-<die>.webp) and the page's own
// icons (site/icon-<size>.png, and site/icon-tab.png for the browser's tab). They are photos of the real 3D
// dice (src/draw.ts), seen from the front with the highest number up. A few of those photos together, with the
// page's name and its firelight, make the picture that chats show with a link to the page (site/link-picture.jpg).
//
// Run it again after adding a look to DESIGNS or changing how one looks. It needs a browser it can control,
// which isn't part of this project's own packages:
//   npm run build
//   npm i --prefix /tmp/pw playwright && npx --prefix /tmp/pw playwright install chromium
//   NODE_PATH=/tmp/pw/node_modules node scripts/make-pictures.mjs           (add "icons" for only the icons, "link" for only the link's picture)
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { serve, SITE } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SIZE = 228; // a D20, also shown bigger
const SMALL = 152; // (the other dice: there are many of them)
const ICONS = [180, 192, 512]; // for a phone's home screen, on a dark square: an iPhone fills see-through parts itself
const TAB = 96; // for the browser's tab: only the die, see-through around it
// The dice in the link's picture: kind, look, how wide (pixels), where its middle is (from the picture's middle and
// its top), and how far it leans (degrees). The first one lies at the back. Some chats cut the picture to a square,
// so the D20 and the name have to fit in the middle 630 pixels.
const LINK = [
  ['d12', 'mermaid', 215, -464, 300, -14], ['d8', 'phoenix', 215, 464, 300, 12],
  ['d6', 'amethyst', 235, -275, 262, -8], ['d10', 'wildwood', 240, 275, 262, 9],
  ['d20', 'confetti', 400, 0, 232, 0],
];

/** (Runs in the browser.) Draws every die once and gives its file's name and picture. With `only` it leaves out the ones that aren't asked for: the graphics are slow without a graphics chip. */
async function photograph([size, small, icons, tab, link, only]) {
  const { DESIGNS, makeDieView } = await import('/dist/draw.js');
  const { cross, rotate, shapeOf } = await import('/dist/physics.js');
  // The die floats here, without the table's shadow (the only thing drawn as a strip).
  const draw = WebGL2RenderingContext.prototype.drawArrays;
  WebGL2RenderingContext.prototype.drawArrays = function (mode, ...rest) { if (mode !== this.TRIANGLE_STRIP) draw.call(this, mode, ...rest); };
  const table = document.createElement('div');
  table.style.cssText = 'position:fixed;left:0;top:0;width:1100px;height:1100px';
  document.body.append(table);
  const view = await makeDieView(table);
  view.resize();
  const canvas = table.querySelector('canvas');

  // Turn a die so that its highest number faces the camera, which looks down on the table by 60 degrees, with its top up.
  const a = Math.PI / 3;
  const [toward, up] = [[0, Math.sin(a), Math.cos(a)], [0, Math.cos(a), -Math.sin(a)]];
  /** The rotation (a quaternion) that takes direction `from` to `to`, turning around `axis`. */
  const turn = (from, to, axis) => {
    const c = from[0] * to[0] + from[1] * to[1] + from[2] * to[2];
    const s = cross(from, to).reduce((n, v, i) => n + v * axis[i], 0);
    const half = Math.atan2(s, c) / 2;
    return [...axis.map((v) => v * Math.sin(half)), Math.cos(half)];
  };
  /** Two rotations in one: first q, then p. */
  const both = (p, q) => [
    p[3] * q[0] + p[0] * q[3] + p[1] * q[2] - p[2] * q[1],
    p[3] * q[1] - p[0] * q[2] + p[1] * q[3] + p[2] * q[0],
    p[3] * q[2] + p[0] * q[1] - p[1] * q[0] + p[2] * q[3],
    p[3] * q[3] - p[0] * q[0] - p[1] * q[1] - p[2] * q[2],
  ];
  /** How to turn this die. */
  const pose = (shape) => {
    const face = shape.faces.find((f) => f.numbers[0].number === shape.sides.length) || shape.faces[0];
    const side = cross(face.normal, toward);
    const long = Math.hypot(...side);
    const first = long < 1e-6 ? [0, 0, 0, 1] : turn(face.normal, toward, side.map((v) => v / long));
    const front = both(turn(rotate(first, face.up), up, toward), first);
    // (A D6 seen straight from the front is only a square: turned a little, three of its faces show.)
    return shape.type === 'd6' ? both([0.23, -0.2, 0.09, 0.95], front) : front;
  };

  // Cut the die out (it is as wide as a fifth of the table) and make it the button's size.
  const photo = document.createElement('canvas');
  const pen = photo.getContext('2d');
  /** One picture of a die: `px` pixels, `room` times the die's size across, on a colour or see-through. */
  const picture = (type, design, px, room, colour) => {
    photo.width = photo.height = px;
    pen.imageSmoothingQuality = 'high';
    if (colour) { pen.fillStyle = colour; pen.fillRect(0, 0, px, px); }
    // (The D4 hangs low around its middle.)
    view.draw([{ type, position: type === 'd4' ? [0, -0.1, 0.17] : [0, 0, 0], rotation: pose(shapeOf(type)), design, spot: { x: 0, y: 0 }, won: type === 'd4' ? 0 : shapeOf(type).sides.length, light: 0.35, solid: 1, close: 0 }], true);
    const cut = canvas.width * 0.206 * room;
    pen.drawImage(canvas, (canvas.width - cut) / 2, (canvas.height - cut) / 2, cut, cut, 0, 0, px, px);
    return photo;
  };
  const confetti = DESIGNS.find((d) => d.id === 'confetti');
  const photos = link.map(([type, look, px]) => [`link/${type}`, picture(type, DESIGNS.find((d) => d.id === look), px, 1).toDataURL('image/png')]);
  if (only === 'link') return photos;
  const pageIcons = [
    ...icons.map((px) => [`icon-${px}.png`, picture('d20', confetti, px, 1.35, '#120b1a').toDataURL('image/png')]),
    ['icon-tab.png', picture('d20', confetti, tab, 1).toDataURL('image/png')],
  ];
  if (only === 'icons') return pageIcons;
  return [
    ...photos,
    ...pageIcons,
    ...['d20', 'd12', 'd100', 'd10', 'd8', 'd6', 'd4'].flatMap((type) => DESIGNS.map((design) =>
      [`dice/${design.id}-${type}.webp`, picture(type, design, type === 'd20' ? size : small, 1).toDataURL('image/webp', type === 'd20' ? 0.9 : 0.8)])),
  ];
}

/** The page that the link's picture is a photo of: the site's own background, the dice (their pictures by kind) and the name. */
const linkPage = (photos) => `<!doctype html><link rel="stylesheet" href="/styles.css">
  <style>
    img { position: absolute; filter: drop-shadow(0 22px 20px rgba(0, 0, 0, .6)); }
    h1 { position: absolute; inset: auto 0 52px; margin: 0; text-align: center; font: 900 78px/1 "Playfair Display"; text-shadow: 0 3px 14px rgba(0, 0, 0, .7); }
  </style>
  <div class="room"></div>
  ${LINK.map(([type, , px, x, y, lean]) => `<img src="${photos.get(type)}" style="left: ${600 + x - px / 2}px; top: ${y - px / 2}px; rotate: ${lean}deg">`).join('')}
  <h1>Polydice Goblin</h1>`;

const only = process.argv[2];
const { url, server } = await serve(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 1100 }, deviceScaleFactor: 2 });
// An empty page with the site's fonts, to take the pictures on.
await page.route('**/studio', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="stylesheet" href="/styles.css">' }));
await page.goto(`${url}studio`);
/** Saves a picture in the site folder, and says how big it is. */
async function save(name, file) {
  await writeFile(join(SITE, name), file);
  console.log(`${name}  ${(file.length / 1024).toFixed(1)} KB`);
}
const photos = new Map(); // (the ones for the link's picture)
for (const [name, data] of await page.evaluate(photograph, [SIZE, SMALL, ICONS, TAB, LINK, only])) {
  if (name.startsWith('link/')) photos.set(name.slice(5), data);
  else await save(name, Buffer.from(data.split(',')[1], 'base64'));
}
if (!only || only === 'link') {
  // 1200 by 630 is the size chats ask for. JPEG, because not all of them can show WebP.
  const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await card.route('**/link', (route) => route.fulfill({ contentType: 'text/html', body: linkPage(photos) }));
  await card.goto(`${url}link`);
  await card.evaluate(() => document.fonts.ready);
  await save('link-picture.jpg', await card.screenshot({ type: 'jpeg', quality: 88, animations: 'disabled' }));
}
await browser.close();
server.close();
