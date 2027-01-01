import React, { useRef, useState } from 'react';
import { heroNames } from '@/deck/heroChoice';
import { HEROES, Hero } from '@/utils/cardCatalog';
import styles from './Deckbuilder.module.css';

/** The hero side's top half, cut to a square; initials when the art fails. */
const Portrait: React.FC<{ hero: Hero }> = ({ hero }) => {
  const [failed, setFailed] = useState(false);
  const { name } = heroNames(hero);
  return (
    <span className={styles.portrait} aria-hidden="true">
      {!failed
        // eslint-disable-next-line @next/next/no-img-element -- already small and cut to size; next/image adds nothing here.
        ? <img src={`/hero-portraits/${hero.id}.webp`} alt="" width={64} height={64} loading="lazy" onError={() => setFailed(true)} data-portrait />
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
  const grid = useRef<HTMLUListElement>(null);
  const currentIndex = Math.max(0, HEROES.findIndex(({ id }) => id === current));

  const onKeyDown = (event: React.KeyboardEvent) => {
    const buttons = Array.from(grid.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at === -1) return;
    const columns = buttons.filter(({ offsetTop }) => offsetTop === buttons[0].offsetTop).length;
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns, Home: -Infinity, End: Infinity }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    buttons[Math.max(0, Math.min(buttons.length - 1, at + by))].focus();
  };

  return (
    <section className={styles.chooser} aria-labelledby="chooser-heading">
      <div className={styles.chooserHead}>
        <h2 id="chooser-heading">{current ? 'Change hero' : 'Choose a hero'}</h2>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
        {onSkip && <button type="button" onClick={onSkip}>Build without a hero</button>}
      </div>
      <div className={styles.chooserBody}>
        <ul ref={grid} className={styles.heroGrid} aria-label="Heroes" onKeyDown={onKeyDown}>
          {HEROES.map((hero, index) => {
            const { name, alterEgo } = heroNames(hero);
            return (
              <li key={hero.id}>
                <button
                  type="button"
                  aria-pressed={hero.id === current}
                  autoFocus={onCancel !== undefined && index === currentIndex}
                  onClick={() => onChoose(hero.id)}
                >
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
