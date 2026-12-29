import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { HERO_SET_ID } from './support/fixtures.mjs';
import { expect, test } from './support/test';

/** Keep Up the Pressure, a player side scheme. */
const SIDEWAYS_ID = '46018';
const COLLECTION = `/cards/si/${HERO_SET_ID}`;
const stack = (page: Page, name: RegExp | string) => page.locator('[data-stack]').and(page.getByLabel(name));
/** A numbered counter, written as `Damage: 1`. */
const counter = (page: Page, text: string) => {
  const [name, value] = text.split(': ');
  return page.getByRole('spinbutton', { name, exact: true }).and(page.locator(`[aria-valuenow="${value}"]`));
};
const handTab = (page: Page, name: RegExp) => page.getByRole('button', { name });

const addCards = async (page: Page, text: string) => {
  await page.locator('#add-cards').fill(text);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/^Added \d+ card/)).toBeVisible();
};
/** The top card of the first hand's deck, into the hand being shown. */
const draw = async (page: Page) => {
  await stack(page, /^Hand 1 deck/).focus();
  await page.keyboard.press('1');
};
const middle = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const drag = async (page: Page, from: Locator, to: Locator) => {
  const start = await middle(from);
  const end = await middle(to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 20, start.y + 20, { steps: 3 });
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
};

/** Turns the hero chooser's pages to a hero. */
const showHero = async (page: Page, name: string) => {
  await expect(page.getByRole('list', { name: 'Heroes' })).toBeVisible();
  while (!await page.getByRole('button', { name }).isVisible()) await page.getByRole('button', { name: 'Next page of heroes' }).click();
};

test('a deck is built, exported, kept through a refresh, and played', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/deckbuilder');
  await showHero(page, 'Spider-Man Peter Parker');
  await page.getByRole('button', { name: 'Spider-Man Peter Parker' }).click();
  await page.getByRole('searchbox', { name: 'Name, trait or card text' }).fill('nick fury');
  await page.locator('section', { has: page.getByRole('heading', { name: 'Cards', exact: true }) })
    .getByRole('button', { name: 'Add Nick Fury, 0 of 1 in deck', exact: true }).click();
  await expect(page.getByText('16 of 40-50 cards')).toBeVisible();

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Copy for the simulator' }).click();
  await expect(page.getByText(/then choose Spider-Man \(Peter Parker\)/)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1x Nick Fury');

  await page.reload();
  await expect(page.getByText('16 of 40-50 cards')).toBeVisible();

  await page.getByRole('link', { name: 'Play this deck' }).click();
  await expect(stack(page, /^Hand 1 deck 16 cards, Face-down player card$/)).toBeVisible();
  await expect(stack(page, 'Peter Parker')).toBeVisible();
  // The request has left the address, so a refresh does not add the deck twice.
  await expect(page).toHaveURL('/play');
  await page.reload();
  await expect(stack(page, /^Hand 1 deck/)).toHaveCount(1);
});

test('a filtered page sends exactly the cards it shows', async ({ page }) => {
  await page.goto(`${COLLECTION}?kind=Ally`);
  await page.getByRole('link', { name: 'Add to play area' }).click();
  await expect(page.getByText('Added 1 card.')).toBeVisible();
  await expect(stack(page, 'Plain Ally')).toHaveCount(1);
});

test('a first import is shown whole', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, COLLECTION);
  const surface = (await page.locator('[data-stack]').first().locator('xpath=ancestor::*[@data-surface]').boundingBox())!;
  for (const card of await page.locator('[data-stack]').all()) {
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(surface.y);
    expect(box.y + box.height).toBeLessThanOrEqual(surface.y + surface.height);
  }
});

test('cards move between the table, hands and piles, and undo returns them', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '/card/90001');
  await addCards(page, '/card/90002');

  await drag(page, stack(page, 'Web'), stack(page, 'Tangled Strand'));
  await expect(stack(page, 'Web, 2 cards')).toBeVisible();

  // A drag takes only the top card, and the whole drag is one undo.
  await drag(page, stack(page, 'Web, 2 cards'), page.locator('[data-hand-drop]'));
  await expect(handTab(page, /^Hand 1 \(1\)$/)).toBeVisible();
  await expect(stack(page, 'Tangled Strand')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(stack(page, 'Web, 2 cards')).toBeVisible();
  await page.keyboard.press('Control+y');

  await page.getByRole('button', { name: 'Add a hand' }).click();
  await drag(page, page.locator('[data-hand-card]'), handTab(page, /^Hand 2/));
  await expect(handTab(page, /^Hand 2 \(1\)$/)).toBeVisible();
  await page.keyboard.press('Shift+2');
  await expect(handTab(page, /^Hand 2/)).toHaveAttribute('aria-pressed', 'true');

  await drag(page, page.locator('[data-hand-card]'), stack(page, 'Tangled Strand'));
  await expect(stack(page, 'Web, 2 cards')).toBeVisible();
  await page.reload();
  await expect(stack(page, 'Web, 2 cards')).toBeVisible();
  await expect(handTab(page, /^Hand 2/)).toHaveAttribute('aria-pressed', 'true');
});

test('dragging a deck takes its top card, and holding it first moves all of it', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '3x Haymaker\n3x Energy');
  const deck = stack(page, /^Hand 1 deck/);
  const cards = page.locator('[data-stack]');
  const home = await middle(deck);
  const move = async (x: number, y: number, hold = 0) => {
    const from = await middle(deck);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    if (hold) await page.waitForTimeout(hold);
    await page.mouse.move(from.x + x, from.y + y, { steps: 8 });
    await page.mouse.up();
  };

  await move(250, 0);
  await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
  await expect(stack(page, /^Face-down player card$/)).toHaveCount(1);
  expect(await middle(deck)).toEqual(home);

  // Put straight back, or let go off the table, the card returns and leaves nothing behind.
  await move(12, 12);
  await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
  await drag(page, deck, page.locator('#add-cards'));
  await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
  await expect(cards).toHaveCount(2);

  await move(0, -200, 1150);
  await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
  await expect(cards).toHaveCount(2);
  expect((await middle(deck)).y).toBeCloseTo(home.y - 200, 0);
});

