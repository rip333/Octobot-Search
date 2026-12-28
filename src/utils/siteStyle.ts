import { writeStored } from './browserStorage';

const STYLE_KEY = 'octobot-style';
const HERO = 'hero';
/** `<html data-style="marathon">` turns `src/marathon.css` on. Pages arrive that way: Villain is the default. */
export const VILLAIN = 'marathon';
/** The browser's own bar takes the page color of each style. */
export const PAGE_COLOR = { hero: '#001126', villain: '#000000' };

export const isMarathon = (): boolean => document.documentElement.dataset.style === VILLAIN;

export const setMarathon = (on: boolean): void => {
  if (on) document.documentElement.dataset.style = VILLAIN;
  else delete document.documentElement.dataset.style;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', on ? PAGE_COLOR.villain : PAGE_COLOR.hero);
  // A browser that refuses to store it still shows the style until the page closes.
  writeStored(STYLE_KEY, on ? null : HERO);
};

/** Calls back whenever the style changes, whichever control changed it. */
export const onStyleChange = (notify: () => void): (() => void) => {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-style'] });
  return () => observer.disconnect();
};

/** Inline in the document head, where no module has loaded yet. */
export const RESTORE_STYLE_SCRIPT = `try{if(localStorage.getItem('${STYLE_KEY}')==='${JSON.stringify(HERO)}'){`
  + `delete document.documentElement.dataset.style;`
  + `document.querySelector('meta[name="theme-color"]').content='${PAGE_COLOR.hero}'}}catch(e){}`;
