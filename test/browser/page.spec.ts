// The browser check: does the real page work for a visitor? It opens the page, rolls, checks the result (also with disadvantage), and
// changes the look, the shape of the page and the scenery, saves a roll, hides the controls and gets an update. The rules of the dice are tested in dice.test.ts; this is only about the page.
// It can't tell whether the dice look good, only that something is drawn. playwright.config.ts says how it runs.
import { expect, test, type Page } from '@playwright/test';

/** Waits until the dice lie still with a result, and gives the big number and the small ones under it (every die, then the bonus). */
async function result(page: Page) {
  const said = page.locator('.dice-card.on .dice-said');
  await expect(said).toBeVisible();
  const each = await page.locator('.dice-card .dice-each b').allTextContents();
  return { total: Number(await said.locator('b').textContent()), each: each.map((n) => Number(n.replace('+', ''))) };
}

/** Takes a picture of only the dice, or of nothing at all, once nothing moves any more: two pictures in a row are the same. */
async function picture(page: Page, what: 'dice' | 'nothing') {
  /** Hides everything on the page but the dice (or those too), or shows it all again. */
  const hide = (on: boolean) => page.evaluate(([on, dice]) => {
    document.body.style.visibility = on ? 'hidden' : '';
    document.querySelector<HTMLElement>('.dice-canvas')!.style.visibility = on && dice ? 'visible' : '';
  }, [on, what === 'dice']);
  await hide(true);
  let last = await page.screenshot();
  await expect(async () => {
    const before = last;
    last = await page.screenshot();
    expect(last.equals(before)).toBe(true);
  }).toPass({ timeout: 30_000 });
  await hide(false);
  return last;
}

/**
 * Opens the page and gives everything the browser complains about: errors in the code, and files that don't load. With `rolled`
 * it's a visitor who came back: D20 + D6 + 1 with disadvantage is still chosen, and gets rolled.
 */
async function open(page: Page, rolled = false) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto('/');
  if (!rolled) return problems;
  await page.evaluate(() => { for (const [key, value] of [['dice', 'd20,d6'], ['bonus', '1'], ['advantage', 'disadvantage']]) localStorage.setItem(`polydice-goblin.${key}`, value!); });
  await page.reload();
  await page.getByRole('button', { name: 'Tap to roll' }).click();
  await result(page);
  return problems;
}

test('switch the limit off, roll more dice, and switch it on again', async ({ page }) => {
  const problems = await open(page, true);
  const [limit, warning] = [page.getByRole('button', { name: 'No dice limit' }), page.locator('#dice-warning')];
  const add = page.getByRole('button', { name: 'Add a D6' });
  // (With disadvantage: D20 + D6 and the second D20.)
  for (let i = 0; i < 3; i++) await add.click();
  await expect(warning).toBeVisible();
  await expect(limit).toHaveAttribute('aria-pressed', 'false');
  await limit.click();
  await add.click({ delay: 1500 }); // (hold it: it goes on until it is let go)
  const [, many] = /(\d+)D6/.exec((await page.locator('[data-roll]').textContent())!)!;
  expect(Number(many)).toBeGreaterThan(8);
  await page.locator('[data-roll]').click();
  await expect(page.locator('.dice-said')).toHaveCount(0);
  await result(page);
  await expect(page.locator('.dice-each')).toHaveText(`${Number(many) + 2} dice, bonus +1`);
  await expect(page.locator('.dice-grip')).toHaveCount(Number(many) + 2);
  await limit.click();
  await expect(page.locator('[data-roll]')).toHaveAccessibleName('Roll D20 + 4D6 + 1 with disadvantage');
  expect(problems).toEqual([]);
});

test('when the page stopped with many dice, it opens with the limit again', async ({ page }) => {
  await page.addInitScript(() => { for (const [key, value] of [['dice', Array(50).fill('d6').join()], ['no-limit', 'yes'], ['many-busy', 'yes']]) localStorage.setItem(`polydice-goblin.${key}`, value!); });
  await open(page);
  await expect(page.locator('.dice-hint')).toContainText('the limit is back');
  await expect(page.locator('.dice-grip')).toHaveCount(6);
});