test('a card can be played entirely from the keyboard', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '/card/90001');
  await stack(page, 'Tangled Strand').focus();
  await page.keyboard.press('f');
  await expect(stack(page, 'Face-down player card')).toBeFocused();
  await page.keyboard.press('f');
  await page.keyboard.press('ArrowRight');
  await expect(stack(page, 'Tangled Strand')).toBeFocused();

  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Damage' }).press('Enter');
  await counter(page, 'Damage: 1').press('ArrowUp');
  await counter(page, 'Damage: 2').press('Enter');
  await counter(page, 'Damage: 3').press('ArrowDown');
  await counter(page, 'Damage: 2').press('Delete');
  await expect(page.locator('[data-counter]')).toHaveCount(0);

  await stack(page, 'Tangled Strand').press('1');
  await expect(handTab(page, /^Hand 1 \(1\)$/)).toBeVisible();
});

test('an ambiguous or unknown decklist line is settled by the player', async ({ page }) => {
  await page.goto('/play');
  await page.locator('#add-cards').fill('3x Drop Kick\n1x Nick Fury\n1x Nobody');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText(/^Nobody: not found/)).toBeVisible();
  await page.getByLabel(/1x Nick Fury/).selectOption('01084');
  await page.getByRole('button', { name: 'Add these cards' }).click();
  await expect(page.getByText('Added 4 cards. Skipped 1 line.')).toBeVisible();
});

test('a MarvelCDB deck arrives with its hero, from a link or as text', async ({ page }) => {
  const asked: string[] = [];
  await page.route('https://marvelcdb.com/**', route => {
    asked.push(route.request().url());
    const headers = { 'access-control-allow-origin': '*' };
    // A private or unknown deck gets an empty page without the header that lets a browser read it.
    return route.request().url().endsWith('/deck/7')
      ? route.fulfill({ json: { hero_code: '64001a', slots: { '64003': 1, '05030': 3 } }, headers })
      : route.fulfill({ body: '', contentType: 'text/html' });
  });
  await page.goto('/play');
  await addCards(page, 'https://marvelcdb.com/deck/view/7?deck_name=Punch');
  await expect(stack(page, /^Hand 1 deck 4 cards/)).toBeVisible();
  await expect(stack(page, 'Danny Rand')).toHaveCount(1);
  expect(asked).toEqual(['https://marvelcdb.com/api/public/deck/7']);

  await page.locator('#add-cards').fill('https://marvelcdb.com/deck/view/8');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('may be private');

  await page.getByRole('button', { name: 'Clear table' }).click();
  await addCards(page, "Punch\n\nIron Fist\nPacks: From Ms. Marvel to Iron Fist\n\nEvents\n1x Dragon Punch (Iron Fist)\n3x Melee (Ms. Marvel)\n\n\nAllies\n1x Ironheart (Wasp)");
  await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
  await expect(stack(page, 'Danny Rand')).toHaveCount(1);
});

test('a link to another site is refused without contacting it', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', request => { if (new URL(request.url()).hostname.endsWith('example.com')) outside.push(request.url()); });
  await page.goto('/play?add=https://example.com/secret');
  await expect(page.locator('main').getByRole('alert')).toContainText('not an Octobot page');
  expect(outside).toEqual([]);
});

const palette = (page: Page, name: string) => page.getByRole('button', { name: `Add ${name}`, exact: true });

test('each counter type is dragged onto the table, and onto a card that then carries it', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '/card/90001');
  const card = stack(page, 'Tangled Strand');
  await drag(page, palette(page, 'Damage counter'), card);
  await expect(counter(page, 'Damage: 1')).toBeVisible();

  const surface = (await page.locator('[data-surface]').boundingBox())!;
  for (const [name, kind, x] of [['Threat', 'threat', 60], ['All purpose', 'general', 160]] as const) {
    const start = await middle(palette(page, `${name} counter`));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(surface.x + x, surface.y + 80, { steps: 8 });
    await page.mouse.up();
    // One only: the click that ends the drag must not add a second.
    await expect(counter(page, `${name}: 1`)).toHaveCount(1);
    await expect(counter(page, `${name}: 1`).locator(`[data-token="${kind}"]`)).toHaveCount(1);
    const at = await middle(counter(page, `${name}: 1`).locator('svg'));
    expect(Math.hypot(at.x - surface.x - x, at.y - surface.y - 80)).toBeLessThan(4);
  }
  await expect(counter(page, 'Damage: 1').locator('[data-token="damage"]')).toHaveCount(1);

  const before = await middle(counter(page, 'Damage: 1'));
  await card.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await middle(counter(page, 'Damage: 1'))).x).toBeGreaterThan(before.x + 5);
  await page.reload();
  await expect(counter(page, 'Threat: 1')).toBeVisible();
});

test('a click or key press adds a counter, to the selected card when there is one', async ({ page }) => {
  await page.goto('/play');
  await palette(page, 'Threat counter').press('Enter');
  await palette(page, 'Threat counter').click();
  await expect(counter(page, 'Threat: 1')).toHaveCount(2);

  await addCards(page, '/card/90001');
  await stack(page, 'Tangled Strand').click();
  await palette(page, 'Damage counter').click();
  const card = (await stack(page, 'Tangled Strand').boundingBox())!;
  const at = await middle(counter(page, 'Damage: 1'));
  expect(at.x).toBeGreaterThan(card.x);
  expect(at.x).toBeLessThan(card.x + card.width);
});

test('clicks change a counter, dragging only moves it, and the panel takes it back', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '/card/90001');
  await stack(page, 'Tangled Strand').click();
  await palette(page, 'Damage counter').click();
  const token = page.getByRole('spinbutton', { name: 'Damage' });
  await expect(token.getByRole('button')).toHaveCount(0);

  await token.click();
  await token.click();
  await expect(counter(page, 'Damage: 3')).toBeVisible();
  await token.click({ button: 'right' });
  await expect(counter(page, 'Damage: 2')).toBeVisible();
  // The right click is the counter's own, not the card's under it.
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const before = await middle(token);
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x + 200, before.y, { steps: 6 });
  await page.mouse.up();
  expect((await middle(token)).x).toBeCloseTo(before.x + 200, 0);
  await expect(counter(page, 'Damage: 2')).toBeVisible();

  await drag(page, token, palette(page, 'Damage counter'));
  await expect(token).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(counter(page, 'Damage: 2')).toBeVisible();
});

test('a card or counter let go over the panel is not lost behind it', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '/card/90001');
  const before = await middle(stack(page, 'Tangled Strand'));
  await drag(page, stack(page, 'Tangled Strand'), page.locator('#add-cards'));
  expect(await middle(stack(page, 'Tangled Strand'))).toEqual(before);
  await drag(page, palette(page, 'Damage counter'), page.locator('#add-cards'));
  await expect(page.locator('[data-counter]')).toHaveCount(0);
});

