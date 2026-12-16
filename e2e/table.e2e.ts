import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { HERO_SET_ID } from './support/fixtures.mjs';
import { expect, test } from './support/test';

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

test('a deck is built, exported, kept through a refresh, and played', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/deckbuilder');
  await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
  await page.getByRole('button', { name: 'Justice', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Name, trait or card text' }).fill('nick fury');
  await page.locator('section', { has: page.getByRole('heading', { name: 'Cards', exact: true }) })
    .getByRole('button', { name: 'Add one Nick Fury', exact: true }).click();
  await expect(page.getByText('16 of 40-50 cards')).toBeVisible();

  await page.getByRole('button', { name: 'Copy for the simulator' }).click();
  await expect(page.getByText(/then choose Spider-Man \(Peter Parker\)/)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1x Nick Fury');

  await page.reload();
  await expect(page.getByText('16 of 40-50 cards')).toBeVisible();

  await page.getByRole('link', { name: 'Play this deck here' }).click();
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
  for (const [name, shape, x] of [['Threat', 'path', 60], ['All purpose', 'rect', 160]] as const) {
    const start = await middle(palette(page, `${name} counter`));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(surface.x + x, surface.y + 80, { steps: 8 });
    await page.mouse.up();
    // One only: the click that ends the drag must not add a second.
    await expect(counter(page, `${name}: 1`)).toHaveCount(1);
    await expect(counter(page, `${name}: 1`).locator(shape)).toHaveCount(1);
    const at = await middle(counter(page, `${name}: 1`).locator('svg'));
    expect(Math.hypot(at.x - surface.x - x, at.y - surface.y - 80)).toBeLessThan(4);
  }
  await expect(counter(page, 'Damage: 1').locator('circle')).toHaveCount(1);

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
    await page.getByRole('button', { name: 'Draw a card' }).click();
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
  await page.getByRole('button', { name: 'Draw a card' }).click();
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
  await expect(page.getByRole('button', { name: 'Draw a card' })).toBeInViewport();
  await expect(palette(page, 'Damage counter')).toBeInViewport();
  const hand = await page.getByRole('list', { name: 'Hand 1' }).evaluate(list => [list.scrollHeight > list.clientHeight, list.clientHeight > 200]);
  expect(hand).toEqual([true, true]);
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
      await page.getByRole('button', { name: 'Draw a card' }).click();
      for (const name of ['Damage', 'Threat', 'All purpose']) await palette(page, `${name} counter`).click();
    } else {
      await page.getByRole('combobox', { name: 'Hero' }).selectOption('spider_man');
    }
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}
