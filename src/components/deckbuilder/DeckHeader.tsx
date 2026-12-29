import React, { useState } from 'react';
import Link from 'next/link';
import { identityImage } from '@/deck/cardCues';
import { Deck, MAX_DECK_SIZE, MIN_DECK_SIZE, deckSize, validateDeck } from '@/deck/deck';
import { heroById } from '@/utils/cardCatalog';
import { CardArt } from './CardBits';
import styles from './Deckbuilder.module.css';

interface DeckHeaderProps {
  deck: Deck;
  /** Left out while the hero chooser is already open, which also puts off what there is to fix. */
  onChangeHero?: () => void;
  /** Left out when there is nothing to undo or redo. */
  onUndo?: () => void;
  onRedo?: () => void;
  onClear: () => void;
  /** The stored data cannot be read, so clearing deletes it. */
  damaged: boolean;
  /** Play reads the saved deck, so it waits until this one is saved. */
  saved: boolean;
  /** Messages about this deck, under the tools. */
  children?: React.ReactNode;
}

/** The hero, the deck's size and problems, and the tools for the whole deck. */
const DeckHeader: React.FC<DeckHeaderProps> = ({ deck, onChangeHero, onUndo, onRedo, onClear, damaged, saved, children }) => {
  const [showProblems, setShowProblems] = useState(false);
  const hero = deck.heroId ? heroById(deck.heroId) : null;
  const identityArt = hero && identityImage(hero);
  const size = deckSize(deck);
  const problems = validateDeck(deck);
  const empty = deck.heroId === null && size === 0;

  return (
    <div className={styles.setup}>
      {identityArt ? <CardArt key={identityArt} image={identityArt} type="Hero" size="identity" /> : <span className={styles.noHero} aria-hidden="true">?</span>}
      <div className={styles.heroName}>
        <strong>{hero ? hero.label : 'No hero'}</strong>
        {onChangeHero && <button type="button" onClick={onChangeHero}>{hero ? 'Change hero' : 'Choose a hero'}</button>}
      </div>
      <div className={styles.summary}>
        <span role="status" aria-label="Deck size">{size} of {MIN_DECK_SIZE}-{MAX_DECK_SIZE} cards</span>
        {problems.length === 0 ? <span className={styles.ready}>Ready</span> : onChangeHero && (
          <span className={styles.problemsBox}>
            <button type="button" className={styles.warning} aria-expanded={showProblems} onClick={() => setShowProblems(open => !open)} onBlur={() => setShowProblems(false)}>
              {problems.length} to fix
            </button>
            {showProblems && (
              <ul className={`${styles.notice} ${styles.problems}`} aria-label="Things to fix">
                {problems.map(problem => <li key={problem}>{problem}</li>)}
              </ul>
            )}
          </span>
        )}
        <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!onUndo} onClick={onUndo}>↶</button>
        <button type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!onRedo} onClick={onRedo}>↷</button>
        <button type="button" className={styles.clear} title={damaged ? 'Delete the saved data and start over.' : 'Remove the hero and every card. Undo brings them back.'} disabled={!damaged && empty} onClick={onClear}>Clear deck</button>
        {saved && !empty
          ? <Link className={styles.playLink} href="/play?add=/deckbuilder">Play this deck</Link>
          : <span className={styles.hint} title="Play reads the saved deck, so it waits until this one is saved.">Play waits for a saved deck</span>}
      </div>
      {children}
    </div>
  );
};

export default DeckHeader;
