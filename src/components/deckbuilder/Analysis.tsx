import React, { useState } from 'react';
import { Analysis as Result, CountedCard, Tally, analyze } from '@/deck/analysis';
import { RESOURCE_NAMES } from '@/deck/cardCues';
import { Deck, HERO_KIT_SIZE, deckEntries, deckSize } from '@/deck/deck';
import { heroById } from '@/utils/cardCatalog';
import CardRulesText from '../card-rules-text/CardRulesText';
import { aspectStyle } from './CardBits';
import styles from './Deckbuilder.module.css';

const LETTER = Object.fromEntries(Object.entries(RESOURCE_NAMES).map(([letter, name]) => [name, letter]));

const averageText = ({ averageCost: { average, total, denominator } }: Result): string =>
  (average === null ? 'No printed numeric costs' : `${average.toFixed(2)} (${total} ÷ ${denominator} cards with a number)`);

const Bars: React.FC<{ label: string; tallies: Tally[]; accent?: (key: string) => React.CSSProperties | undefined; icon?: (key: string) => React.ReactNode }> =
  ({ label, tallies, accent, icon }) => {
    const highest = Math.max(1, ...tallies.map(({ count }) => count));
    return (
      <div className={styles.bars}>
        <h3>{label}</h3>
        <ul aria-label={label}>
          {tallies.map(({ key, count }) => (
            <li key={key} aria-label={`${key}: ${count}`} style={accent?.(key)}>
              <span aria-hidden="true" className={styles.barLabel}>{icon?.(key) ?? key}</span>
              <span aria-hidden="true" className={styles.barTrack}><span className={styles.barFill} style={{ width: `${(count / highest) * 100}%` }} /></span>
              <span aria-hidden="true">{count}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

/** The hero's fixed cards and the chosen ones. */
const countedCards = (deck: Deck, withKit: boolean): CountedCard[] => {
  const kit = withKit && deck.heroId ? heroById(deck.heroId)?.kit ?? [] : [];
  return [...kit.map(card => ({ card, copies: card.copies })), ...deckEntries(deck)];
};

/** Live counts, weighted by copies. */
const Analysis: React.FC<{ deck: Deck }> = ({ deck }) => {
  const [withKit, setWithKit] = useState(true);
  const result = analyze(countedCards(deck, withKit));
  const hero = deck.heroId ? heroById(deck.heroId) : null;
  const kitCopies = hero ? hero.kit.reduce((sum, card) => sum + card.copies, 0) : 0;

  return (
    <section aria-labelledby="analysis-heading" className={styles.analysis}>
      <div className={styles.row}>
        <h2 id="analysis-heading">Analysis</h2>
        <div role="group" aria-label="Cards counted" className={styles.scope}>
          <button type="button" aria-pressed={withKit} onClick={() => setWithKit(true)}>With hero cards</button>
          <button type="button" aria-pressed={!withKit} onClick={() => setWithKit(false)}>Chosen only</button>
        </div>
      </div>
      <p>
        {result.copies} cards counted. Average printed cost: {averageText(result)}.
        {result.variableCost > 0 && ` ${result.variableCost} with cost X.`}
        {result.noCost > 0 && ` ${result.noCost} with no cost.`}
      </p>
      {hero && kitCopies !== HERO_KIT_SIZE && (
        <p className={styles.hint}>
          Deck size counts {HERO_KIT_SIZE} hero cards; {kitCopies} are listed, so this shows {deckSize(deck) - HERO_KIT_SIZE + kitCopies}, not {deckSize(deck)}.
        </p>
      )}
      {result.copies === 0 ? <p className={styles.hint}>Nothing to count yet.</p> : (
        <div className={styles.analysisGrid}>
          <Bars label="Cost" tallies={result.byCost} />
          <Bars label="Resource icons" tallies={result.byResource} icon={key => <CardRulesText text={`{${LETTER[key]}}`} />} />
          <Bars label="Aspect" tallies={result.byAspect} accent={aspectStyle} />
          <Bars label="Type" tallies={result.byType} />
          <Bars label="Most common traits" tallies={result.byTrait.slice(0, 8)} />
        </div>
      )}
    </section>
  );
};

export default Analysis;