for (const [width, height] of [[1440, 900], [1366, 768], [1024, 700]]) {
  test(`the table takes most of a ${width}x${height} window, with no page scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/play');
    await addCards(page, COLLECTION);
    await draw(page);
    const table = (await page.locator('[data-surface]').boundingBox())!;
    expect(table.height / height).toBeGreaterThan(0.85);
    expect(table.width / width).toBeGreaterThan(0.65);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height);
    const panel = (await page.getByRole('button', { name: 'Undo' }).boundingBox())!;
    expect(panel.x + panel.width).toBeLessThan(table.x);
    await expect(page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Search' })).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Github' })).toBeInViewport();
  });
}

/** Every card lies inside the table, so a size change did not leave the view stale. */
const expectCardsWhole = (page: Page) => expect.poll(() => page.evaluate(() => {
  const table = document.querySelector('[data-surface]')!.getBoundingClientRect();
  return [...document.querySelectorAll('[data-stack]')].every(element => {
    const card = element.getBoundingClientRect();
    return card.top >= table.top && card.bottom <= table.bottom && card.left >= table.left && card.right <= table.right;
  });
})).toBe(true);

test('full screen shows the table, menus and dialogs, refits the cards, and follows the browser out', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/play');
  await addCards(page, COLLECTION);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeVisible();
  expect(await page.evaluate(() => document.fullscreenElement?.querySelector('[data-surface]') !== null)).toBe(true);
  // Whatever is at the top edge belongs to the play area, so the site bar is covered.
  await expect.poll(() => page.evaluate(() => document.elementFromPoint(40, 4)?.closest('header, nav') ?? null)).toBeNull();
  await expectCardsWhole(page);

  await stack(page, /^Hand 1 deck/).click({ button: 'right' });
  await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Search' }).click();
  const close = page.getByRole('dialog', { name: 'Cards in this pile' }).getByRole('button', { name: 'Close', exact: true });
  // A real click fails if anything covers the dialog.
  await close.click();

  // Ended by the browser, as Esc does, rather than by the page's button.
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByRole('button', { name: 'Full screen', exact: true })).toBeVisible();
  await expectCardsWhole(page);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await page.getByRole('button', { name: 'Exit full screen' }).click();
  await expect(page.getByRole('button', { name: 'Full screen', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
});

test('without the Fullscreen API the table fills the window, and Esc leaves', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.goto('/play');
  await addCards(page, COLLECTION);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  const table = (await page.locator('[data-surface]').boundingBox())!;
  expect(table.height).toBeGreaterThan(670);
  await expectCardsWhole(page);
  await stack(page, /^Hand 1 deck/).click({ button: 'right' });
  await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Close' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Full screen', exact: true })).toBeVisible();
});

test('on a phone the table comes first and the controls follow it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/play');
  const table = (await page.locator('[data-surface]').boundingBox())!;
  expect(table.height).toBeGreaterThan(812 / 2);
  for (const name of ['Damage', 'Threat', 'All purpose']) await expect(palette(page, `${name} counter`)).toBeInViewport({ ratio: 1 });
  await page.getByRole('region', { name: 'Table' }).getByRole('button', { name: 'Add cards' }).click();
  await expect(page.locator('#add-cards')).toBeFocused();
  await expect(page.locator('#add-cards')).toBeInViewport();
});

test.describe('with touch', () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  test('a counter is dragged up onto the table with a finger', async ({ page, context }) => {
    await page.goto('/play');
    const from = await middle(palette(page, 'Threat counter'));
    const to = await middle(page.locator('[data-surface]'));
    const touch = await context.newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: from.x, y }] });
    await send('touchStart', from.y);
    for (let step = 1; step <= 10; step += 1) {
      await send('touchMove', from.y + ((to.y - from.y) * step) / 10);
      // At finger speed: after an instant flick, Chrome spends the next tap on stopping the fling.
      await page.waitForTimeout(30);
    }
    await send('touchEnd');
    await expect(counter(page, 'Threat: 1')).toHaveCount(1);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    const at = await middle(counter(page, 'Threat: 1'));
    await page.touchscreen.tap(at.x, at.y);
    await page.touchscreen.tap(at.x, at.y);
    await expect(counter(page, 'Threat: 3')).toBeVisible();
    // One long press lowers it once, though the browser may also report a right-click.
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await page.waitForTimeout(900);
    await send('touchEnd');
    await page.waitForTimeout(200);
    await expect(counter(page, 'Threat: 2')).toBeVisible();
  });
});

test('a health tracker takes a typed number, and digits elsewhere still draw', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '3x Haymaker\n3x Energy');
  await palette(page, 'Health tracker').click();
  await counter(page, 'Health: 10').hover();
  await page.keyboard.type('45');
  await expect(counter(page, 'Health: 45')).toBeVisible();
  await expect(page.locator('[data-hand-card]')).toHaveCount(0);
  // Both digits are one step.
  await page.keyboard.press('Control+z');
  await expect(counter(page, 'Health: 10')).toBeVisible();
  await counter(page, 'Health: 10').click({ button: 'right' });
  await expect(counter(page, 'Health: 9')).toBeVisible();

  await counter(page, 'Health: 9').click();
  // Its corner, as the tracker covers the middle.
  const corner = { position: { x: 8, y: 8 } };
  await stack(page, /^Hand 1 deck/).hover(corner);
  await page.keyboard.press('2');
  await expect(page.locator('[data-hand-card]')).toHaveCount(2);
  await expect(counter(page, 'Health: 10')).toBeVisible();

  // Without a keyboard, the card's menu sets it.
  await stack(page, /^Hand 1 deck/).click({ button: 'right', ...corner });
  const menu = page.getByRole('dialog', { name: 'Card actions' });
  await menu.getByLabel('Health', { exact: true }).fill('14');
  await menu.getByRole('button', { name: 'Add health' }).click();
  await expect(counter(page, 'Health: 14')).toBeVisible();
});

test('the first player token passes between cards, and there is only ever one', async ({ page }) => {
  await page.goto('/play');
  await palette(page, 'First player token').click();
  const before = await middle(token(page, 'First player'));
  await addCards(page, '/card/90001');
  await stack(page, 'Tangled Strand').click();
  await palette(page, 'First player token').click();
  await expect(token(page, 'First player')).toHaveCount(1);
  expect(await middle(token(page, 'First player'))).not.toEqual(before);
  await page.reload();
  await expect(token(page, 'First player')).toHaveCount(1);
});

const token = (page: Page, name: string) => page.locator('[data-counter]').and(page.getByLabel(name, { exact: true }));

test('an acceleration token has no number, and adding another is how it grows', async ({ page }) => {
  await page.goto('/play');
  const acceleration = token(page, 'Acceleration');
  await palette(page, 'Acceleration counter').press('Enter');
  await palette(page, 'Acceleration counter').click();
  await expect(acceleration).toHaveCount(2);
  // A click changes nothing; a right-click or Delete takes one away, and undo returns it.
  await acceleration.first().click();
  await expect(acceleration).toHaveCount(2);
  await acceleration.first().click({ button: 'right' });
  await expect(acceleration).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(acceleration).toHaveCount(2);
  await acceleration.first().press('Delete');
  await expect(acceleration).toHaveCount(1);
  await page.reload();
  await expect(acceleration).toHaveCount(1);
  await drag(page, acceleration, palette(page, 'Acceleration counter'));
  await expect(acceleration).toHaveCount(0);
});

test('status cards hang below their card at their printed size, can be read, and leave', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '/card/90001');
  const card = stack(page, 'Tangled Strand');
  await drag(page, palette(page, 'Stunned status card'), card);
  await card.click();
  await palette(page, 'Tough status card').click();
  const below = async (name: string) => {
    const host = (await card.boundingBox())!;
    const status = (await token(page, name).locator('img').boundingBox())!;
    return { gap: (status.y - host.y - host.height) / host.height, width: status.width / Math.min(host.width, host.height) };
  };
  // Nothing of the card is hidden, and the second leaves the first one's name in view.
  expect((await below('Stunned')).gap).toBeCloseTo(0, 1);
  expect((await below('Stunned')).width).toBeCloseTo(1, 1);
  expect((await below('Tough')).gap).toBeCloseTo(37 / 183, 1);
  await card.focus();
  await page.keyboard.press('e');
  await expect.poll(async () => Math.abs((await below('Stunned')).gap)).toBeLessThan(0.03);
  await page.keyboard.press('q');

  // Read by click, by key, or while Alt is held.
  const enlarged = page.getByRole('button', { name: 'Tough, enlarged. Close' });
  await token(page, 'Tough').click();
  await enlarged.click();
  await token(page, 'Tough').press('Enter');
  await enlarged.click();
  await token(page, 'Tough').hover();
  await page.keyboard.down('Alt');
  await expect(enlarged).toBeVisible();
  await page.keyboard.up('Alt');
  await expect(enlarged).toHaveCount(0);

  await token(page, 'Stunned').press('Delete');
  await expect(token(page, 'Stunned')).toHaveCount(0);
  await drag(page, token(page, 'Tough'), palette(page, 'Tough status card'));
  await expect(token(page, 'Tough')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(token(page, 'Tough')).toHaveCount(1);
});

test.describe('turning what is held', () => {
  const turn = (locator: Locator) => locator.evaluate(element => Number(/rotate\((-?\d+)deg\)/.exec((element as HTMLElement).style.transform)?.[1]));
  const hold = async (page: Page, from: Locator, x: number, y: number, keys: string[], { wait = 0, early = false, corner = false } = {}) => {
    const surface = (await page.locator('[data-surface]').boundingBox())!;
    const box = (await from.boundingBox())!;
    const start = corner ? { x: box.x + 6, y: box.y + 6 } : { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.waitForTimeout(wait);
    if (early) for (const key of keys) await page.keyboard.press(key);
    await page.mouse.move(surface.x + x, surface.y + y, { steps: 8 });
    if (!early) for (const key of keys) await page.keyboard.press(key);
    return { x: surface.x + x, y: surface.y + y };
  };

  test('turns one card about the pointer, and returns it whole when let go off the table', async ({ page }) => {
    await page.goto('/play');
    await addCards(page, '/card/90001');
    const card = stack(page, 'Tangled Strand');
    const before = await middle(card);
    const pointer = await hold(page, card, 200, 200, ['e'], { corner: true });
    // Shown at once, before letting go.
    expect(await turn(card)).toBe(90);
    const box = (await card.boundingBox())!;
    expect(pointer.x).toBeGreaterThan(box.x);
    expect(pointer.x).toBeLessThan(box.x + box.width);
    expect(pointer.y).toBeGreaterThan(box.y);
    expect(pointer.y).toBeLessThan(box.y + box.height);
    await page.mouse.up();
    expect((await middle(card)).x).toBeCloseTo(box.x + box.width / 2, 0);
    // Just after letting go, the keys still mean this card.
    await page.keyboard.press('e');
    await expect.poll(() => turn(card)).toBe(180);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect.poll(() => turn(card)).toBe(0);
    expect((await middle(card)).x).toBeCloseTo(before.x, 0);

    await hold(page, card, 200, 200, ['q', 'f']);
    const panel = await middle(page.locator('#add-cards'));
    await page.mouse.move(panel.x, panel.y, { steps: 4 });
    await page.mouse.up();
    await expect.poll(() => turn(card)).toBe(0);
    await expect(card).toHaveCount(1);
    expect((await middle(card)).x).toBeCloseTo(before.x, 0);
  });

  test('turns only the card taken off a pile, or the whole pile once lifted', async ({ page }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    const deck = stack(page, /^Hand 1 deck/);
    const taken = stack(page, /^(Haymaker|Face-down player card)$/);
    for (const early of [false, true]) {
      await hold(page, deck, 130, 150, ['e', 'f', 'e', 'e'], { early });
      await page.mouse.up();
      await expect(stack(page, /^Haymaker$/)).toHaveCount(1);
      expect([await turn(taken), await turn(deck)]).toEqual([270, 0]);
      await expect(deck).toHaveAccessibleName(/5 cards/);
      await page.keyboard.press('e');
      await expect.poll(() => turn(taken)).toBe(0);
      expect(await turn(deck)).toBe(0);
      // The turn just now, then the whole drag.
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+z');
      await expect(taken).toHaveCount(0);
      await expect(deck).toHaveAccessibleName(/6 cards/);
    }

    const before = await middle(deck);
    await hold(page, deck, 250, 200, ['q'], { wait: 1200 });
    await page.mouse.up();
    expect(await turn(deck)).toBe(270);
    await expect(deck).toHaveAccessibleName(/6 cards/);
    await page.keyboard.press('Control+z');
    expect(await turn(deck)).toBe(0);
    expect((await middle(deck)).x).toBeCloseTo(before.x, 0);
  });

  test('turns a card from the hand, which lands turned and returns upright', async ({ page }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    await draw(page);
    const inHand = page.locator('[data-hand-card]');
    for (const early of [false, true]) {
      await hold(page, inHand, 130, 150, ['e'], { early });
      await page.mouse.up();
      const landed = stack(page, /^Haymaker$/);
      expect(await turn(landed)).toBe(90);
      await page.keyboard.press('e');
      await expect.poll(() => turn(landed)).toBe(180);
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+z');
      await expect(inHand).toHaveCount(1);
      await expect(landed).toHaveCount(0);
    }
  });

  test('turns every selected stack in place, as without holding them', async ({ page }) => {
    await page.goto('/play');
    await addCards(page, '/card/90001');
    await addCards(page, '3x Haymaker\n3x Energy');
    const card = stack(page, 'Tangled Strand');
    const deck = stack(page, /^Hand 1 deck/);
    await card.click();
    await deck.click({ modifiers: ['Shift'] });
    const apart = (await middle(deck)).x - (await middle(card)).x;
    await hold(page, card, 200, 200, ['e']);
    await page.mouse.up();
    expect([await turn(card), await turn(deck)]).toEqual([90, 90]);
    expect((await middle(deck)).x - (await middle(card)).x).toBeCloseTo(apart, 0);
    await page.keyboard.press('Control+z');
    expect([await turn(card), await turn(deck)]).toEqual([0, 0]);
  });
});

test('F flips what is being dragged, as part of the same undo', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '3x Haymaker\n3x Energy');
  const deck = stack(page, /^Hand 1 deck/);
  const surface = (await page.locator('[data-surface]').boundingBox())!;
  const carry = async (from: Locator, x: number, y: number) => {
    const start = await middle(from);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(surface.x + x, surface.y + y, { steps: 8 });
    await page.keyboard.press('f');
    await page.mouse.up();
  };

  await carry(deck, 130, 150);
  await expect(stack(page, /^Haymaker$/)).toHaveCount(1);
  await expect(deck).toHaveAccessibleName('Hand 1 deck 5 cards, Face-down player card');
  await page.keyboard.press('Control+z');
  await expect(stack(page, /^Hand 1 deck 6 cards, Face-down player card$/)).toBeVisible();

  // A card from the hand starts face up, so it lands face down.
  await draw(page);
  await carry(page.locator('[data-hand-card]'), 130, 150);
  await expect(stack(page, /^Face-down player card$/)).toHaveCount(1);
  await expect(page.locator('[data-hand-card]')).toHaveCount(0);
});

test('F never turns the deck over when its top card was the one taken', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '3x Haymaker\n3x Energy');
  const deck = stack(page, /^Hand 1 deck/);
  const surface = (await page.locator('[data-surface]').boundingBox())!;
  const spot = { x: surface.x + 130, y: surface.y + 150 };
  const grab = async () => {
    const start = await middle(deck);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
  };

  // Just after letting go, without moving the mouse again.
  await grab();
  await page.mouse.move(spot.x, spot.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.press('f');
  await expect(deck).toHaveAccessibleName('Hand 1 deck 5 cards, Face-down player card');
  await expect(stack(page, /^Haymaker$/)).toHaveCount(1);
  // And after moving it a little, still over the card.
  await page.mouse.move(spot.x + 5, spot.y + 5);
  await page.keyboard.press('f');
  await expect(deck).toHaveAccessibleName('Hand 1 deck 5 cards, Face-down player card');
  await expect(stack(page, /^Face-down player card$/)).toHaveCount(1);

  // Grabbed, but F comes before the card has moved.
  await grab();
  await page.keyboard.press('f');
  await page.mouse.move(spot.x, spot.y + 250, { steps: 8 });
  await page.mouse.up();
  await expect(deck).toHaveAccessibleName('Hand 1 deck 4 cards, Face-down player card');
  await expect(stack(page, /^Haymaker$/)).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(deck).toHaveAccessibleName('Hand 1 deck 5 cards, Face-down player card');
});

test.describe('the trash', () => {
  const trashed = (page: Page, count: number) => expect(page.getByRole('button', { name: `Trash (${count})`, exact: true })).toBeVisible();

  test('Delete sends what is pointed at, selected or held, and never more', async ({ page }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    const deck = stack(page, /^Hand 1 deck/);
    const surface = (await page.locator('[data-surface]').boundingBox())!;
    const inHand = page.locator('[data-hand-card]');

    // Typing is only typing.
    await deck.click();
    await page.locator('#add-cards').fill('abc');
    await page.locator('#add-cards').press('Backspace');
    await page.locator('#add-cards').press('Delete');
    await trashed(page, 0);
    await page.locator('#add-cards').fill('');

    // The hand card under the pointer, though the deck was the last thing clicked. A second press finds nothing.
    await draw(page);
    await deck.click();
    await inHand.hover();
    await page.keyboard.press('Delete');
    await page.keyboard.press('Delete');
    await trashed(page, 1);
    await expect(deck).toHaveAccessibleName(/5 cards/);

    // The card just taken off the deck: before moving, on the way, and after dropping. Each drag is one undo.
    const grab = async () => {
      const start = await middle(deck);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
    };
    const carry = () => page.mouse.move(surface.x + 130, surface.y + 150, { steps: 8 });
    for (const when of ['grabbed', 'held', 'dropped'] as const) {
      await grab();
      if (when !== 'grabbed') await carry();
      if (when === 'dropped') await page.mouse.up();
      await page.keyboard.press('Delete');
      await page.keyboard.press('Delete');
      await page.mouse.up();
      await trashed(page, 2);
      await expect(deck).toHaveAccessibleName(/4 cards/);
      await expect(page.locator('[data-stack]')).toHaveCount(1);
      await page.keyboard.press('Control+z');
      if (when === 'dropped') await page.keyboard.press('Control+z');
      await trashed(page, 1);
      await expect(deck).toHaveAccessibleName(/5 cards/);
    }

    // A counter under the pointer goes alone, then the pile itself.
    await deck.click();
    await palette(page, 'Damage counter').click();
    await counter(page, 'Damage: 1').hover();
    await page.keyboard.press('Delete');
    await expect(counter(page, 'Damage: 1')).toHaveCount(0);
    await expect(deck).toHaveAccessibleName(/5 cards/);
    await deck.focus();
    await page.keyboard.press('Delete');
    await trashed(page, 6);
    await expect(page.locator('[data-stack]')).toHaveCount(0);
    await page.reload();
    await trashed(page, 6);
  });

  test('gives cards back from its window, and takes them from the menu', async ({ page }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    await stack(page, /^Hand 1 deck/).click({ button: 'right' });
    await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Trash', exact: true }).click();
    await page.getByRole('button', { name: 'Trash (6)' }).click();

    const dialog = page.getByRole('dialog', { name: 'Trash' });
    await expect(dialog.getByRole('status')).toContainText('6 cards, newest first');
    await expect(dialog.getByRole('button', { name: 'Shuffle and close' })).toHaveCount(0);
    expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations.map(({ id }) => id)).toEqual([]);
    await dialog.getByRole('searchbox').fill('energy');
    await expect(dialog.locator('li')).toHaveCount(3);
    for (const place of ['Table', 'Table', 'Hand']) {
      await dialog.locator('[data-pile-card]').first().click();
      await dialog.getByRole('group').getByRole('button', { name: place }).click();
    }
    await dialog.getByRole('button', { name: 'Close' }).click();
    await trashed(page, 3);
    // Side by side, not in one heap.
    await expect(stack(page, /^Energy$/)).toHaveCount(2);
    await expect(page.locator('[data-hand-card]')).toHaveCount(1);
    await page.locator('[data-hand-card]').click();
    await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Trash', exact: true }).click();
    await trashed(page, 4);
    await page.getByRole('button', { name: 'Clear table' }).click();
    await trashed(page, 0);
  });
});

test('a card image is shown whole, with nothing trimmed and no bars, wherever it is drawn', async ({ page }) => {
  // The sizes of the official images; Keep Up the Pressure is printed sideways.
  await page.route('**/api/card-images/**', route => {
    const [width, height] = route.request().url().includes(SIDEWAYS_ID) ? [1030, 710] : [715, 1035];
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>` });
  });
  /** The most that is cut off or left empty at any edge pair, as a share of the box. */
  const worst = (images: Locator) => images.evaluateAll(elements => Math.max(...elements.map(element => {
    const image = element as HTMLImageElement;
    const box = [image.clientWidth, image.clientHeight];
    const natural = [image.naturalWidth, image.naturalHeight];
    const fits = box.map((size, axis) => size / natural[axis]);
    const scale = getComputedStyle(image).objectFit === 'cover' ? Math.max(...fits) : Math.min(...fits);
    return natural[0] === 0 ? 1 : Math.max(...box.map((size, axis) => Math.abs(natural[axis] * scale - size) / size));
  })));
  const art = page.locator('[data-stack] img[data-orientation]');

  await page.goto('/play');
  await addCards(page, '1x Haymaker\n1x Energy\n1x Keep Up the Pressure');
  await stack(page, /3 cards/).click({ button: 'right' });
  await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Search' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cards in this pile' });
  await expect.poll(() => worst(dialog.locator('li', { hasNotText: 'Pressure' }).locator('img'))).toBeLessThan(0.01);
  for (const left of [2, 1, 0]) {
    await dialog.locator('[data-pile-card]').first().click();
    await dialog.getByRole('button', { name: 'Table' }).click();
    await expect(dialog.locator('li')).toHaveCount(left);
  }
  await dialog.getByRole('button', { name: 'Close' }).click();

  await expect(art.first()).toBeVisible();
  await expect.poll(() => worst(art)).toBeLessThan(0.01);
  const top = page.locator('[data-stack]').last();
  await top.focus();
  await page.keyboard.press('e');
  expect(await worst(art)).toBeLessThan(0.01);
  await page.keyboard.down('Alt');
  await expect.poll(() => worst(page.getByRole('button', { name: /enlarged\. Close/ }).locator('img'))).toBeLessThan(0.01);
  await page.keyboard.up('Alt');
});

