import React, { useContext, useLayoutEffect, useRef, useState } from 'react';
import { heroNames, portraitOf, portraitPlacement } from '@/deck/heroChoice';
import { rangeText } from '@/deck/paging';
import { HEROES, Hero } from '@/utils/cardCatalog';
import { officialImageSource } from '@/utils/cardImage';
import { FitContext, useSize } from './Paged';
import styles from './Deckbuilder.module.css';

/** One tile, gap included, as the stylesheet draws it. */
const TILE = { width: 250, height: 76, gap: 8 } as const;
/** Tiles per page before the grid is measured, and on screens too small to fit. */
const FALLBACK_PAGE = 24;

/** The hero side's top half, cut to a square; initials when the art fails. */
const Portrait: React.FC<{ hero: Hero }> = ({ hero }) => {
  const portrait = portraitOf(hero);
  const source = portrait.image ? officialImageSource(portrait.image) : null;
  const [failed, setFailed] = useState(false);
  const { name } = heroNames(hero);
  return (
    <span className={styles.portrait} aria-hidden="true">
      {source && !failed
        // eslint-disable-next-line @next/next/no-img-element -- already cached by the image route; next/image adds nothing here.
        ? <img src={source} alt="" loading="lazy" style={portraitPlacement(portrait)} onError={() => setFailed(true)} data-portrait />
        : <span className={styles.artText}>{name.split(/[\s-]+/).map(word => word[0]).join('').slice(0, 3)}</span>}
    </span>
  );
};

interface HeroChooserProps {
  current: string | null;
  /** Leave without changing anything; absent for a new deck. */
  onCancel?: () => void;
  onChoose: (heroId: string) => void;
  /** Build a deck of player cards with no hero. */
  onSkip?: () => void;
}

/**
 * The whole page while a hero is chosen. The deck stays exactly as it was until
 * a hero is picked; Cancel changes nothing.
 */
const HeroChooser: React.FC<HeroChooserProps> = ({ current, onCancel, onChoose, onSkip }) => {
  const fit = useContext(FitContext);
  /** `null` until the player turns a page: the page with the current hero. */
  const [page, setPage] = useState<number | null>(null);
  const [box, { width, height }] = useSize<HTMLDivElement>();
  const grid = useRef<HTMLUListElement>(null);
  const currentIndex = Math.max(0, HEROES.findIndex(({ id }) => id === current));
  /** Changing a hero starts on the current one, so the arrow keys and Escape work at once. */
  const focusNext = useRef<number | null>(onCancel ? currentIndex : null);

  const columns = Math.max(1, Math.floor((width + TILE.gap) / (TILE.width + TILE.gap)));
  const rows = Math.max(1, Math.floor((height + TILE.gap) / (TILE.height + TILE.gap)));
  const size = fit && width > 0 && height > 0 ? columns * rows : FALLBACK_PAGE;
  const pages = Math.max(1, Math.ceil(HEROES.length / size));
  const shown = Math.min(page ?? Math.floor(currentIndex / size), pages - 1);
  const start = shown * size;
  const visible = HEROES.slice(start, start + size);

  useLayoutEffect(() => {
    if (focusNext.current === null) return;
    const index = focusNext.current - start;
    focusNext.current = null;
    grid.current?.querySelectorAll<HTMLButtonElement>('button')[index]?.focus();
  });

  /** Arrow keys move through the grid and on to the next or previous page. */
  const onKeyDown = (event: React.KeyboardEvent) => {
    const buttons = Array.from(grid.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at === -1) return;
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns, PageDown: size, PageUp: -size }[event.key];
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? HEROES.length - 1 : by === undefined ? null : start + at + by;
    if (target === null) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(HEROES.length - 1, target));
    focusNext.current = next;
    setPage(Math.floor(next / size));
  };

  return (
    <section className={styles.chooser} aria-labelledby="chooser-heading">
      <div className={styles.chooserHead}>
        <h2 id="chooser-heading">{current ? 'Change hero' : 'Choose a hero'}</h2>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
        {onSkip && <button type="button" onClick={onSkip}>Build without a hero</button>}
        {pages > 1 && (
          <nav className={styles.pager} aria-label="Pages of heroes">
            <button type="button" aria-label="Previous page of heroes" disabled={shown === 0} onClick={() => setPage(shown - 1)}>‹</button>
            <span>{rangeText([start, start + visible.length], HEROES.length)}</span>
            <button type="button" aria-label="Next page of heroes" disabled={shown === pages - 1} onClick={() => setPage(shown + 1)}>›</button>
          </nav>
        )}
      </div>
      <div ref={box} className={styles.chooserBody}>
        <ul ref={grid} className={styles.heroGrid} aria-label="Heroes" onKeyDown={onKeyDown}>
          {visible.map(hero => {
            const { name, alterEgo } = heroNames(hero);
            return (
              <li key={hero.id}>
                <button type="button" aria-pressed={hero.id === current} onClick={() => onChoose(hero.id)}>
                  <Portrait hero={hero} />
                  <span className={styles.heroNames}>
                    <strong>{name}</strong>{' '}
                    {alterEgo && <small>{alterEgo}</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

export default HeroChooser;