// (A few tests and not one long one, because each has its own time limit, and GitHub's computers are slow.)

test('roll the dice, and choose others on the card', async ({ page }) => {
  const problems = await open(page);

  await test.step('roll the first die', async () => {
    await page.getByRole('button', { name: 'Tap to roll' }).click();
    const { total } = await result(page);
    expect(total).toBeGreaterThanOrEqual(1);
    expect(total).toBeLessThanOrEqual(20);
  });

  await test.step('roll D20 + D6 + 1, and check that it adds up', async () => {
    await page.getByRole('button', { name: 'Add a D6' }).click();
    await page.getByRole('button', { name: 'Bonus 1 higher' }).click();
    await page.getByRole('button', { name: 'Roll D20 + D6 + 1' }).click();
    await expect(page.locator('.dice-said')).toHaveCount(0); // (the old result goes away)
    const { total, each } = await result(page);
    expect(each).toHaveLength(3);
    expect(each[0]! + each[1]! + each[2]!).toBe(total);
    expect(each[2]).toBe(1);
  });

  await test.step('a screen reader gets one sentence, and not the whole card', async () => {
    await expect(page.locator('.dice-spoken')).toHaveText(/^You rolled \d+\. D20 \d+, D6 \d, bonus \+1\.$/);
    await expect(page.locator('.dice-cards')).not.toHaveAttribute('role', /./);
  });

  await test.step('add dice up to the most there can be, and take them away again with the minus', async () => {
    const add = page.getByRole('button', { name: 'Add a D6' });
    for (let i = 0; i < 4; i++) await add.click();
    await expect(page.locator('.dice-why')).toHaveText('');
    await add.click({ force: true }); // (it looks switched off, and says why nothing happens)
    await expect(page.locator('.dice-why')).toHaveText('6 dice is the most. Press \u201cNo dice limit\u201d for more');
    for (let i = 5; i > 1; i--) await page.getByRole('button', { name: `One D6 less, now ${i}` }).click();
    await expect(page.locator('[data-roll]')).toHaveAccessibleName('Roll D20 + D6 + 1');
  });

  await test.step('hold the plus of the bonus: it goes on until it is let go', async () => {
    const bonus = page.locator('.dice-extra span b').first();
    await page.getByRole('button', { name: 'Bonus 1 higher' }).click({ delay: 1500 });
    const high = Number(await bonus.textContent());
    expect(high).toBeGreaterThan(3);
    await page.waitForTimeout(400);
    expect(Number(await bonus.textContent())).toBe(high);
    while (Number(await bonus.textContent()) > 1) await page.getByRole('button', { name: 'Bonus 1 lower' }).click();
  });

  await test.step('roll with disadvantage: the lower D20 counts', async () => {
    await page.getByRole('button', { name: 'Advantage', exact: true }).click();
    await page.getByRole('button', { name: 'Disadvantage', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Advantage', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Roll D20 + D6 + 1 with disadvantage' }).click();
    await expect(page.locator('.dice-said')).toHaveCount(0);
    const { total, each } = await result(page);
    expect(each).toHaveLength(4);
    expect(Math.min(each[0]!, each[1]!) + each[2]! + each[3]!).toBe(total);
    await expect(page.locator('.dice-each s')).toHaveCount(1);
    await expect(page.locator('.dice-out')).toHaveCount(1);
  });

  expect(problems).toEqual([]);
});