test('cards are only drawn from a pile the player chooses', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '3x Haymaker\n3x Energy');
  await expect(page.getByRole('button', { name: /^Draw/ })).toHaveCount(0);
  await page.locator('#add-cards').blur();
  await page.keyboard.press('2');
  await expect(page.locator('[data-hand-card]')).toHaveCount(0);
  await stack(page, /^Hand 1 deck 6 cards/).hover();
  await page.keyboard.press('2');
  await expect(page.locator('[data-hand-card]')).toHaveCount(2);
});

test('a discard pile stays upright under a sideways card, until it is turned', async ({ page }) => {
  await page.goto('/play');
  await addCards(page, '1x Haymaker\n1x Keep Up the Pressure');
  await draw(page);
  await draw(page);
  const discard = async (name: string) => {
    await page.locator('[data-hand-card]').and(page.getByLabel(name)).click();
    await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Discard' }).click();
  };
  await discard('Haymaker');
  await discard('Keep Up the Pressure');
  const pile = stack(page, /^Hand 1 discard 2 cards, Keep Up the Pressure$/);
  const shape = async (locator: Locator) => { const { x, y, width, height } = (await locator.boundingBox())!; return { x, y, width, height }; };
  const upright = await shape(pile);
  expect(upright.height).toBeGreaterThan(upright.width * 1.3);
  // The turned art fills the pile exactly.
  const art = await shape(pile.locator('img'));
  for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(art[side] - upright[side])).toBeLessThan(1);

  await pile.focus();
  await page.keyboard.press('e');
  const turned = await shape(pile);
  expect(turned.width).toBeGreaterThan(turned.height * 1.3);
});

