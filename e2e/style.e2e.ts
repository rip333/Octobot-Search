import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { HERO_SET_ID } from './support/fixtures.mjs';
import { expect, test } from './support/test';

const COLLECTION = `/cards/si/${HERO_SET_ID}`;

// Colors are read once the page is still; e2e/motion.e2e.ts covers the motion.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const choice = (page: Page, name: 'Hero' | 'Villain') => page.getByRole('group', { name: 'Site style' }).getByRole('button', { name });
const villain = (page: Page) => choice(page, 'Villain').and(page.locator('[aria-pressed="true"]'));
const pageColor = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const BLACK = 'rgb(0, 0, 0)';
/** Chooses Hero and forgets what the page has fetched so far. */
const inHero = async (page: Page) => {
  await page.goto('/');
  await choice(page, 'Hero').click();
  await page.goto('about:blank');
};

test('the footer switch changes the whole site, and a later visit draws it that way from the start', async ({ page }) => {
  await page.goto('/');
  // A first visit is in Villain style.
  await expect(villain(page)).toBeVisible();
  expect(await pageColor(page)).toBe(BLACK);
  await choice(page, 'Hero').click();
  const hero = await pageColor(page);
  expect(hero).not.toBe(BLACK);

  // Without the page's own scripts, only the one in the head can have done this.
  await page.route('**/_next/static/**/*.js', route => route.abort());
  await page.goto('/encounter');
  expect(await pageColor(page)).toBe(hero);
  await page.unroute('**/_next/static/**/*.js');

  await page.goto('/encounter');
  await choice(page, 'Villain').click();
  await page.goto('/');
  await expect(villain(page)).toBeVisible();
  expect(await pageColor(page)).toBe(BLACK);
});

test('the switch is on every page, on screen in the tools that fill the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const path of ['/', '/search?query=web', '/encounter', '/rip', '/no-such-page']) {
    await page.goto(path);
    await expect(choice(page, 'Villain'), path).toBeVisible();
  }
  for (const path of ['/deckbuilder', '/play']) {
    await page.goto(path);
    await expect(choice(page, 'Villain'), path).toBeInViewport({ ratio: 1 });
  }
});

test('the racing livery is in the Villain footer wherever there is room, and Hero never fetches it', async ({ page }) => {
  await inHero(page);
  const fetched: string[] = [];
  page.on('request', request => { if (request.url().includes('livery')) fetched.push(request.url()); });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(fetched).toEqual([]);

  await choice(page, 'Villain').click();
  await expect.poll(() => fetched.length).toBeGreaterThan(0);
  const art = () => page.evaluate(() => {
    const row = document.querySelector('footer [role="group"]')!.parentElement!;
    const style = getComputedStyle(row, '::after');
    return style.content === 'none' ? null : { width: parseFloat(style.width), height: parseFloat(style.height) };
  });
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const { width: drawn, height } = (await art())!;
    expect(drawn, `${width}`).toBeGreaterThan(90);
    expect(drawn / height, `${width} shape`).toBeCloseTo(1536 / 408, 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBe(width);
  }
  for (const path of ['/deckbuilder', '/play', '/rip']) {
    await page.goto(path);
    await expect(villain(page)).toBeVisible();
    expect(await art(), path).toBeNull();
  }
});

test('the Villain homepage has its own logo, which still leads home and Hero never fetches', async ({ page }) => {
  await inHero(page);
  const fetched: string[] = [];
  page.on('response', response => { if (response.url().includes('villain-logo')) fetched.push(`${response.status()}`); });
  const home = page.getByRole('link', { name: 'Octobot Search home' });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const size = async () => { const box = (await home.locator('img').boundingBox())!; return [box.width, box.height]; };
  const name = home.getByText('Octobot', { exact: true });
  const before = await size();
  await expect(name).toBeHidden();
  expect(fetched).toEqual([]);

  await choice(page, 'Villain').click();
  await expect.poll(() => fetched).toEqual(['200']);
  // As wide as the Hero logo, and square like its art.
  expect(await size()).toEqual([before[0], before[0]]);
  // Its art has no name in it, unlike every other logo.
  await expect(name).toBeVisible();
  await expect(home).toHaveAttribute('href', '/');
});

