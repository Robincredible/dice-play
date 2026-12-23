// The browser check: does the real page work for a visitor? It opens the page, rolls, checks the result (also with disadvantage), and
// changes the look, the shape of the page and the scenery, saves a roll and hides the controls. The rules of the dice are tested in dice.test.ts; this is only about the page.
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

test('a visitor can roll the dice, change their look and the scenery, save a roll, and hide the controls', async ({ page, isMobile }) => {
  // Everything the browser complains about: errors in the code, and files that don't load.
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });

  await test.step('roll the first die', async () => {
    await page.goto('/');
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
    await expect(page.getByRole('button', { name: 'Forest' })).toHaveAttribute('aria-pressed', 'true');
  });

  await test.step('save D20 + D6 + 1 with disadvantage under a name, roll it with one press, and delete it', async () => {
    const list = page.locator('.dice-saved');
    // (On its right side: with the sceneries open, their box reaches over the buttons on a phone and must let presses through.)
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
    if (isMobile) {
      await expect(list.getByRole('list')).toBeHidden(); // (the dice get the room)
      await page.getByRole('button', { name: 'Saved rolls' }).click();
    }
    await list.getByRole('button', { name: 'Delete Dread' }).click();
    await expect(list.locator('li')).toHaveCount(0);
    await list.getByRole('button', { name: 'Undo' }).click();
    await expect(list.locator('li')).toHaveCount(1);
  });

  await test.step('hide the controls, roll with the button that stays and by tapping the die, and bring them back', async () => {
    const controls = [page.getByRole('button', { name: 'Recent rolls' }), page.getByRole('button', { name: 'Saved rolls' }), page.getByRole('button', { name: 'Scenery' }), page.locator('.dice-set'), page.locator('.dice-extra'), page.locator('.dice-looks')];
    const again = page.locator('.dice-card').getByRole('button', { name: /^Roll / });
    await page.getByRole('button', { name: 'Hide the controls' }).click();
    for (const x of controls) await expect(x).toBeHidden();
    await expect(page.locator('.dice-said')).toBeVisible();
    for (const press of [again, page.locator('.dice-grip').first()]) {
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
