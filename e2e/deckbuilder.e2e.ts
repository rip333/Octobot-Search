import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './support/test';

const pool = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Cards', exact: true }) });
const row = (page: Page, name: string, list = 'pool') => page.locator(`[data-row^="${list}:"]`)
  .filter({ has: page.getByText(name, { exact: true }) }).first();
const image = (page: Page) => page.locator('[data-hover-card]');
const chip = (page: Page, name: string) => pool(page).getByRole('button', { name, exact: true });
const search = (page: Page) => pool(page).getByRole('searchbox', { name: 'Name, trait or card text' });
const deckSize = (page: Page) => page.getByRole('status', { name: 'Deck size' });
const tool = (page: Page, name: RegExp) => page.getByRole('group', { name: 'Deck view' }).getByRole('button', { name });
/** A hero's button in the chooser, named by hero or alter ego. */
const heroTile = (page: Page, name: string | RegExp) => page.getByRole('list', { name: 'Heroes' }).getByRole('button', { name });
/** Picks a hero, in an empty deck or in place of the one it has. */
const pick = async (page: Page, name: string) => {
  const heroes = page.getByRole('list', { name: 'Heroes' });
  const change = page.getByRole('button', { name: /^(Change|Choose a) hero$/ });
  await expect(heroes.or(change)).toBeVisible();
  if (await change.isVisible()) await change.click();
  await heroTile(page, new RegExp(name)).click();
};
/** A deck with no hero. */
const open = async (page: Page) => {
  await page.goto('/deckbuilder');
  await page.getByRole('button', { name: 'Build without a hero' }).click();
};
const more = async (page: Page, name: string, list = 'pool') => {
  await row(page, name, list).getByRole('button', { name: `More for ${name}` }).click();
  return page.getByRole('group', { name: `${name}: more` });
};
const pressed = (page: Page, rowName: string, list: string) =>
  row(page, rowName, list).locator('[aria-pressed="true"]').last();

/** Most tests here use the list's own controls, so they start from that choice, not from the images. */
const startWithList = (target: BrowserContext) => target.addInitScript(() => {
  if (localStorage.getItem('octobot-deck-images') === null) localStorage.setItem('octobot-deck-images', 'false');
});
test.beforeEach(({ context }) => startWithList(context));

/** Under 1200 pixels the page scrolls instead of fitting the window. */
const MIDDLE = { width: 1100, height: 800 };