test('phones and the other pages have the Villain wordmark, in the same box as the Hero one', async ({ page }) => {
  const logo = page.locator('header a').filter({ visible: true });
  for (const [path, width] of [['/', 320], ['/encounter', 320], ['/encounter', 1280], ['/deckbuilder', 1280], ['/play', 1280]] as const) {
    const at = `${path} ${width}`;
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    await choice(page, 'Hero').click();
    const image = () => logo.locator('img').evaluate(element => getComputedStyle(element).content);
    const size = async () => { const box = (await logo.boundingBox())!; return [box.width, box.height]; };
    expect(await image(), at).not.toContain('villain');
    const before = await size();
    await choice(page, 'Villain').click();
    expect(await image(), at).toContain('villain-wordmark');
    expect(await size(), at).toEqual(before);
    // All of its frame shows: the picture keeps its shape, and neither its box nor the lime line cuts it.
    const drawn = await logo.locator('img').evaluate(element => {
      const { width, top } = element.getBoundingClientRect();
      const { objectFit } = getComputedStyle(element);
      return { width, top: top + window.scrollY, objectFit, room: element.parentElement!.clientWidth };
    });
    expect(drawn.objectFit, at).toBe('contain');
    expect(drawn.width, at).toBeLessThanOrEqual(drawn.room);
    expect(drawn.top, at).toBeGreaterThanOrEqual(3);
  }
});

test.describe('in Villain style', () => {
  test('every control, label and count is in the label font', async ({ page }) => {
    const missed = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button, input, select, textarea, label, summary, kbd, nav *, footer *, [role="status"], main a[href^="/play"]')]
      .filter(element => element.getClientRects().length && ('value' in element || element.innerText) && !/dmmono/i.test(getComputedStyle(element).fontFamily))
      .map(element => element.outerHTML.slice(0, 120)));
    for (const path of ['/', COLLECTION, '/search?query=web', '/card/90001', '/encounter', '/deckbuilder', '/play']) {
      await page.goto(path);
      await expect(villain(page)).toBeVisible();
      if (path === COLLECTION) await page.getByRole('button', { name: /^Filters/ }).click();
      expect(await missed(), path).toEqual([]);
      if (path === '/deckbuilder') {
        await page.getByRole('button', { name: 'Build without a hero' }).click();
        expect(await missed(), 'deck').toEqual([]);
      }
    }
  });

  test('a card page gives each font one job: the name, what the card says, and its facts', async ({ page }) => {
    await page.goto('/card/90001');
    await expect(villain(page)).toBeVisible();
    const fonts = (selector: string) => page.locator(selector).evaluateAll(elements => [...new Set(elements
      .filter(element => [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()))
      .map(element => { const style = getComputedStyle(element); return `${style.fontFamily.split(',')[0]} ${style.fontStyle}`; }))]);
    expect(await fonts('main h1')).toEqual([expect.stringMatching(/unbounded.* normal/i)]);
    expect(await fonts('main p')).toEqual([expect.stringMatching(/manrope.* normal/i)]);
    expect(await fonts('main dl *')).toEqual([expect.stringMatching(/dmmono.* normal/i)]);
  });

  test('the names under the play area counters fit their buttons', async ({ page }) => {
    await page.goto('/play');
    await expect(villain(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const cut = await page.getByRole('button', { name: 'Damage' }).locator('..').getByRole('button')
      .evaluateAll(buttons => buttons.filter(button => button.scrollWidth > button.clientWidth).map(button => button.textContent));
    expect(cut).toEqual([]);
  });

  for (const width of [1200, 1280, 1440]) {
    test(`the deckbuilder and the play area fit a window ${width} wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      for (const path of ['/deckbuilder', '/play']) {
        await page.goto(path);
        if (path === '/deckbuilder') await page.getByRole('button', { name: 'Build without a hero' }).click();
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]), path).toEqual([width, 720]);
        const lastTool = (await page.getByRole('navigation', { name: 'Tools' }).getByRole('link').last().boundingBox())!;
        const footer = (await page.locator('footer').boundingBox())!;
        expect(footer.x, path).toBeGreaterThan(lastTool.x + lastTool.width);
      }
    });
  }

  test('no page scrolls sideways on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const path of ['/', '/search?query=web', '/card/90001', '/encounter', '/deckbuilder', '/play']) {
      await page.goto(path);
      await expect(choice(page, 'Villain')).toBeAttached();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
    }
  });

  test('text is readable on every page', async ({ page }) => {
    const violations = async () => (await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(node => node.html) }));
    for (const path of ['/', '/search?query=web', '/card/90001', '/encounter', '/play']) {
      await page.goto(path);
      await expect(villain(page)).toBeVisible();
      expect(await violations(), path).toEqual([]);
    }
    await page.goto('/deckbuilder');
    await page.getByRole('list', { name: 'Heroes' }).getByRole('button').first().click();
    expect(await violations(), 'deck').toEqual([]);
    // The chosen hero is highlighted here, second name included.
    await page.getByRole('button', { name: 'Change hero' }).click();
    expect(await violations(), 'heroes').toEqual([]);
  });
});
