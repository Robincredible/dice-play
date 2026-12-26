// The tests of the preview that chats show with a link to the page: chats leave the picture out, without saying why,
// when something about it is wrong.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const page = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
/** What one of the page's <meta> lines says. */
const meta = (name: string) => new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)">`).exec(page)?.[1] ?? '';

/** How wide and high a JPEG is. The file is a row of blocks that each say how long they are; the one that starts with FF C0 (or C2) has the size. */
function jpegSize(file: Buffer) {
  assert.equal(file.readUInt16BE(0), 0xffd8, 'it is a JPEG');
  let at = 2;
  while (![0xffc0, 0xffc2].includes(file.readUInt16BE(at))) at += 2 + file.readUInt16BE(at + 2);
  return { width: file.readUInt16BE(at + 7), height: file.readUInt16BE(at + 5) };
}

test('a shared link has a title, a text and a full address', () => {
  assert.equal(meta('og:title'), /<title>(.*)<\/title>/.exec(page)![1]);
  assert.equal(meta('og:description'), meta('description'));
  assert.match(meta('og:url'), /^https:\/\/.*\/$/);
});

test('the picture with a shared link exists, has the size the page says, and is small enough for WhatsApp', async () => {
  assert.ok(meta('og:image').startsWith(meta('og:url')), 'it is a full address on this website');
  const file = await readFile(new URL(`../site/${meta('og:image').slice(meta('og:url').length)}`, import.meta.url));
  assert.deepEqual(jpegSize(file), { width: Number(meta('og:image:width')), height: Number(meta('og:image:height')) });
  assert.ok(file.length < 600_000);
});