test('change the look of the dice, the shape of the page and the scenery', async ({ page, isMobile }) => {
  const problems = await open(page, true);

  await test.step('change the look', async () => {
    const looks = page.getByRole('group', { name: 'Choose the look of your dice' });
    if (isMobile) { // (on a phone they are hidden until you ask for them)
      await expect(looks).toBeHidden();
      await page.getByRole('button', { name: 'Looks', exact: true }).click();
    }
    // (Opening the looks also moves the dice, so the first picture is taken after that.)
    const before = await picture(page, 'dice');
    expect(before.equals(await picture(page, 'nothing')), 'no dice are drawn').toBe(false);
    await looks.getByRole('button', { name: 'Ember', exact: true }).click();
    expect(before.equals(await picture(page, 'dice')), 'the dice still look the same').toBe(false);
  });

  await test.step('the table gets another shape without a resize event, as on a turning phone: the dice are drawn for it, not stretched', async () => {
    /** How many times wider the picture of the dice is for its height than the table. */
    const stretched = () => page.locator('.dice-canvas').evaluate((c: HTMLCanvasElement) => c.width / c.height / (c.clientWidth / c.clientHeight));
    for (const width of ['50%', '']) {
      await page.locator('#table').evaluate((table, width) => { table.style.width = width; }, width);
      await expect.poll(stretched).toBeCloseTo(1, 1);
    }
  });

  await test.step('change the scenery', async () => {
    await page.getByRole('button', { name: 'Scenery' }).click();
    await page.getByRole('button', { name: 'Forest' }).click();
    await expect(page.locator('.room img')).toHaveAttribute('src', 'scenery/forest-wide.webp');
    const forest = page.locator('[data-scenery="forest"]');
    await expect(forest).toHaveAttribute('aria-pressed', 'true');
    // (On a phone the choice closes, so the dice can be seen. On a wide page it stays, above the card.)
    if (isMobile) await expect(forest).toBeHidden();
    else expect((await page.locator('#scenery-list').boundingBox())!.y + (await page.locator('#scenery-list').boundingBox())!.height).toBeLessThan((await page.locator('.dice-said').boundingBox())!.y);
  });

  expect(problems).toEqual([]);
});

test('on a phone every button is big enough for a thumb, and Roll stays away from the looks', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'only a phone has these sizes');
  const problems = await open(page, true);
  /** Looks 17 pixels over, under and beside the middle of each button that shows, and gives the ones where a tap there would hit something else. */
  const missed = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#table button')].filter((b) => b.checkVisibility({ visibilityProperty: true })).filter((b) => {
    const { left, top, width, height } = b.getBoundingClientRect();
    return [[0, -17], [0, 17], [-17, 0], [17, 0]].some(([x, y]) => !b.contains(document.elementFromPoint(left + width / 2 + x!, top + height / 2 + y!)));
  }).map((b) => b.getAttribute('aria-label') || b.textContent));
  const [go, looks] = [page.locator('[data-roll]'), page.getByRole('button', { name: 'Looks', exact: true })];
  await page.waitForTimeout(500); // (the card slides in)
  expect(await missed()).toEqual([]);
  const before = [await go.boundingBox(), await looks.boundingBox()];
  await looks.tap();
  expect(await missed()).toEqual([]);
  expect([await go.boundingBox(), await looks.boundingBox()]).toEqual(before);
  // (A thumb that lands a bit beside a little die still picks it, and doesn't roll.)
  const die = page.getByRole('button', { name: /^Die 2, D6/ });
  const { x, y, width, height } = (await die.boundingBox())!;
  for (const edge of [y - 1, y + height + 1]) {
    await page.getByRole('button', { name: 'All', exact: true }).tap();
    await page.touchscreen.tap(x + width / 2, edge);
    await expect(die).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(page.locator('.dice-said')).toBeVisible();
  expect(problems).toEqual([]);
});