test.describe('the search window', () => {
  const openSearch = async (page: Page) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy\n2x Uppercut');
    await stack(page, /^Hand 1 deck/).click({ button: 'right' });
    await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Search' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cards in this pile' });
    return {
      dialog,
      filter: dialog.getByRole('searchbox', { name: 'Filter by name or type' }),
      card: (name: string) => dialog.getByRole('button', { name, exact: true }),
      options: dialog.getByRole('group'),
    };
  };
  const violations = async (page: Page) =>
    (await new AxeBuilder({ page }).include('dialog').analyze()).violations.map(({ id, nodes }) => [id, nodes[0].html]);

  test('shows options only for the one selected card, without moving the others', async ({ page }) => {
    const { dialog, card, options } = await openSearch(page);
    await expect(options).toHaveCount(0);
    expect(await violations(page)).toEqual([]);
    const places = () => dialog.locator('li').evaluateAll(items => items.map(item => JSON.stringify(item.getBoundingClientRect())));
    const before = await places();

    await card('Haymaker').first().click();
    await expect(options).toHaveAccessibleName('Move Haymaker');
    await expect(card('Haymaker').first()).toHaveAttribute('aria-pressed', 'true');
    expect(await places()).toEqual(before);
    expect(await violations(page)).toEqual([]);
    await card('Energy').first().click();
    await expect(options).toHaveAccessibleName('Move Energy');
    // Its top edge, clear of the options laid over it.
    await card('Energy').first().click({ position: { x: 60, y: 8 } });
    await expect(options).toHaveCount(0);

    await card('Energy').first().click();
    await options.getByRole('button', { name: 'Hand' }).click();
    await expect(card('Energy')).toHaveCount(2);
    await expect(options).toHaveCount(0);
    await expect(page.locator('[data-hand-card]')).toHaveCount(1);
  });

  test('filters as you type, by name and type, and drops a hidden selection', async ({ page }) => {
    const { dialog, filter, card, options } = await openSearch(page);
    await expect(filter).toBeFocused();
    await card('Haymaker').first().click();
    await filter.fill('HÁY');
    await expect(card('Haymaker')).toHaveCount(3);
    await expect(dialog.getByRole('status')).toContainText('3 of 8 cards');
    await expect(options).toHaveCount(1);
    await filter.fill('resource');
    await expect(card('Energy')).toHaveCount(3);
    await expect(card('Haymaker')).toHaveCount(0);
    await filter.fill('');
    await expect(options).toHaveCount(0);
    await filter.fill('zzz');
    await expect(dialog.getByText('No cards match that filter.')).toBeVisible();
    await expect(dialog.getByRole('status')).toContainText('0 of 8 cards');
  });

  test('works from the keyboard, with focus going on to the next card', async ({ page }) => {
    const { dialog, filter, card, options } = await openSearch(page);
    await filter.fill('haymaker');
    await page.keyboard.press('Tab');
    await expect(card('Haymaker').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(options.getByRole('button', { name: 'Hand' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(card('Haymaker')).toHaveCount(2);
    await expect(card('Haymaker').first()).toBeFocused();
    await expect(dialog.getByRole('status')).toContainText('Haymaker moved to your hand.');

    // Back into the pile: the list follows its real order, and focus still moves on.
    await filter.fill('');
    const names = () => dialog.locator('li').evaluateAll(items => items.map(item => item.textContent));
    const top = (await names())[0]!;
    await dialog.locator('li button').first().focus();
    const next = await dialog.locator('li').nth(1).locator('[data-pile-card]').getAttribute('data-pile-card');
    await page.keyboard.press('Space');
    await options.getByRole('button', { name: 'Bottom' }).press('Enter');
    expect((await names()).at(-1)).toBe(top);
    await expect(dialog.locator(`[data-pile-card="${next}"]`)).toBeFocused();
    await expect(dialog.locator('li')).toHaveCount(7);

    // The last match leaves nowhere to go but the count.
    await filter.fill('uppercut');
    for (const left of [1, 0]) {
      await card('Uppercut').first().press('Enter');
      await options.getByRole('button', { name: 'Discard' }).press('Enter');
      await expect(card('Uppercut')).toHaveCount(left);
    }
    await expect(dialog.getByRole('status')).toBeFocused();
  });

  test('shows the top few cards without a filter', async ({ page }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    await stack(page, /^Hand 1 deck/).click({ button: 'right' });
    await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Look at them' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cards in this pile' });
    await expect(dialog.getByRole('searchbox')).toHaveCount(0);
    await expect(dialog.getByRole('status')).toContainText(/^\d cards?, top first/);
    expect(await violations(page)).toEqual([]);
  });

  test.describe('on a phone', () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 } });

    test('does not open the keyboard, and keeps the filter in view', async ({ page }) => {
      await page.goto('/play');
      await addCards(page, '3x Haymaker\n3x Energy\n2x Uppercut');
      await stack(page, /^Hand 1 deck/).focus();
      await page.keyboard.press('Enter');
      await page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Search' }).tap();
      const dialog = page.getByRole('dialog', { name: 'Cards in this pile' });
      await expect(dialog.getByRole('status')).toBeFocused();
      await dialog.locator('[data-pile-card]').last().tap();
      await expect(dialog.getByRole('group').getByRole('button', { name: 'Discard' })).toBeInViewport();
      await expect(dialog.getByRole('searchbox')).toBeInViewport({ ratio: 1 });
      expect(await dialog.evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
    });
  });
});

