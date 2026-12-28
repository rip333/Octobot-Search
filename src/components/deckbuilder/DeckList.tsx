import React from 'react';
import { GROUP_BYS, GroupBy, groupEntries } from '@/deck/analysis';
import { copyLimit, deckEntries } from '@/deck/deck';
import { Draft } from '@/deck/draft';
import { heroSections } from '@/deck/heroCards';
import { CatalogCard, Hero } from '@/utils/cardCatalog';
import { PreviewSource } from './CardRow';
import CardStack from './CardStack';
import { HoverTarget } from './HoverCard';
import styles from './Deckbuilder.module.css';

/** Names one stack of the deck: a card in several groups has a stack in each. */
const deckKey = (group: string, id: string) => `${group}:${id}`;
/** Names a hero section among the closed groups. No type, trait or tag key starts this way: tags are trimmed. */
const heroGroup = (label: string) => ` ${label}`;

/** The key of every chosen stack in screen order, for moving the selection. */
export const deckRowKeys = (draft: Draft, groupBy: GroupBy, collapsed: ReadonlySet<string>): string[] =>
  groupEntries(deckEntries(draft.deck), groupBy, draft.tags)
    .filter(({ key }) => !collapsed.has(key)).flatMap(({ key, entries }) => entries.map(({ card }) => deckKey(key, card.id)));

/** The same for the hero's own cards, whose keys are card IDs. */
export const heroRowKeys = (hero: Hero | null, collapsed: ReadonlySet<string>): string[] =>
  (hero ? heroSections(hero) : []).filter(({ label }) => !collapsed.has(heroGroup(label))).flatMap(({ cards }) => cards.map(({ id }) => id));

interface GroupProps {
  label: string;
  /** Left out where a number of cards says nothing, as for the faces of an identity. */
  copies?: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const Group: React.FC<GroupProps> = ({ label, copies, open, onToggle, children }) => (
  <div role="group" aria-label={copies === undefined ? label : `${label}, ${copies} ${copies === 1 ? 'card' : 'cards'}`}>
    <button type="button" className={styles.groupToggle} aria-expanded={open} onClick={onToggle}>
      <span aria-hidden="true">{open ? '▾' : '▸'}</span> {label} {copies !== undefined && <span className={styles.groupCount}>{copies}</span>}
    </button>
    {open && <ul className={styles.stacks}>{children}</ul>}
  </div>
);

interface ListProps {
  /** The selected stack: a card ID, or among chosen cards its group and card ID. */
  selectedKey: string | null;
  onPreview: (target: HoverTarget | null, source: PreviewSource) => void;
  onSelect: (key: string) => void;
}

interface DeckListProps {
  draft: Draft;
  hero: Hero | null;
  groupBy: GroupBy;
  onGroupBy: (groupBy: GroupBy) => void;
  collapsed: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  onChange: (card: CatalogCard, copies: number) => void;
  chosen: ListProps;
  fixed: ListProps;
}

/** The whole deck as card images: the chosen cards in groups, beside everything the hero brings. */
const DeckList: React.FC<DeckListProps> = ({ draft, hero, groupBy, onGroupBy, collapsed, onToggleGroup, onChange, chosen, fixed }) => {
  const groups = groupEntries(deckEntries(draft.deck), groupBy, draft.tags);
  return (
    <div className={styles.deckList}>
      <div className={styles.row}>
        <label className={styles.inline}>
          Group by
          <select value={groupBy} onChange={event => onGroupBy(event.target.value as GroupBy)}>
            {GROUP_BYS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <span className={styles.hint}>
          {groupBy !== 'type' && groupBy !== 'cost' && groupBy !== 'aspect'
            ? 'A card in several groups shows in each; the total counts it once.'
            : 'Click to add, right-click to remove'}
        </span>
      </div>
      <div className={styles.board} data-preview-edge>
        <div role="group" aria-label="Chosen cards">
          {groups.length === 0 && <p className={styles.hint}>No cards chosen yet. Add some from the list.</p>}
          {groups.map(({ key, entries, copies }) => (
            <Group key={key} label={key} copies={copies} open={!collapsed.has(key)} onToggle={() => onToggleGroup(key)}>
              {entries.map(({ card, copies: count }) => (
                <CardStack
                  key={card.id}
                  card={card}
                  list="deck"
                  copies={count}
                  selected={chosen.selectedKey === deckKey(key, card.id)}
                  onPreview={chosen.onPreview}
                  onSelect={() => chosen.onSelect(deckKey(key, card.id))}
                  edit={{ limit: copyLimit(draft.deck, card), onChange: next => onChange(card, next) }}
                />
              ))}
            </Group>
          ))}
        </div>
        <div role="group" aria-label="Hero cards">
          {!hero && <p className={styles.hint}>Choose a hero to see the cards that come with it.</p>}
          {hero && heroSections(hero).map(({ label, cards }) => (
            <Group
              key={label}
              label={label}
              copies={label === 'Identity' ? undefined : cards.reduce((sum, { copies }) => sum + copies, 0)}
              open={!collapsed.has(heroGroup(label))}
              onToggle={() => onToggleGroup(heroGroup(label))}
            >
              {cards.map(card => (
                <CardStack
                  key={card.id}
                  card={card}
                  list="kit"
                  copies={card.copies}
                  selected={fixed.selectedKey === card.id}
                  onPreview={fixed.onPreview}
                  onSelect={() => fixed.onSelect(card.id)}
                />
              ))}
            </Group>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DeckList;