test('the mouse over a row shows that card without covering its name or buttons', async ({ page }) => {
  await page.setViewportSize(MIDDLE);
  await open(page);
  await search(page).fill('nick fury');
  const nick = row(page, 'Nick Fury');
  await nick.hover();
  await expect(image(page)).toBeInViewport({ ratio: 1 });

  const picture = (await image(page).boundingBox())!;
  const name = (await nick.getByText('Nick Fury', { exact: true }).boundingBox())!;
  const add = (await nick.getByRole('button', { name: 'Add Nick Fury' }).boundingBox())!;
  expect(picture.x).toBeGreaterThanOrEqual(name.x + 60);
  expect(picture.x + picture.width <= add.x || picture.x >= add.x + add.width).toBe(true);

  await nick.getByRole('button', { name: 'Add Nick Fury' }).click();
  await expect(image(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(image(page)).toHaveCount(0);

  await nick.hover({ position: { x: 5, y: 5 } });
  await page.mouse.move(5, 5);
  await expect(image(page)).toHaveCount(0);
});

test('the image goes when a filter removes the row under the mouse', async ({ page }) => {
  await page.setViewportSize(MIDDLE);
  await open(page);
  await search(page).fill('nick fury');
  await row(page, 'Nick Fury').hover();
  await expect(image(page)).toBeVisible();
  await search(page).fill('drop kick');
  await expect(row(page, 'Drop Kick')).toBeVisible();
  await expect(page.locator('[data-hover-card="01084"]')).toHaveCount(0);
});

test('the mouseover image has no empty edge beside the card', async ({ page }) => {
  await page.setViewportSize(MIDDLE);
  await open(page);
  await pool(page).locator('[data-row]').first().hover();
  const { width, height } = (await image(page).boundingBox())!;
  expect(width / height).toBeCloseTo(710 / 1030, 2);
});

test('one search box, cost and resource filters narrow the list together', async ({ page }) => {
  await open(page);
  const count = async () => Number((await pool(page).getByRole('status').textContent())!.split(' ')[0]);
  let previous = await count();
  const narrows = async () => {
    await expect.poll(count).toBeLessThan(previous);
    previous = await count();
    expect(previous).toBeGreaterThan(0);
  };
  await search(page).fill('damage');
  await narrows();
  await search(page).fill('damage attack');
  await narrows();
  await chip(page, 'Cost 2').click();
  await narrows();
  await chip(page, 'Physical').click();
  await narrows();
  await pool(page).getByRole('button', { name: 'Reset filters' }).click();
  await expect(search(page)).toHaveValue('');
});

test('card type chips add up, and turning them off shows everything again', async ({ page }) => {
  await open(page);
  const status = pool(page).getByRole('status');
  const everything = (await status.textContent())!;
  await chip(page, 'Ally').click();
  await expect(chip(page, 'Ally')).toHaveAttribute('aria-pressed', 'true');
  // The mouse is still over the chip: hovering must not hide that it is on.
  await expect(chip(page, 'Ally')).toHaveCSS('background-color', await page.getByRole('button', { name: 'Cards', exact: true, includeHidden: true })
    .evaluate(tab => getComputedStyle(tab).backgroundColor));
  const allies = parseInt((await status.textContent())!, 10);
  await chip(page, 'Event').click();
  await expect.poll(async () => parseInt((await status.textContent())!, 10)).toBeGreaterThan(allies);
  await chip(page, 'Ally').click();
  await chip(page, 'Event').click();
  await expect(status).toHaveText(everything);
});

test('query operators narrow the list and explain mistakes', async ({ page }) => {
  await open(page);
  await search(page).fill('t:ally c<=1 -trait:avenger');
  await expect(pool(page).getByRole('status')).not.toHaveText(/^0 /);
  const types = await pool(page).locator('[data-row] small').evaluateAll(lines => lines.map(line => line.textContent ?? ''));
  expect(types.filter(line => / (Event|Upgrade|Support|Resource)$/.test(line))).toEqual([]);
  await search(page).fill('c<=x');
  await expect(pool(page).getByText(/is not a cost/)).toBeVisible();
});

test('the deck is copied for MarvelCDB with its hero and packs', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await tool(page, /^Export/).click();
  const copy = page.getByRole('button', { name: 'Copy for MarvelCDB' });
  await expect(copy).toBeDisabled();
  await pick(page, 'Peter Parker');
  await copy.click();
  await expect(page.getByText(/paste it on the import page/)).toBeVisible();
  const text = (await page.evaluate(() => navigator.clipboard.readText())).split(/\r?\n/);
  expect(text[0]).toBe('Spider-Man (Core Set)');
  expect(text).toContain('2x Backflip (Core Set)');
});

test('a tap never leaves a card image behind, and the filters fit a phone', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });
  await startWithList(context);
  const page = await context.newPage();
  await page.route('**/api/card-images/**', route => route.abort());
  await open(page);
  // Opening used the mouse; off the rows it cannot hold a picture of its own.
  await page.mouse.move(5, 5);
  await search(page).fill('nick fury');
  await row(page, 'Nick Fury').getByRole('button', { name: 'Add Nick Fury' }).tap();
  await expect(page.getByRole('button', { name: 'Deck (1)' })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(image(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await context.close();
});

test('rows show printed cost and resources, and fall back to text when art fails', async ({ page }) => {
  await page.route('**/api/card-images/**/01087.jpg', route => route.abort());
  await open(page);
  await search(page).fill('haymaker');
  const haymaker = row(page, 'Haymaker');
  await expect(haymaker.getByRole('img', { name: 'Cost 2' })).toBeVisible();
  await expect(haymaker.getByRole('img', { name: 'Resources: Energy' })).toBeVisible();
  await expect(haymaker.getByText('Event', { exact: true })).toBeVisible();
  await search(page).fill('energy');
  await expect(row(page, 'Energy').getByRole('img', { name: 'Resources: Energy, Energy' })).toBeVisible();
  await search(page).fill('c:x');
  await expect(pool(page).locator('[data-row]').first().getByRole('img', { name: 'Cost X' })).toBeVisible();
  await search(page).fill('t:resource');
  await expect(pool(page).locator('[data-row]').first().getByRole('img', { name: 'No cost' })).toBeVisible();
});

test('card art loads lazily, and only for rows that come into view', async ({ page }) => {
  const images: string[] = [];
  const other: string[] = [];
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/card-images/')) images.push(pathname);
    else if (pathname.startsWith('/api/')) other.push(pathname);
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/deckbuilder');
  await expect(page.getByRole('list', { name: 'Heroes' })).toBeVisible();
  await page.waitForTimeout(1000);
  // Portraits are done; what follows is card art only.
  images.length = 0;
  await page.getByRole('button', { name: 'Build without a hero' }).click();
  await page.waitForTimeout(500);
  const rows = await pool(page).locator('[data-row]').count();
  const before = new Set(images).size;
  // One page of rows, and no art for the pages behind it.
  expect(rows).toBeLessThan(30);
  expect(before).toBeGreaterThan(5);
  expect(before).toBeLessThanOrEqual(rows);
  await page.getByRole('button', { name: 'Next page of cards' }).click();
  await expect.poll(() => new Set(images).size).toBeGreaterThan(before);
  expect(other).toEqual([]);
});

/** Everything the page asks for lies inside the window. Only the heroes and the deck's card images may scroll, in their own lists. */
const expectFit = async (page: Page, where: string) => {
  const problems = await page.evaluate(() => {
    const scrolls = (element: Element) => {
      const list = element.closest('[data-preview-edge] > *, [aria-label="Heroes"]');
      return list !== null && list !== element;
    };
    const found: string[] = [];
    const { scrollHeight, scrollWidth } = document.documentElement;
    if (scrollHeight > window.innerHeight || scrollWidth > window.innerWidth) found.push(`page ${scrollWidth}x${scrollHeight}`);
    document.querySelectorAll('main button, main a, main input, main select, main textarea, main [data-row]').forEach(element => {
      const box = element.getBoundingClientRect();
      if (!scrolls(element) && box.width > 2 && (box.bottom > window.innerHeight + 1 || box.right > window.innerWidth + 1 || box.top < 0)) {
        found.push(`outside: ${element.getAttribute('aria-label') ?? element.textContent}`);
      }
    });
    document.querySelectorAll('section[aria-labelledby="pool-heading"], section[aria-labelledby="deck-heading"]').forEach(section => {
      const { bottom } = section.getBoundingClientRect();
      section.querySelectorAll('*').forEach(element => {
        // A row's open actions float over the page, held to the window and not to the column.
        if (element.closest('[role="group"][aria-label$=": more"]')) return;
        const box = element.getBoundingClientRect();
        if (!scrolls(element) && box.width > 2 && box.height > 2 && box.bottom > bottom + 1) found.push(`below its column: ${element.tagName} ${element.textContent?.slice(0, 40)}`);
      });
    });
    return found;
  });
  expect(problems, where).toEqual([]);
};
const last = async (page: Page, label: string) => {
  const next = page.getByRole('button', { name: `Next page of ${label}` });
  while (await next.isVisible() && await next.isEnabled()) await next.click();
};

for (const viewport of [{ width: 1280, height: 720 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
  test(`everything fits a ${viewport.width}x${viewport.height} window without scrolling`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    await page.goto('/deckbuilder');
    await expect(page.getByRole('list', { name: 'Heroes' })).toBeVisible();
    await expectFit(page, 'hero chooser');
    await page.getByRole('list', { name: 'Heroes' }).hover();
    await page.mouse.wheel(0, 10_000);
    await expect(heroTile(page, 'X-23 Laura Kinney')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('heading', { name: 'Choose a hero' })).toBeInViewport({ ratio: 1 });

    await pick(page, 'Jessica Drew');
    await page.getByRole('button', { name: 'Change hero' }).click();
    await expect(heroTile(page, /Jessica Drew/)).toBeFocused();
    await expect(heroTile(page, /Jessica Drew/)).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Cancel' }).click();
    const pages = page.getByRole('button', { name: 'Next page of cards' });
    const copies = async () => parseInt((await deckSize(page).textContent())!, 10);
    while (await copies() < 50) {
      for (const button of await pool(page).locator('[data-row] button[aria-label^="2 "]').all()) {
        if (await copies() >= 50) break;
        await button.click();
      }
      await pages.click();
    }
    await expect(page.getByRole('button', { name: /to fix$/ })).toBeVisible();
    await expectFit(page, 'full deck');

    const [left, right] = await Promise.all([pool(page), page.locator('section[aria-labelledby="deck-heading"]')].map(async region => (await region.boundingBox())!));
    expect(left.x + left.width).toBeLessThanOrEqual(right.x);

    await last(page, 'cards');
    const total = parseInt((await pool(page).getByRole('status').textContent())!, 10);
    await expect(page.getByRole('navigation', { name: 'Pages of cards' })).toContainText(`${total} of ${total}`);
    await expectFit(page, 'last cards');
    // The hero's cards show beside the chosen ones without scrolling, and the last chosen card can be reached.
    const hero = page.getByRole('group', { name: 'Hero cards' });
    for (const section of ['Identity', 'Hero kit', 'Nemesis set']) {
      await expect(hero.getByRole('button', { name: section })).toBeInViewport({ ratio: 1 });
    }
    await page.locator('[data-row^="deck:"]').last().scrollIntoViewIfNeeded();
    await expect(page.locator('[data-row^="deck:"]').last()).toBeInViewport({ ratio: 0.99 });

    // The last row's actions open on the screen, not under it.
    await pool(page).locator('[data-row]').last().getByRole('button', { name: /^More for/ }).click();
    await expect(page.getByRole('group', { name: /: more$/ })).toBeInViewport({ ratio: 1 });
    await expectFit(page, 'row actions');
    await page.keyboard.press('Escape');

    // The picture stays on the screen beside rows at every edge, off their buttons.
    for (const list of ['pool', 'deck', 'kit']) {
      for (const target of [page.locator(`[data-row^="${list}:"]`).first(), page.locator(`[data-row^="${list}:"]`).last()]) {
        await target.hover({ position: { x: list === 'pool' ? 120 : 30, y: 20 } });
        await expect(image(page)).toHaveAttribute('data-hover-card', (await target.getAttribute('data-row'))!.split(':').pop()!);
        await expect(image(page)).toBeInViewport({ ratio: 0.99 });
        const picture = (await image(page).boundingBox())!;
        const controls = (await (list === 'pool' ? target.locator('[data-controls]') : target).boundingBox())!;
        expect(picture.x + picture.width <= controls.x || picture.x >= controls.x + controls.width).toBe(true);
      }
    }
    await page.mouse.move(5, 5);
    await expect(image(page)).toHaveCount(0);

    for (const name of [/^Analysis/, /^Hand/, /^Export/]) {
      await tool(page, name).click();
      if (String(name).includes('Hand')) {
        await page.getByRole('spinbutton', { name: 'Hand size' }).fill('12');
        await page.getByRole('button', { name: 'Draw a hand' }).click();
        await page.getByRole('combobox', { name: 'Card or group' }).selectOption({ index: 1 });
      }
      await expectFit(page, String(name));
    }
  });
}

test('a click holds the picture, Escape and a page turn let it go, and the keyboard shows it too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await expect(image(page)).toHaveCount(0);
  await row(page, 'Haymaker').or(pool(page).locator('[data-row]').first()).first().getByRole('button').first().click();
  await page.mouse.move(5, 5);
  await expect(image(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(image(page)).toHaveCount(0);

  // The keys win over a mouse left resting on another row.
  await pool(page).locator('[data-row]').nth(3).hover({ position: { x: 120, y: 20 } });
  await expect(image(page)).toBeVisible();
  await page.keyboard.press('ArrowDown');
  const chosen = (await page.locator('[data-selected]').getAttribute('data-row'))!.split(':').pop()!;
  await expect(image(page)).toHaveAttribute('data-hover-card', chosen);
  const first = await image(page).getAttribute('data-hover-card');
  await page.keyboard.press('PageDown');
  await expect(image(page)).not.toHaveAttribute('data-hover-card', first!);
  await expect(pool(page).locator('[data-row]').first().getByRole('button').first()).toBeFocused();
  await page.getByRole('button', { name: 'Next page of cards' }).click();
  await expect(image(page)).toHaveCount(0);
});

test('hero portraits are square crops, never stretched, and the arrow keys reach every hero', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/deckbuilder');
  const grid = page.getByRole('list', { name: 'Heroes' });
  await grid.getByRole('button').first().focus();
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'X-23 Laura Kinney' })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.getByRole('button', { name: 'Adam Warlock' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  const [first, below] = [(await heroTile(page, 'Adam Warlock').boundingBox())!, (await page.locator(':focus').boundingBox())!];
  expect([below.x, below.y > first.y]).toEqual([first.x, true]);
  for (const name of ['Spider-Man Miles Morales', 'Spider-Man Peter Parker', 'Black Panther Shuri', "Black Panther T'Challa", 'Ironheart Riri Williams']) {
    await heroTile(page, name).scrollIntoViewIfNeeded();
    const portrait = heroTile(page, name).locator('[data-portrait]');
    await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const shape = await portrait.evaluate((img: HTMLImageElement) => {
      const frame = img.parentElement!.getBoundingClientRect();
      const box = img.getBoundingClientRect();
      return { frame: frame.width / frame.height, drawn: box.width / box.height, printed: img.naturalWidth / img.naturalHeight, covers: box.left <= frame.left && box.right >= frame.right && box.top <= frame.top && box.bottom >= frame.bottom };
    });
    expect(shape.frame).toBeCloseTo(1, 2);
    expect(shape.drawn).toBeCloseTo(shape.printed, 1);
    expect(shape.covers).toBe(true);
  }
});

test('the hero chooser never downloads full card images', async ({ page }) => {
  const images: string[] = [];
  page.on('request', request => { if (request.url().includes('/card-images/')) images.push(request.url()); });
  await page.goto('/deckbuilder');
  const portrait = heroTile(page, 'X-23 Laura Kinney').locator('[data-portrait]');
  await portrait.scrollIntoViewIfNeeded();
  await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(128);
  expect(images).toEqual([]);
});

test('a deck takes cards of any aspect, with no aspect to choose and no warning', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/deckbuilder');
  await pick(page, 'Logan');
  await expect(page.getByRole('group', { name: /^Aspect \(choose/ })).toHaveCount(0);
  // One deck, with no list of decks and no maybe board.
  await expect(page.getByRole('group', { name: 'Deck view' }).getByRole('button')).toHaveText(['Deck 15', 'Analysis', 'Hand', 'Export']);
  for (const [id, name] of [['08011', 'Agent Coulson'], ['01051', 'Tigra']]) {
    await search(page).fill(name);
    await page.locator(`[data-row="pool:${id}"]`).getByRole('button', { name: `Add ${name}` }).click();
    await expect(page.locator(`[data-row="deck:${id}"]`)).toBeVisible();
  }
  await expect(page.getByText(/Not allowed/)).toHaveCount(0);
  await page.getByRole('button', { name: '1 to fix' }).click();
  await expect(page.getByRole('list', { name: 'Things to fix' }).getByRole('listitem')).toHaveText([/^Add at least 23 more/]);
  // The list covers the deck tabs, so a click anywhere else puts it away.
  await search(page).click();
  await expect(page.getByRole('list', { name: 'Things to fix' })).toHaveCount(0);
});

test('keyboard: add three, change to one, undo and redo in both lists', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.keyboard.press('/');
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('haymaker');
  await row(page, 'Haymaker').getByRole('button', { name: /^Haymaker/ }).focus();
  const stack = page.locator('[data-row="deck:01087"]');

  for (const list of ['pool', 'deck']) {
    for (const [key, copies] of [['3', 3], ['1', 1], ['Control+z', 3], ['Control+Shift+z', 1]] as const) {
      await page.keyboard.press(key);
      await expect(pressed(page, 'Haymaker', 'pool'), `${list} ${key}`).toHaveText(String(copies));
      await expect(stack.locator('img'), `${list} ${key}`).toHaveCount(copies);
    }
    await stack.getByRole('button', { name: /^Add Haymaker/ }).focus();
  }
  await expect(search(page)).toHaveValue('haymaker');
});

test('groups, tags and analysis count copies once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await search(page).fill('haymaker');
  await row(page, 'Haymaker').getByRole('button', { name: '2 Haymaker' }).click();
  const actions = await more(page, 'Haymaker');
  for (const tag of ['damage', 'core']) {
    await actions.getByRole('textbox', { name: 'Tag' }).fill(tag);
    await actions.getByRole('button', { name: 'Add tag' }).click();
  }
  await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: 'Group by' }).selectOption('tag');
  await expect(page.getByRole('group', { name: 'core, 2 cards' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'damage, 2 cards' })).toBeVisible();
  await expect(deckSize(page)).toHaveText('2 of 40-50 cards');
  const heading = page.getByRole('button', { name: 'core 2', exact: true });
  await heading.click();
  await expect(heading).toHaveAttribute('aria-expanded', 'false');

  await page.getByRole('button', { name: 'Analysis', exact: true }).click();
  await expect(page.getByText(/2 cards counted\. Average printed cost: 2\.00 \(4 ÷ 2 cards with a number\)/)).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Energy: 2' })).toBeVisible();
});