test('save a roll, use the lists, and roll with the keys', async ({ page, isMobile }) => {
  const problems = await open(page, true);

  await test.step('save D20 + D6 + 1 with disadvantage under a name, roll it with one press, and delete it', async () => {
    const list = page.locator('.dice-saved');
    // (With the sceneries open, their box reaches over the buttons on a phone and must let presses through.)
    await page.getByRole('button', { name: 'Scenery' }).click();
    const button = page.getByRole('button', { name: 'Saved rolls' });
    await button.click({ position: { x: (await button.boundingBox())!.width - 8, y: 16 } });
    // (A name with HTML in it has to show up as it was typed. Its D and space must not roll the dice.)
    await list.getByRole('textbox').pressSequentially('Dread <b>axe</b>');
    await list.getByRole('button', { name: 'Save D20 + D6 + 1 with disadvantage' }).click();
    await expect(list.locator('li b')).toHaveText('Dread <b>axe</b>');
    await page.reload();
    await page.getByRole('button', { name: 'Tap to roll' }).waitFor();
    if (isMobile) await page.getByRole('button', { name: 'Saved rolls' }).click(); // (a computer keeps the list open)
    await list.getByRole('button', { name: 'Roll Dread' }).click();
    const { total, each } = await result(page);
    expect(each).toHaveLength(4);
    expect(Math.min(each[0]!, each[1]!) + each[2]! + 1).toBe(total);
    await expect(page.locator('.dice-name')).toHaveText('Dread <b>axe</b>');
    if (isMobile) {
      await expect(list.getByRole('list')).toBeHidden(); // (the dice get the room)
      await page.getByRole('button', { name: 'Saved rolls' }).click();
    }
    await list.getByRole('button', { name: 'Delete Dread' }).click();
    await expect(list.locator('li')).toHaveCount(0);
    await list.getByRole('button', { name: 'Undo' }).click();
    await expect(list.locator('li')).toHaveCount(1);
  });

  await test.step('clear the recent rolls and bring them back, and close one list at a time with Escape', async () => {
    const past = page.locator('.dice-past');
    const saved = page.locator('#dice-saved-list');
    if (isMobile) await page.keyboard.press('Escape');
    if (isMobile) await page.getByRole('button', { name: 'Recent rolls' }).click();
    const many = 2;
    await expect(past.locator('li')).toHaveCount(many);
    await expect(past.locator('li').first()).toContainText('Dread <b>axe</b>');
    // (The statistics: two rolls with disadvantage, so two D20s that count. They stay when the list is cleared.)
    const stats = past.getByRole('region', { name: '2 D20s rolled' });
    await expect(stats.locator('dd').first()).toHaveText(/^\d+\.[05]$/);
    await past.getByRole('button', { name: 'Reset the statistics' }).click();
    await expect(past.getByRole('region', { name: '0 D20s rolled' })).toBeVisible();
    await past.getByRole('button', { name: 'Undo the reset' }).click();
    await past.getByRole('button', { name: 'Clear' }).click();
    await expect(past.locator('li')).toHaveCount(0);
    await expect(stats).toBeVisible();
    await past.getByRole('button', { name: 'Undo' }).click();
    await expect(past.locator('li')).toHaveCount(many);
    if (isMobile) { await page.keyboard.press('Escape'); await expect(past.locator('ol')).toBeHidden(); return; }
    await page.getByRole('button', { name: 'Scenery' }).click();
    for (const [gone, still] of [['#scenery-list', '#dice-saved-list'], ['#dice-saved-list', '#dice-past-list']]) {
      await page.keyboard.press('Escape');
      await expect(page.locator(gone!)).toBeHidden();
      await expect(page.locator(still!)).toBeVisible();
    }
    await expect(saved).toBeHidden();
  });

  await test.step('roll with the keys: the button to roll has the focus again', async () => {
    const go = page.locator('[data-roll]');
    await page.locator('[data-bonus="-1"]').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
    await go.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.dice-said')).toHaveCount(0);
    await result(page);
    await expect(go).toBeFocused();
    await expect(page.locator('.dice-name')).toHaveCount(0); // (this one is no saved roll)
    await page.keyboard.press('d');
    await expect(page.locator('.dice-said')).toHaveCount(0);
    await result(page);
  });

  expect(problems).toEqual([]);
});

test('hide the controls and bring them back', async ({ page }) => {
  const problems = await open(page, true);

  await test.step('hide the controls, roll with the button that stays and by tapping the die, and bring them back', async () => {
    const controls = [page.getByRole('button', { name: 'Recent rolls' }), page.getByRole('button', { name: 'Saved rolls' }), page.getByRole('button', { name: 'Scenery' }), page.locator('.dice-set'), page.locator('.dice-extra'), page.locator('.dice-looks')];
    const again = page.locator('.dice-card').getByRole('button', { name: /^Roll / });
    await page.getByRole('button', { name: 'Hide the controls' }).click();
    for (const x of controls) await expect(x).toBeHidden();
    await expect(page.locator('.dice-said')).toBeVisible();
    for (const press of [again, page.locator('.dice-grip').first()]) {
      await page.waitForTimeout(600); // (right after a roll a tap on a die does nothing)
      await press.click();
      await expect(page.locator('.dice-said')).toHaveCount(0);
      await result(page);
    }
    await expect(again).toBeVisible();
    for (const x of controls) await expect(x).toBeHidden();
    await page.reload(); // (it's remembered)
    await page.getByRole('button', { name: 'Tap to roll' }).waitFor();
    await expect(controls[0]!).toBeHidden();
    await page.getByRole('button', { name: 'Show the controls' }).click();
    for (const x of controls.slice(0, 3)) await expect(x).toBeVisible();
  });

  expect(problems).toEqual([]);
});