test.describe('a shuffle', () => {
  const announced = (page: Page) => page.getByRole('status').getByText('Shuffled', { exact: true });
  /** Counts every riffle drawn, however briefly. */
  const countRiffles = async (page: Page) => {
    await page.evaluate(() => {
      const seen = window as unknown as { riffles: number };
      seen.riffles = 0;
      new MutationObserver(changes => changes.forEach(({ addedNodes }) => addedNodes.forEach(node => {
        if (node instanceof Element && node.matches('[data-riffle]')) seen.riffles += 1;
      }))).observe(document.body, { childList: true, subtree: true });
    });
    return () => page.evaluate(() => (window as unknown as { riffles: number }).riffles);
  };

  test('plays for every way to shuffle, replays, and leaves the table free', async ({ page }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    const deck = stack(page, /^Hand 1 deck/);
    const menu = page.getByRole('dialog', { name: 'Card actions' });
    const riffles = await countRiffles(page);

    // Twice in a row, faster than it plays.
    await deck.focus();
    await page.keyboard.press('r');
    await page.keyboard.press('r');
    await expect.poll(riffles).toBe(2);
    await expect(announced(page)).toHaveCount(1);
    // Only the backs: no art of a hidden card.
    await expect(deck.locator('img')).toHaveCount(0);
    // A draw does not wait for it, and undoing shows no shuffle.
    await page.keyboard.press('r');
    await page.keyboard.press('1');
    await expect(deck).toHaveAccessibleName(/5 cards/);
    await page.keyboard.press('r');
    await page.keyboard.press('Control+z');
    await expect(page.locator('[data-riffle]')).toHaveCount(0);
    expect(await riffles()).toBe(4);

    await deck.click({ button: 'right' });
    await menu.getByRole('button', { name: 'Shuffle', exact: true }).click();
    await expect.poll(riffles).toBe(5);
    await deck.click({ button: 'right' });
    await menu.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('button', { name: 'Shuffle and close' }).click();
    await expect.poll(riffles).toBe(6);

    await page.locator('[data-hand-card]').click();
    await menu.getByRole('button', { name: /discard/i }).click();
    await page.getByRole('button', { name: 'Shuffle discard into deck' }).click();
    await expect.poll(riffles).toBe(7);
    await expect(deck).toHaveAccessibleName(/6 cards/);
    await expect(page.locator('[data-riffle]')).toHaveCount(0);
  });

  test('is a still label where motion is unwelcome', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    const deck = stack(page, /^Hand 1 deck/);
    const riffles = await countRiffles(page);
    await deck.focus();
    await page.keyboard.press('r');
    await expect(deck).toContainText('Shuffled');
    await expect(announced(page)).toHaveCount(1);
    await page.keyboard.press('r');
    await expect(deck).toContainText('Shuffled ×2');
    await expect(deck).not.toContainText('Shuffled');
    expect(await riffles()).toBe(0);
  });
});