test('another tab changing the deck stops this one saving and playing', async ({ page, context }) => {
  await page.goto('/deckbuilder');
  await expect(page.getByRole('heading', { name: 'Choose a hero' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Play this deck' })).toHaveCount(0);
  await pick(page, 'Peter Parker');
  await expect(page.getByRole('link', { name: 'Play this deck' })).toBeVisible();
  const other = await context.newPage();
  await other.goto('/deckbuilder');
  await pick(other, 'Logan');
  await expect(page.getByText(/Another tab changed your deck/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Play this deck' })).toHaveCount(0);
});

test('the panels over the card pool open on the screen in both styles', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  for (const style of ['Villain', 'Hero']) {
    await page.getByRole('group', { name: 'Site style' }).getByRole('button', { name: style }).click();
    for (const panel of ['Saved filters (0)', 'Shortcuts']) {
      await page.locator('summary', { hasText: panel }).click();
      await expect(page.locator('details[open] > :not(summary)'), `${style} ${panel}`).toBeInViewport({ ratio: 1 });
      await page.locator('summary', { hasText: panel }).click();
    }
  }
});

test('saved filters come back after a reload', async ({ page }) => {
  await open(page);
  await search(page).fill('t:ally c<=1');
  await page.getByText('Saved filters (0)').click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Cheap allies');
  await page.getByRole('button', { name: 'Save these filters' }).click();
  await expect(page.getByText('Saved "Cheap allies".')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Build without a hero' }).click();
  await page.getByText('Saved filters (1)').click();
  await page.getByRole('button', { name: 'Cheap allies', exact: true }).click();
  await expect(search(page)).toHaveValue('t:ally c<=1');
});

/** Copies of every card in the saved deck. */
const savedCards = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('octobot-deck')!).cards as Record<string, number>);

test('the keyboard never edits a card that is not on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/deckbuilder');
  await pick(page, 'Logan');
  const rows = pool(page).locator('[data-row]');
  const next = page.getByRole('button', { name: 'Next page of cards' });
  /** Selects a row, does something that takes it off the screen, then presses the edit keys. */
  const hide = async (where: string, target: ReturnType<typeof rows.nth>, away: () => Promise<unknown>) => {
    const id = await target.getAttribute('data-row');
    await target.getByRole('button').first().click();
    const before = await savedCards(page);
    await away();
    await expect(page.locator(`[data-row="${id}"]`), where).toHaveCount(0);
    await expect(page.locator('[data-selected]'), where).toHaveCount(0);
    for (const key of ['1', '+']) await page.keyboard.press(key);
    expect(await savedCards(page), where).toEqual(before);
  };

  await hide('paging', rows.first(), () => next.click());
  // The arrows go on from the page that shows, not from the start of the list.
  const top = await rows.first().getAttribute('data-row');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-selected]')).toHaveAttribute('data-row', top!);
  await page.keyboard.press('1');
  expect(await savedCards(page)).toEqual({ [top!.slice(5)]: 1 });
  await page.keyboard.press('0');

  const sort = pool(page).getByRole('combobox', { name: 'Sort' });
  await hide('sorting', rows.last(), () => sort.selectOption({ index: 1 }));
  await hide('filtering', rows.last(), () => chip(page, 'Resource').click());
  await chip(page, 'Resource').click();
  await page.setViewportSize({ width: 1280, height: 1000 });
  await expect.poll(() => rows.count()).toBeGreaterThan(10);
  await hide('resizing', rows.last(), () => page.setViewportSize({ width: 1280, height: 720 }));
});

