import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import cardText from '@/data/card-text.json';
import { MAX_TAG_LENGTH } from '@/deck/draft';
import { CatalogCard, packLabelOf } from '@/utils/cardCatalog';
import CardRulesText from '../card-rules-text/CardRulesText';
import { AspectBadge } from './CardBits';
import styles from './Deckbuilder.module.css';

const RULES = cardText as Record<string, string>;
/** MarvelCDB marks traits in rules as [[Trait]]; the printed card shows the word. */
const rulesOf = (id: string): string => (RULES[id] ?? '').replace(/\[\[([^\]]+)\]\]/g, '$1');

export interface RowActionsProps {
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Fixed kit cards have details only. */
  fixed?: boolean;
  tags: string[];
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
}

/** The button that opens a row's actions. */
export const ActionsToggle: React.FC<{ card: CatalogCard; open: boolean; onOpen: (open: boolean) => void }> = ({ card, open, onOpen }) => (
  <button
    type="button"
    className={styles.actionsToggle}
    aria-expanded={open}
    aria-label={`More for ${card.name}`}
    title="Tags and details"
    onClick={() => onOpen(!open)}
  >
    <span aria-hidden="true">⋯</span>
  </button>
);

/**
 * Everything a row does besides copies: tags and the card's details.
 * Floats over the list, so it takes no space until it is opened.
 */
const RowActions: React.FC<RowActionsProps & { card: CatalogCard }> = ({
  card, open, onOpen, fixed, tags, onAddTag, onRemoveTag,
}) => {
  const [tag, setTag] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState<number | null>(null);

  // Under the row if it fits there, else above it, else against the bottom of the window.
  useLayoutEffect(() => {
    const row = panel.current?.parentElement?.getBoundingClientRect();
    if (!open || !panel.current || !row) return;
    const height = panel.current.offsetHeight;
    const under = row.bottom + height <= window.innerHeight;
    const above = row.top - height >= 0;
    setTop(under ? row.height : above ? -height : window.innerHeight - height - row.top);
  }, [open, tags.length]);

  useEffect(() => {
    if (!open) return undefined;
    const row = panel.current?.parentElement;
    const close = (event: PointerEvent) => {
      if (row && !row.contains(event.target as Node)) onOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open, onOpen]);

  if (!open) return null;
  const pack = packLabelOf(card.id);
  const rules = rulesOf(card.id);

  return (
    <div ref={panel} className={styles.actions} style={{ top: top ?? '100%' }} role="group" aria-label={`${card.name}: more`}>
      {!fixed && (
        <>
          <form
            className={styles.row}
            onSubmit={event => {
              event.preventDefault();
              onAddTag(tag);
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
                  <button type="button" aria-label={`Remove tag ${label}`} onClick={() => onRemoveTag(label)}>×</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className={styles.details}>
        <p className={styles.row}><AspectBadge aspect={card.aspect} /> <span>{card.type}</span></p>
        {card.traits.length > 0 && <p className={styles.traits}>{card.traits.join('. ')}.</p>}
        {rules && <p className={styles.rules}><CardRulesText text={rules} /></p>}
        <p className={styles.hint}>
          {pack ? `Pack: ${pack}` : 'Pack not known'} · Card {card.id}{card.unique && ' · Unique'}
          {' '}· <a href={`/card/${card.image}`} target="_blank" rel="noopener noreferrer">Card page</a>
        </p>
      </div>
    </div>
  );
};

export default RowActions;