test('a first visit: read the help, switch the sound off, choose dice before the first roll, and hurry them', async ({ page }) => {
  const problems = await open(page);
  const help = page.getByRole('button', { name: 'Help and sound' });
  const sound = page.getByRole('switch', { name: 'Sound' });

  await test.step('the help, with the switch for the sound, which is remembered', async () => {
    await help.click();
    await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible();
    await expect(sound).toBeChecked();
    await sound.click();
    await expect(sound).not.toBeChecked();
    await page.keyboard.press('Escape');
    await expect(sound).toBeHidden();
    await page.reload();
    await help.click();
    await expect(sound).not.toBeChecked();
    await page.keyboard.press('Escape');
  });

  await test.step('choose dice first', async () => {
    await page.getByRole('button', { name: 'Choose dice' }).click();
    await page.getByRole('button', { name: 'Add a D6' }).click();
    await expect(page.locator('.dice-past li')).toHaveCount(0); // (nothing was rolled for it)
  });

  await test.step('hurry the dice: it stays one roll', async () => {
    await page.getByRole('button', { name: 'Roll D20 + D6' }).click();
    await page.waitForTimeout(800);
    await page.locator('#table').click({ position: { x: 5, y: 300 } });
    await expect(page.locator('.dice-card.on .dice-said')).toBeVisible();
    const rolls = await page.evaluate(() => JSON.parse(localStorage.getItem('polydice-goblin.rolls')!).length);
    expect(rolls).toBe(1);
  });

  expect(problems).toEqual([]);
});

test('a newer version on the website: a button offers it, and a press loads it', async ({ page, context }) => {
  const problems = await open(page);
  const button = page.getByRole('button', { name: 'Update ready' });
  /** What happens when somebody comes back to the page after so many minutes. (It looks at most once a minute.) */
  const comeBack = (minutes: number) => page.evaluate((minutes) => {
    const now = Date.now;
    Date.now = () => now() + minutes * 60_000;
    document.dispatchEvent(new Event('visibilitychange'));
    Date.now = now;
  }, minutes);
  /** What the copy for use without a connection says the version is. */
  const saved = () => page.evaluate(async () => (await (await caches.match('dist/version.js'))?.text()) ?? '');
  await expect.poll(saved).toContain('VERSION');
  await page.waitForFunction(() => navigator.serviceWorker.controller);

  await test.step('the same version: no button', async () => {
    const looked = page.waitForResponse(/version\.js$/);
    await comeBack(2);
    await (await looked).finished();
    await page.waitForTimeout(500);
    await expect(button).toHaveCount(0);
  });

  await test.step('another version: the button comes, and the new files are saved already', async () => {
    await context.route(/version\.js$/, (route) => route.fulfill({ contentType: 'text/javascript', body: "export const VERSION = '0123456789ab';" }));
    await comeBack(4);
    await expect(button).toBeVisible();
    expect(await saved()).toContain('0123456789ab');
  });

  await test.step('a press loads the page again, and then there is nothing newer', async () => {
    await Promise.all([page.waitForEvent('load'), button.click()]);
    await page.getByRole('button', { name: 'Tap to roll' }).waitFor();
    const looked = page.waitForResponse(/version\.js$/);
    await comeBack(2);
    await (await looked).finished();
    await page.waitForTimeout(500);
    await expect(button).toHaveCount(0);
  });

  expect(problems).toEqual([]);
});