test('the arrows walk every stack of a deck grouped by trait, one at a time and in view', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/deckbuilder');
  await pick(page, 'Logan');
  await chip(page, 'Ally').click();
  // A row's Add button is renamed once pressed, so the first one left is always the next.
  const adds = pool(page).locator('[data-row]').getByRole('button', { name: /^Add / });
  while (await adds.count() > 0) await adds.first().click();
  await page.getByRole('combobox', { name: 'Group by' }).selectOption('trait');
  const stacks = page.locator('[data-row^="deck:"]');
  const count = await stacks.count();
  // Some allies have several traits, so they show more than once.
  expect(count).toBeGreaterThan(new Set(await stacks.evaluateAll(all => all.map(one => one.getAttribute('data-row')))).size);
  await stacks.first().getByRole('button').first().focus();
  for (let index = 1; index < count; index += 1) {
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('[data-selected]')).toHaveCount(1);
    await expect(stacks.nth(index)).toHaveAttribute('data-selected');
    await expect(stacks.nth(index).getByRole('button').first()).toBeFocused();
    await expect(stacks.nth(index)).toBeInViewport({ ratio: 0.8 });
  }
});

test('a phone can take a card out of the deck without a right-click', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });
  await startWithList(context);
  const page = await context.newPage();
  await open(page);
  await search(page).fill('nick fury');
  await row(page, 'Nick Fury').getByRole('button', { name: 'Add Nick Fury' }).tap();
  await page.getByRole('button', { name: 'Deck (1)' }).tap();
  const remove = page.getByRole('button', { name: 'Remove one Nick Fury' });
  await expect(remove).toHaveCSS('opacity', '1');
  await remove.tap();
  await expect(page.getByRole('button', { name: 'Deck (0)' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await context.close();
});

test('every saved filter can be applied and deleted with the mouse, up to fifty long names', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/deckbuilder');
  await pick(page, 'Logan');
  const names = Array.from({ length: 50 }, (_, index) => `${String(index).padStart(2, '0')} ${'Wide Leadership allies by cost WWWWWWWW'.slice(0, 37)}`);
  for (const count of [18, 50]) {
    await page.evaluate(([list]) => {
      const filter = { search: 'haymaker', aspects: [], types: [], costs: [], resources: [], membership: [], sort: 'name' };
      localStorage.setItem('octobot-deck-filters', JSON.stringify(list.map(name => ({ name, filter }))));
    }, [names.slice(0, count)]);
    await page.reload();
    await page.getByText(`Saved filters (${count})`).click();
    await expect(page.getByRole('button', { name: 'Next page of saved filters' })).toBeVisible();
    await expectFit(page, `${count} saved filters`);
    const seen: string[] = [];
    for (;;) {
      const remove = page.getByRole('button', { name: /^Delete saved filter/ });
      for (const button of await remove.all()) seen.push((await button.getAttribute('aria-label'))!.replace('Delete saved filter ', ''));
      await expectFit(page, `${count} saved filters, ${seen.length} seen`);
      const next = page.getByRole('button', { name: 'Next page of saved filters' });
      if (!await next.isEnabled()) break;
      await next.click();
    }
    expect(seen).toEqual(names.slice(0, count));
    if (count === 50) {
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill('One too many');
      await page.getByRole('button', { name: 'Save these filters' }).click();
      await expect(page.getByText(/50 saved filters is the most/)).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('One too many');
      await expect(page.getByText('Saved filters (50)')).toBeVisible();
      await expectFit(page, 'a refused filter');
    }
    // The refusal takes a line, which can move the last filter to one more page.
    await last(page, 'saved filters');
    await page.getByRole('button', { name: names[count - 1], exact: true }).click();
    await expect(search(page)).toHaveValue('haymaker');
    await page.getByRole('button', { name: `Delete saved filter ${names[count - 1]}` }).click();
    await expect(page.getByText(`Saved filters (${count - 1})`)).toBeVisible();
    await expectFit(page, `after deleting from ${count}`);
  }
});

