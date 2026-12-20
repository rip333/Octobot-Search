import React, { useState } from 'react';
import cardText from '@/data/card-text.json';
import { costName } from '@/deck/cardCues';
import { copyLimit } from '@/deck/deck';
import { Draft, MAX_TAG_LENGTH } from '@/deck/draft';
import { CatalogCard, packLabelOf } from '@/utils/cardCatalog';
import { isLandscapeType, officialImageSource } from '@/utils/cardImage';
import CardRulesText from '../card-rules-text/CardRulesText';
import { AspectBadge, CostBadge, QuantityControl, ResourceIcons, SetMarkBadge } from './CardBits';
import { eligibilityWarning } from './CardPool';
import styles from './Deckbuilder.module.css';

const RULES = cardText as Record<string, string>;
/** MarvelCDB marks traits in rules as [[Trait]]; the printed card shows the word. */
const rulesOf = (id: string): string => (RULES[id] ?? '').replace(/\[\[([^\]]+)\]\]/g, '$1');

interface InspectorProps {
  card: CatalogCard | null;
  pinned: boolean;
  draft: Draft;
  /** True for the hero's own cards, which are never edited. */
  fixed: boolean;
  onChange: (card: CatalogCard, copies: number) => void;
  onToggleMaybe: (card: CatalogCard) => void;
  onMoveToDeck: (card: CatalogCard) => void;
  onMoveToMaybe: (card: CatalogCard) => void;
  onAddTag: (card: CatalogCard, tag: string) => void;
  onRemoveTag: (card: CatalogCard, tag: string) => void;
  onUnpin: () => void;
}

/** The whole card: uncropped image, rules, traits and verified product, with its controls. */
const Inspector: React.FC<InspectorProps> = ({
  card, pinned, draft, fixed, onChange, onToggleMaybe, onMoveToDeck, onMoveToMaybe, onAddTag, onRemoveTag, onUnpin,
}) => {
  const [tag, setTag] = useState('');
  if (!card) {
    return (
      <aside className={styles.inspector} aria-label="Card details">
        <p className={styles.hint}>Point at a card, or move to it with the arrow keys, to see it here. Click or press Space to pin it.</p>
      </aside>
    );
  }

  const image = officialImageSource(card.image);
  const copies = draft.deck.cards[card.id] ?? 0;
  const candidates = draft.candidates[card.id] ?? 0;
  const limit = copyLimit(draft.deck, card);
  const pack = packLabelOf(card.id);
  const warning = fixed ? null : eligibilityWarning(draft.deck, card);
  const tags = draft.tags[card.id] ?? [];

  return (
    <aside className={styles.inspector} aria-label={`${card.name} details`} data-inspected={card.id}>
      <div className={styles.inspectorImage} data-landscape={isLandscapeType(card.type) || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- already cached by the image route; next/image adds nothing here. */}
        {image ? <img key={card.id} src={image} alt={card.name} /> : <p>{card.name}</p>}
      </div>
      <div className={styles.row}>
        <CostBadge cost={card.cost} />
        <h3 className={styles.inspectorTitle}>{card.name}{card.subname && <small> {card.subname}</small>}</h3>
      </div>
      <p className={styles.row}>
        <AspectBadge aspect={card.aspect} />
        <span>{card.type}</span>
        <span className={styles.visuallyHidden}>{costName(card.cost)}</span>
        <ResourceIcons resources={card.resources} />
        <SetMarkBadge card={card} />
      </p>
      {card.traits.length > 0 && <p className={styles.traits}>{card.traits.join('. ')}.</p>}
      {rulesOf(card.id) && <p className={styles.rules}><CardRulesText text={rulesOf(card.id)} /></p>}
      <p className={styles.hint}>
        {pack ? `Pack: ${pack}` : 'Pack not known'} · Card {card.id}{card.unique && ' · Unique'}
        {' '}· <a href={`/card/${card.image}`} target="_blank" rel="noopener noreferrer">Details</a>
      </p>
      {warning && <p className={styles.warning}>{warning}. You can still add it; the deck will show what to fix.</p>}

      {fixed ? <p className={styles.hint}>{card.copies}x in the hero&apos;s own cards, which every deck for this hero includes and cannot be changed.</p> : (
        <>
          <div className={styles.row}>
            <span>In deck</span>
            <QuantityControl name={card.name} copies={copies} limit={limit} onChange={next => onChange(card, next)} />
          </div>
          <div className={styles.row}>
            <span>Maybe {candidates > 0 && `(${candidates})`}</span>
            <button type="button" aria-pressed={candidates > 0} onClick={() => onToggleMaybe(card)}>{candidates > 0 ? 'Take off maybe board' : 'Put on maybe board'}</button>
            {candidates > 0 && <button type="button" disabled={copies >= limit} onClick={() => onMoveToDeck(card)}>Move to deck</button>}
            {copies > 0 && <button type="button" onClick={() => onMoveToMaybe(card)}>Move to maybe</button>}
          </div>
          <form
            className={styles.row}
            onSubmit={event => {
              event.preventDefault();
              onAddTag(card, tag);
              setTag('');
            }}
          >
            <label className={styles.inline}>
              Tag
              <input value={tag} maxLength={MAX_TAG_LENGTH} onChange={event => setTag(event.target.value)} placeholder="ramp" />
            </label>
            <button type="submit" disabled={!tag.trim()}>Add tag</button>
          </form>
          {tags.length > 0 && (
            <ul className={styles.tagList} aria-label="Tags">
              {tags.map(label => (
                <li key={label}>
                  {label}
                  <button type="button" aria-label={`Remove tag ${label}`} onClick={() => onRemoveTag(card, label)}>×</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {pinned && <button type="button" onClick={onUnpin}>Unpin (Esc)</button>}
    </aside>
  );
};

export default Inspector;