test.describe('a deck under a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 700 } });

  test('gives its top card, moves whole after a hold, and opens its menu when the hold ends', async ({ page, context }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    const deck = stack(page, /^Hand 1 deck/);
    const touch = await context.newCDPSession(page);
    const press = async (hold: number, dx: number) => {
      const { x, y } = await middle(deck);
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
        touch.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x: at, y }] });
      await send('touchStart', x);
      await page.waitForTimeout(hold);
      for (let step = 1; dx !== 0 && step <= 10; step += 1) {
        await send('touchMove', x + (dx * step) / 10);
        await page.waitForTimeout(20);
      }
      await send('touchEnd');
    };

    await press(50, 220);
    await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
    const before = await middle(deck);
    await press(1200, -120);
    await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
    await expect(page.locator('[data-stack]')).toHaveCount(2);
    expect((await middle(deck)).x).toBeCloseTo(before.x - 120, 0);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await press(800, 0);
    await expect(page.getByRole('dialog', { name: 'Card actions' }).getByRole('button', { name: 'Shuffle', exact: true })).toBeVisible();
  });

  test('gets its card back when the system interrupts the drag', async ({ page, context }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    const touch = await context.newCDPSession(page);
    const { x, y } = await middle(stack(page, /^Hand 1 deck/));
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 5; step += 1) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + step * 30, y }] });
    }
    await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await expect(stack(page, /^Hand 1 deck 6 cards/)).toBeVisible();
    await expect(page.locator('[data-stack]')).toHaveCount(1);
  });

  test('keeps its card under the first finger when a second one touches the table', async ({ page, context }) => {
    await page.goto('/play');
    await addCards(page, '3x Haymaker\n3x Energy');
    const touch = await context.newCDPSession(page);
    const { x, y } = await middle(stack(page, /^Hand 1 deck/));
    const first = { x: x + 150, y, id: 1 };
    const second = { x: x - 200, y: y + 150, id: 2 };
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Array<{ x: number; y: number; id: number }>) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x, y, id: 1 }]);
    for (let step = 1; step <= 5; step += 1) await send('touchMove', [{ x: x + step * 30, y, id: 1 }]);
    const card = page.locator('[data-stack][data-dragged]');
    // Checked once, after any redraw: polling would pass on the place the card had before it jumped.
    const cardIsAt = async (at: number) => {
      await page.waitForTimeout(150);
      expect((await middle(card)).x).toBeCloseTo(at, 0);
    };
    await cardIsAt(first.x);

    await send('touchStart', [first, second]);
    await send('touchMove', [first, { ...second, x: second.x - 40 }]);
    await cardIsAt(first.x);
    // Lifting the second finger does not let go of the card.
    await send('touchEnd', [second]);
    await page.waitForTimeout(150);
    await expect(card).toHaveCount(1);
    await send('touchMove', [{ ...first, x: first.x + 30 }]);
    await expect(card).toHaveCount(1);
    await cardIsAt(first.x + 30);
    await send('touchEnd', []);
    await expect(card).toHaveCount(0);
    await expect(stack(page, /^Hand 1 deck 5 cards/)).toBeVisible();
  });
});