test('a test hand draws, replaces once and shows opening odds without changing the deck', async ({ page }) => {
  await page.goto('/deckbuilder');
  await pick(page, 'Peter Parker');
  await tool(page, /^Hand/).click();
  await page.getByRole('button', { name: 'Draw a hand' }).click();
  const hand = page.getByRole('list', { name: 'Hand' }).getByRole('button');
  await expect(hand).toHaveCount(5);
  await hand.first().click();
  await page.getByRole('button', { name: 'Replace 1 selected' }).click();
  await expect(hand).toHaveCount(5);
  await expect(page.getByText(/Replacement used\./)).toBeVisible();
  await page.getByRole('combobox', { name: 'Card or group' }).selectOption({ label: 'Backflip' });
  await expect(page.getByRole('status').filter({ hasText: /to draw at least one in the opening 5/ })).toContainText('hits 2');
  await expect(deckSize(page)).toHaveText('15 of 40-50 cards');
});

test('the deckbuilder has no accessibility violations', async ({ page }) => {
  // A button halfway between two colors is not what is being checked.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  const violations = async () => (await new AxeBuilder({ page }).include('main').analyze()).violations.map(({ id, nodes }) => [id, nodes[0].html]);
  await page.goto('/deckbuilder');
  await expect(page.getByRole('list', { name: 'Heroes' })).toBeVisible();
  expect(await violations()).toEqual([]);
  await pick(page, 'Peter Parker');
  for (const name of [/^Analysis/, /^Hand/, /^Export/, /^Deck /]) {
    await tool(page, name).click();
    expect(await violations(), String(name)).toEqual([]);
  }
  await pool(page).locator('[data-row]').first().getByRole('button', { name: /^More for/ }).click();
  expect(await violations()).toEqual([]);
  await page.setViewportSize(MIDDLE);
  expect(await violations()).toEqual([]);
});

