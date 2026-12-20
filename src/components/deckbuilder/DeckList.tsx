import React from 'react';
import { GROUP_BYS, GroupBy, groupEntries } from '@/deck/analysis';
import { DeckEntry, copyLimit, deckEntries } from '@/deck/deck';
import { Draft } from '@/deck/draft';
import { CatalogCard, Hero, catalogCard } from '@/utils/cardCatalog';
import { CardArt, CostBadge } from './CardBits';
import { eligibilityWarning } from './CardPool';
import CardRow from './CardRow';
import styles from './Deckbuilder.module.css';

/** What is wrong with a card already in the deck, or `null`. */
export const deckWarning = (draft: Draft, card: CatalogCard, copies: number): string | null => {
  const limit = copyLimit(draft.deck, card);
  if (copies > limit) return `Over the limit of ${limit}`;
  return eligibilityWarning(draft.deck, card);
};

/** Rows in screen order, each card once, for moving the selection. */
export const deckRowIds = (draft: Draft, groupBy: GroupBy, collapsed: ReadonlySet<string>): string[] =>
  Array.from(new Set(groupEntries(deckEntries(draft.deck), groupBy, draft.tags)
    .filter(({ key }) => !collapsed.has(key)).flatMap(({ entries }) => entries.map(({ card }) => card.id))));

interface DeckListProps {
  draft: Draft;
  hero: Hero | null;
  groupBy: GroupBy;
  onGroupBy: (groupBy: GroupBy) => void;
  collapsed: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  selectedId: string | null;
  onPin: (card: CatalogCard) => void;
  onFocusCard: (card: CatalogCard | null) => void;
  onChange: (card: CatalogCard, copies: number) => void;
  onToggleMaybe: (card: CatalogCard) => void;
  onMoveToDeck: (card: CatalogCard) => void;
}

const DeckList: React.FC<DeckListProps> = ({
  draft, hero, groupBy, onGroupBy, collapsed, onToggleGroup, selectedId, onPin, onFocusCard, onChange, onToggleMaybe, onMoveToDeck,
}) => {
  const chosen: DeckEntry[] = deckEntries(draft.deck);
  const groups = groupEntries(chosen, groupBy, draft.tags);
  const candidates = Object.entries(draft.candidates).flatMap(([id, copies]) => {
    const card = catalogCard(id);
    return card ? [{ card, copies }] : [];
  }).sort((a, b) => a.card.name.localeCompare(b.card.name));

  return (
    <div className={styles.deckList}>
      <label className={styles.inline}>
        Group by
        <select value={groupBy} onChange={event => onGroupBy(event.target.value as GroupBy)}>
          {GROUP_BYS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {groupBy !== 'type' && groupBy !== 'cost' && groupBy !== 'aspect' && (
        <p className={styles.hint}>A card in several groups shows in each; the deck total counts it once.</p>
      )}
      {chosen.length === 0 && <p className={styles.hint}>No cards chosen yet. Add some from the list.</p>}

      {groups.map(({ key, entries, copies }) => {
        const open = !collapsed.has(key);
        return (
          <section key={key} className={styles.group} aria-label={`${key}, ${copies} cards`}>
            <h3>
              <button type="button" className={styles.groupToggle} aria-expanded={open} onClick={() => onToggleGroup(key)}>
                <span aria-hidden="true">{open ? '▾' : '▸'}</span> {key} <span className={styles.groupCount}>{copies}</span>
              </button>
            </h3>
            {open && (
              <ul className={styles.list}>
                {entries.map(({ card, copies: count }) => (
                  <CardRow
                    key={card.id}
                    card={card}
                    list="deck"
                    copies={count}
                    limit={copyLimit(draft.deck, card)}
                    candidates={draft.candidates[card.id] ?? 0}
                    warning={deckWarning(draft, card, count)}
                    selected={selectedId === card.id}
                    tags={draft.tags[card.id]}
                    compact
                    onPin={onPin}
                    onFocusCard={onFocusCard}
                    onChange={next => onChange(card, next)}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {hero && (
        <details className={styles.kit}>
          <summary>{hero.label}&apos;s own cards ({hero.kit.reduce((sum, card) => sum + card.copies, 0)}, included)</summary>
          <ul className={styles.list}>
            {hero.kit.map(card => (
              <CardRow key={card.id} card={card} list="kit" copies={card.copies} limit={card.copies} fixed compact onPin={onPin} onFocusCard={onFocusCard} />
            ))}
          </ul>
        </details>
      )}

      <section aria-labelledby="maybe-heading" className={styles.maybeBoard}>
        <h3 id="maybe-heading">Maybe board ({candidates.reduce((sum, { copies }) => sum + copies, 0)})</h3>
        <p className={styles.hint}>Not in the deck: never counted, checked, exported or played.</p>
        {candidates.length > 0 && (
          <ul className={styles.list}>
            {candidates.map(({ card, copies }) => {
              const inDeck = draft.deck.cards[card.id] ?? 0;
              return (
                <li key={card.id} className={styles.cardRow} data-row={`maybe:${card.id}`}>
                  <CardArt image={card.image} type={card.type} />
                  <CostBadge cost={card.cost} />
                  <button type="button" className={styles.name} onClick={() => onPin(card)} onFocus={() => onFocusCard(card)} onBlur={() => onFocusCard(null)}>
                    <span className={styles.title}>{copies}x {card.name}</span>
                    <small className={styles.typeLine}>{inDeck > 0 ? `${inDeck} already in the deck` : card.type}</small>
                  </button>
                  <button type="button" disabled={inDeck >= copyLimit(draft.deck, card)} onClick={() => onMoveToDeck(card)}>Move to deck</button>
                  <button type="button" aria-label={`Take ${card.name} off the maybe board`} onClick={() => onToggleMaybe(card)}>×</button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default DeckList;