test('a large hand scrolls inside the panel instead of growing the page', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/play');
  await addCards(page, '3x Haymaker\n3x Energy\n3x Uppercut\n3x Drop Kick\n3x First Aid');
  await stack(page, /^Hand 1 deck/).focus();
  await page.keyboard.press('9');
  await page.keyboard.press('3');
  await expect(page.locator('[data-hand-card]')).toHaveCount(12);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(768);
  await expect(handTab(page, /^Hand 1 \(12\)$/)).toBeInViewport();
  await expect(palette(page, 'Damage counter')).toBeInViewport();
  const hand = await page.getByRole('list', { name: 'Hand 1' }).evaluate(list => [list.scrollHeight > list.clientHeight, list.clientHeight > 200]);
  expect(hand).toEqual([true, true]);
  // Two to a row, so the cards are large enough to read.
  const tops = await page.locator('[data-hand-card]').evaluateAll(cards => cards.map(card => card.getBoundingClientRect().top));
  expect(tops.filter(top => top === tops[0])).toHaveLength(2);
});

test('a face-down card shows the printed back for its type', async ({ page }) => {
  const loaded: string[] = [];
  page.on('response', response => { if (response.ok() && /(player|encounter|villain)\.[\w.-]*webp/.test(response.url())) loaded.push(response.url()); });
  await page.goto('/play');
  await addCards(page, 'Iron Fist\nPacks: Iron Fist\n1x Dragon Punch (Iron Fist)');
  await expect(stack(page, 'Dragon Punch')).toHaveCount(0);
  // A pile shows only its size; its name is for screen readers.
  await expect(stack(page, /Face-down encounter card/)).toHaveText(/^\d+$/);
  await expect(page.locator('[data-back="player"]').first()).toBeVisible();
  // The hero's nemesis cards came along face down.
  await expect(page.locator('[data-back="encounter"]').first()).toBeVisible();
  await expect(stack(page, /Face-down encounter card/)).toHaveCount(1);
  await expect.poll(() => loaded.length).toBe(2);
});

for (const path of ['/deckbuilder', '/play']) {
  test(`${path} is accessible and fits a narrow phone`, async ({ page }) => {
    await page.goto(path);
    if (path === '/play') {
      await addCards(page, COLLECTION);
      await draw(page);
      for (const name of ['Damage counter', 'Threat counter', 'All purpose counter', 'Acceleration counter', 'First player token', 'Health tracker', 'Stunned status card']) await palette(page, name).click();
    } else {
      await showHero(page, 'Spider-Man Peter Parker');
  await page.getByRole('button', { name: 'Spider-Man Peter Parker' }).click();
    }
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}