test('card images scroll in their own list, start each page at the top, and follow the arrow keys', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await pool(page).getByRole('button', { name: 'Images', exact: true }).click();
  const list = page.getByRole('list', { name: 'Cards to add' });
  const top = () => list.evaluate(element => element.scrollTop);
  await expect(list.locator('[data-row]')).toHaveCount(60);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);

  await list.evaluate(element => { element.scrollTop = 2000; });
  await page.getByRole('button', { name: 'Next page of cards' }).click();
  await expect.poll(top).toBe(0);

  for (let press = 0; press < 10; press += 1) await page.keyboard.press('ArrowDown');
  await expect(list.locator('[data-selected] button')).toBeFocused();
  await expect(list.locator('[data-selected]')).toBeInViewport({ ratio: 0.9 });
});

test('a click adds the card image to the deck and a right-click takes it out', async ({ page }) => {
  await open(page);
  await pool(page).getByRole('button', { name: 'Images', exact: true }).click();
  await search(page).fill('nick fury');
  const nick = page.locator('[data-row="pool:01084"] button');
  await nick.click();
  await expect(deckSize(page)).toHaveText(/^1 of/);
  await nick.click({ button: 'right' });
  await expect(deckSize(page)).toHaveText(/^0 of/);
  // The shortcut list says Space adds one here.
  await page.keyboard.press('Space');
  await expect(deckSize(page)).toHaveText(/^1 of/);
});

