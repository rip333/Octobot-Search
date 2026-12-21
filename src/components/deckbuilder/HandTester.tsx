import React, { useMemo, useState } from 'react';
import { GroupBy, groupKeys } from '@/deck/analysis';
import { Deck } from '@/deck/deck';
import { PhysicalCopy, Sample, chanceOfAtLeastOne, countHits, drawPile, drawSample, replaceCards } from '@/deck/draw';
import { isLandscapeType, officialImageSource } from '@/utils/cardImage';
import styles from './Deckbuilder.module.css';

const DEFAULT_HAND = 5;
const GROUP_CHOICES: Array<[GroupBy, string]> = [['type', 'Type'], ['trait', 'Trait'], ['tag', 'Tag']];

/** What a target means: one card by ID, or every card in one group. */
const matcherFor = (target: string, tags: Record<string, string[]>) => (copy: PhysicalCopy['card']): boolean => {
  const [kind, ...rest] = target.split(':');
  const value = rest.join(':');
  if (kind === 'card') return copy.id === value;
  return groupKeys(copy, kind as GroupBy, tags).includes(value);
};

/**
 * Samples an opening hand from a copy of the draw pile. Never touches the saved
 * deck or the play table.
 */
const HandTester: React.FC<{ deck: Deck; tags: Record<string, string[]> }> = ({ deck, tags }) => {
  const pile = useMemo(() => drawPile(deck), [deck]);
  // Which physical cards the pile holds. A hand drawn from any other pile is gone, even one of the same size.
  const contents = useMemo(() => pile.map(({ key }) => key).sort().join(','), [pile]);
  const [handSize, setHandSize] = useState(DEFAULT_HAND);
  const [drawn, setDrawn] = useState<{ contents: string; sample: Sample; chosen: string[] } | 'gone' | null>(null);
  const [chosenTarget, setTarget] = useState('');

  const current = drawn !== 'gone' && drawn?.contents === contents ? drawn : null;
  // Dropped for good, so undoing the change does not bring back a hand the player was told is gone.
  if (drawn && drawn !== 'gone' && !current) setDrawn('gone');
  const sample = current?.sample ?? null;
  const chosen = current?.chosen ?? [];
  const setSample = (next: Sample) => setDrawn({ contents, sample: next, chosen: [] });
  const draw = () => setSample(drawSample(pile, handSize));
  const toggle = (key: string) => current && setDrawn({
    ...current, chosen: current.chosen.includes(key) ? current.chosen.filter(other => other !== key) : [...current.chosen, key],
  });

  const cards = Array.from(new Map(pile.map(({ card }) => [card.id, card])).values()).sort((a, b) => a.name.localeCompare(b.name));
  const groups = GROUP_CHOICES.map(([by, label]) => ({
    label, options: Array.from(new Set(pile.flatMap(({ card }) => groupKeys(card, by, tags)))).sort().map(key => ({ value: `${by}:${key}`, label: key })),
  }));
  // A card or group that left the deck is no longer a target.
  const target = [...cards.map(card => `card:${card.id}`), ...groups.flatMap(group => group.options.map(option => option.value))]
    .includes(chosenTarget) ? chosenTarget : '';
  const hits = target ? countHits(pile, matcherFor(target, tags)) : 0;
  const odds = chanceOfAtLeastOne(pile.length, hits, handSize);
  const replaced = drawn === 'gone';

  return (
    <section aria-labelledby="hand-heading" className={styles.handTester}>
      <h2 id="hand-heading">Test a hand</h2>
      <p className={styles.hint}>
        Draws from the {pile.length} cards that start in the deck, without identities, permanents, Setup cards or an extra deck.
        Set the hand size yourself. The deck and table stay as they are.
      </p>
      <div className={styles.row}>
        <label className={styles.inline}>
          Hand size
          <input type="number" min={1} max={12} value={handSize} onChange={event => setHandSize(Math.max(1, Math.min(12, Number(event.target.value) || 1)))} />
        </label>
        <button type="button" className={styles.primary} disabled={pile.length === 0} onClick={draw}>{sample ? 'Reset and redraw' : 'Draw a hand'}</button>
      </div>
      {pile.length === 0 && <p>Choose a hero or add cards first.</p>}
      {replaced && <p className={styles.warning}>The deck changed since the last hand was drawn, so that hand is gone. Draw again.</p>}

      {sample && (
        <>
          {sample.short > 0 && <p className={styles.warning}>Only {sample.hand.length} cards could be drawn: the pile ran out by {sample.short}.</p>}
          <ul className={styles.hand} aria-label="Hand" data-many={sample.hand.length > 5 || undefined}>
            {sample.hand.map(({ key, card }) => {
              const image = officialImageSource(card.image);
              return (
                <li key={key}>
                  <button type="button" aria-pressed={chosen.includes(key)} aria-label={`Discard ${card.name}`} disabled={sample.mulligans > 0} onClick={() => toggle(key)}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- already cached by the image route; next/image adds nothing here. */}
                    {image ? <img src={image} alt={card.name} data-landscape={isLandscapeType(card.type) || undefined} /> : <span>{card.name}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className={styles.row}>
            <button
              type="button"
              disabled={chosen.length === 0 || sample.mulligans > 0}
              onClick={() => {
                setSample(replaceCards(sample, chosen));
              }}
            >
              Replace {chosen.length || ''} selected
            </button>
            <span className={styles.hint}>
              {sample.mulligans > 0 ? 'Replacement used. Reset to draw a new sample.' : 'Choose cards to discard, once per sample; the rest of the pile replaces them first.'}
              {' '}{sample.library.length} left in the pile.
            </span>
          </div>
        </>
      )}

      <section aria-labelledby="odds-heading" className={styles.odds}>
        <h3 id="odds-heading">Opening odds</h3>
        <label className={styles.inline}>
          Card or group
          <select value={target} onChange={event => setTarget(event.target.value)}>
            <option value="">Choose a card or group</option>
            <optgroup label="Card">{cards.map(card => <option key={card.id} value={`card:${card.id}`}>{card.name}{card.subname && ` (${card.subname})`}</option>)}</optgroup>
            {groups.map(group => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {target && (
          <p role="status">
            {odds.chance === null
              ? `Cannot draw ${handSize} from ${pile.length} cards.`
              : `${(odds.chance * 100).toFixed(1)}% to draw at least one in the opening ${handSize}, before any replacement.`}
            {' '}<small>Pile {odds.pile}, hits {odds.hits}, drawing {odds.draws}.</small>
          </p>
        )}
      </section>
    </section>
  );
};

export default HandTester;
