// The small web server behind `npm start`: that it gives the page, and nothing from outside the site folder.
import { get } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error (plain JavaScript, so it has no types)
import { serve } from '../scripts/serve.mjs';

/** Asks for an address exactly as it's written (fetch() would tidy up the ../ first), and gives the answer's status. */
const ask = (port: number, path: string) => new Promise<number>((done, fail) => {
  get({ port, path, host: '127.0.0.1', agent: false }, (res) => { res.resume(); done(res.statusCode!); }).on('error', fail);
});

test('the web server gives the page, nothing from outside its folder, and survives an address that makes no sense', async () => {
  const { server } = await serve(0);
  try {
    const { port } = server.address();
    assert.equal(await ask(port, '/'), 200);
    for (const path of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/%', '//', '/nothing.js']) {
      assert.equal(await ask(port, path), 404, path);
    }
    assert.equal(await ask(port, '/'), 200); // (it's still running)
  } finally { server.close(); }
});