test('a player side scheme is the size of the other cards, turned sideways', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Art of the printed shape: the page measures it, and the usual square stand-in would count as upright.
  const { cards } = JSON.parse(readFileSync('src/data/card-catalog.json', 'utf8')) as { cards: { id: string; type: string }[] };
  const sideways = cards.filter(card => card.type === 'Player Side Scheme').map(card => card.id);
  await page.route('**/api/card-images/**', route => {
    const [width, height] = sideways.some(id => route.request().url().includes(id)) ? [1030, 710] : [710, 1030];
    return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>` });
  });
  await open(page);
  await pool(page).getByRole('button', { name: 'Images', exact: true }).click();
  const size = async (list: string, orientation: string) =>
    (await page.locator(`[data-row^="${list}:"] [data-orientation="${orientation}"]`).first().boundingBox())!;
  const expectTurned = async (list: string) => {
    const upright = await size(list, 'portrait');
    const turned = await size(list, 'landscape');
    expect(Math.abs(turned.width - upright.height)).toBeLessThan(1);
    expect(Math.abs(turned.height - upright.width)).toBeLessThan(1);
  };
  await chip(page, 'Player Side Scheme').click();
  const schemes = pool(page).locator('[data-row]:has([data-orientation="landscape"])');
  await schemes.first().getByRole('button').click();
  await schemes.nth(1).getByRole('button').click();
  // Two fit side by side.
  expect((await schemes.nth(1).boundingBox())!.y).toBe((await schemes.first().boundingBox())!.y);
  await chip(page, 'Player Side Scheme').click();
  await search(page).fill('nick fury');
  await page.locator('[data-row="pool:01084"] button').click();
  await expectTurned('deck');
  // The next one follows as closely as any other card.
  const chosen = page.locator('[data-row^="deck:"]:has([data-orientation="landscape"])');
  const [first, second] = [(await chosen.nth(0).boundingBox())!, (await chosen.nth(1).boundingBox())!];
  expect(second.y).toBe(first.y);
  expect(second.x - first.x - first.width).toBeGreaterThanOrEqual(0);
  expect(second.x - first.x - first.width).toBeLessThan(9);
  await search(page).fill('');
  await pool(page).getByRole('combobox', { name: 'Sort' }).selectOption('type');
  await chip(page, 'Resource').click();
  await chip(page, 'Player Side Scheme').click();
  await expect(schemes.first()).toBeAttached();
  await expectTurned('pool');
});
