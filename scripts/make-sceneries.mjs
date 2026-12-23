// Makes the background pictures for the Scenery setting: site/scenery/<name>-wide.webp for computers,
// <name>-huge.webp for 4K screens, <name>-tall.webp for phones, and <name>-small.webp for the button. The drawing itself is in
// scenery-art.mjs. "Firelight" (default) is the page's own background, so it only gets a small picture.
//
// Run it again after changing a drawing. Like make-pictures.mjs it needs a browser it can control, and
// also the font of the names on the map (SIL Open Font License; it isn't part of the website):
//   npm run build
//   npm i --prefix /tmp/pw playwright @fontsource/im-fell-english-sc && npx --prefix /tmp/pw playwright install chromium
//   NODE_PATH=/tmp/pw/node_modules node scripts/make-sceneries.mjs          (add names, such as "map town", for only those)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { serve, SITE } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const FONT = require.resolve('@fontsource/im-fell-english-sc/files/im-fell-english-sc-latin-400-normal.woff2');
const ALL = ['map', 'forest', 'town', 'dungeon', 'temple', 'table', 'tavern', 'default'];
const names = process.argv.length > 2 ? process.argv.slice(2) : ALL;
const FOLDER = join(SITE, 'scenery');

/** (Runs in the browser.) Draws one scenery and gives its four files as data addresses. */
async function paint(name) {
  const { draw } = await import('/art/scenery-art.mjs');
  await document.fonts.load('40px "IM Fell English SC"');
  /** The picture as a file, at some quality. */
  const file = (canvas, quality) => canvas.toDataURL('image/webp', quality);
  const [wide, tall] = [draw(name, false, 1), draw(name, true, 1.25)];
  const huge = draw(name, false, 1.6); // (3840 pixels wide)
  const small = document.createElement('canvas');
  [small.width, small.height] = [240, 150];
  const pen = small.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(wide, 0, 0, 240, 150);
  return [['wide', file(wide, 0.8)], ['huge', file(huge, 0.8)], ['tall', file(tall, 0.78)], ['small', file(small, 0.82)]];
}

await mkdir(FOLDER, { recursive: true });
const { url, server } = await serve(0);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
page.on('pageerror', (e) => console.error(e));
// An empty page for drawing, which can also load the drawing code (the website itself has no scripts folder).
await page.route('**/studio', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><style>@font-face { font-family: "IM Fell English SC"; src: url(/art/font.woff2); }</style>' }));
await page.route('**/art/*', async (route) => {
  const file = new URL(route.request().url()).pathname.split('/').pop();
  if (file === 'font.woff2') await route.fulfill({ contentType: 'font/woff2', body: await readFile(FONT) });
  else await route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL(file, import.meta.url)) });
});
/** Saves a file and says how big it is. */
const save = async (name, data) => { await writeFile(join(FOLDER, name), data); console.log(`${name}  ${(data.length / 1024).toFixed(0)} KB`); };
for (const name of names) {
  if (name === 'default') {
    // A photo of the page without anything on it but the background.
    await page.goto(url);
    const png = await page.evaluate(() => { document.getElementById('table').remove(); }).then(() => page.screenshot());
    const data = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const small = document.createElement('canvas');
      [small.width, small.height] = [240, 150];
      const pen = small.getContext('2d');
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(img, 0, 0, 240, 150);
      return small.toDataURL('image/webp', 0.82);
    }, `data:image/png;base64,${png.toString('base64')}`);
    await save('default-small.webp', Buffer.from(data.split(',')[1], 'base64'));
    continue;
  }
  await page.goto(`${url}studio`);
  for (const [kind, data] of await page.evaluate(paint, name)) await save(`${name}-${kind}.webp`, Buffer.from(data.split(',')[1], 'base64'));
}
await browser.close();
server.close();
