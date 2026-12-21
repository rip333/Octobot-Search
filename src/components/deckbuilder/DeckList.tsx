import React from 'react';
import { GROUP_BYS, GroupBy, groupEntries } from '@/deck/analysis';
import { copyLimit, deckEntries } from '@/deck/deck';
import { Draft } from '@/deck/draft';
import { CatalogCard, Hero } from '@/utils/cardCatalog';
import CardRow, { PreviewSource } from './CardRow';
import { HoverTarget } from './HoverCard';
import { LINE, PagedList, PagerHandle } from './Paged';
import { RowActionsProps } from './RowActions';
import styles from './Deckbuilder.module.css';

/** What is wrong with a card already in the deck, or `null`. */
const deckWarning = (draft: Draft, card: CatalogCard, copies: number): string | null => {
  const limit = copyLimit(draft.deck, card);
  return copies > limit ? `Over the limit of ${limit}` : null;
};

/** Names one line of the deck: a card in several groups has a line in each. */
const deckLineKey = (group: string, id: string) => `${group}:${id}`;

/** The key of every card line in screen order, for moving the selection. */
export const deckRowKeys = (draft: Draft, groupBy: GroupBy, collapsed: ReadonlySet<string>): string[] =>
  groupEntries(deckEntries(draft.deck), groupBy, draft.tags)
    .filter(({ key }) => !collapsed.has(key)).flatMap(({ key, entries }) => entries.map(({ card }) => deckLineKey(key, card.id)));

type Line =
  | { kind: 'heading'; key: string; copies: number; open: boolean }
  | { kind: 'row'; group: string; card: CatalogCard; copies: number };

const lineKey = (line: Line) => (line.kind === 'heading' ? `group:${line.key}` : deckLineKey(line.group, line.card.id));
const lineHeight = (line: Line) => (line.kind === 'heading' ? LINE.heading : LINE.row);
const rowHeight = () => LINE.row;

interface ListProps {
  draft: Draft;
  /** The selected line: a card ID, or in the deck its group and card ID. */
  selectedKey: string | null;
  onPreview: (target: HoverTarget | null, source: PreviewSource) => void;
  onSelect: (key: string) => void;
  onPageChange: () => void;
  pager: React.Ref<PagerHandle>;
  actionsFor: (card: CatalogCard, list: string) => Omit<RowActionsProps, 'fixed'>;
}

interface DeckListProps extends ListProps {
  groupBy: GroupBy;
  onGroupBy: (groupBy: GroupBy) => void;
  collapsed: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  onChange: (card: CatalogCard, copies: number) => void;
}

/** The chosen cards in groups, one page at a time. */
const DeckList: React.FC<DeckListProps> = ({
  draft, groupBy, onGroupBy, collapsed, onToggleGroup, selectedKey, onPreview, onSelect, onChange, onPageChange, pager, actionsFor,
}) => {
  const groups = groupEntries(deckEntries(draft.deck), groupBy, draft.tags);
  const lines: Line[] = groups.flatMap(({ key, entries, copies }) => {
    const open = !collapsed.has(key);
    const heading: Line = { kind: 'heading', key, copies, open };
    return open ? [heading, ...entries.map(({ card, copies: count }) => ({ kind: 'row' as const, group: key, card, copies: count }))] : [heading];
  });

  return (
    <div className={styles.deckList}>
      <div className={styles.row}>
        <label className={styles.inline}>
          Group by
          <select value={groupBy} onChange={event => onGroupBy(event.target.value as GroupBy)}>
            {GROUP_BYS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {groupBy !== 'type' && groupBy !== 'cost' && groupBy !== 'aspect' && (
          <span className={styles.hint}>A card in several groups shows in each; the total counts it once.</span>
        )}
      </div>
      {lines.length === 0 && <p className={styles.hint}>No cards chosen yet. Add some from the list.</p>}
      <PagedList
        items={lines}
        keyOf={lineKey}
        heightOf={lineHeight}
        label="the deck"
        handle={pager}
        selectedKey={selectedKey}
        resetKey={groupBy}
        onPageChange={onPageChange}
        render={line => (line.kind === 'heading' ? (
          <li className={styles.groupHeading} aria-label={`${line.key}, ${line.copies} cards`}>
            <button type="button" className={styles.groupToggle} aria-expanded={line.open} onClick={() => onToggleGroup(line.key)}>
              <span aria-hidden="true">{line.open ? '▾' : '▸'}</span> {line.key} <span className={styles.groupCount}>{line.copies}</span>
            </button>
          </li>
        ) : (
          <CardRow
            card={line.card}
            list="deck"
            copies={line.copies}
            limit={copyLimit(draft.deck, line.card)}
            warning={deckWarning(draft, line.card, line.copies)}
            selected={selectedKey === lineKey(line)}
            tags={draft.tags[line.card.id]}
            onPreview={onPreview}
            onSelect={() => onSelect(lineKey(line))}
            onChange={next => onChange(line.card, next)}
            actions={actionsFor(line.card, `deck:${line.group}`)}
          />
        ))}
      />
    </div>
  );
};

/** The hero's own cards: fixed, never edited, details only. */
export const KitList: React.FC<Omit<ListProps, 'draft' | 'actionsFor'> & { hero: Hero | null; actionsFor: ListProps['actionsFor'] }> = ({
  hero, selectedKey, onPreview, onSelect, onPageChange, pager, actionsFor,
}) => {
  if (!hero) return <p className={styles.hint}>Choose a hero to see the cards that come with it.</p>;
  const total = hero.kit.reduce((sum, card) => sum + card.copies, 0);
  return (
    <PagedList
      items={hero.kit}
      keyOf={card => card.id}
      heightOf={rowHeight}
      label="hero cards"
      handle={pager}
      selectedKey={selectedKey}
      onPageChange={onPageChange}
      summary={<span className={styles.count}>{total} cards every {hero.label} deck includes. They cannot be changed.</span>}
      render={card => (
        <CardRow
          card={card}
          list="kit"
          copies={card.copies}
          limit={card.copies}
          fixed
          selected={selectedKey === card.id}
          onPreview={onPreview}
          onSelect={() => onSelect(card.id)}
          actions={actionsFor(card, 'kit')}
        />
      )}
    />
  );
};

export default DeckList;
