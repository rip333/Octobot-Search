import React, { useMemo, useState } from 'react';
import { Deck, copyLimit, isAllowed } from '@/deck/deck';
import { ASPECTS, BASIC, CatalogCard, DECK_POOL } from '@/utils/cardCatalog';
import { normalizeSearchText } from '@/utils/searchText';
import CardRulesText from '../card-rules-text/CardRulesText';
import styles from './Deckbuilder.module.css';

const PAGE_SIZE = 60;
const TYPES = Array.from(new Set(DECK_POOL.map(card => card.type))).sort();
/** Name, subname and traits, prepared once so typing stays quick. */
const SEARCHABLE = new Map(DECK_POOL.map(card =>
  [card.id, normalizeSearchText([card.name, card.subname, ...card.traits].join(' '))]));

interface CardPoolProps {
  deck: Deck;
  onChange: (card: CatalogCard, copies: number) => void;
  onPreview: (card: CatalogCard) => void;
}

const CardPool: React.FC<CardPoolProps> = ({ deck, onChange, onPreview }) => {
  const [text, setText] = useState('');
  const [aspect, setAspect] = useState('allowed');
  const [type, setType] = useState('');
  const [cost, setCost] = useState('');
  const [resource, setResource] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);

  const matches = useMemo(() => {
    const words = normalizeSearchText(text).split(' ').filter(Boolean);
    return DECK_POOL.filter(card =>
      (aspect === 'allowed' ? isAllowed(deck, card) : aspect === 'all' || card.aspect === aspect)
      && (!type || card.type === type)
      && (!cost || (card.cost !== null && (cost === '5' ? card.cost >= 5 : card.cost === Number(cost))))
      && (!resource || card.resources.includes(resource))
      && words.every(word => SEARCHABLE.get(card.id)?.includes(word)),
    ).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }, [deck, text, aspect, type, cost, resource]);

  /** Any new filter starts again from the first page. */
  const filter = (set: (value: string) => void) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    set(event.target.value);
    setShown(PAGE_SIZE);
  };

  return (
    <section aria-labelledby="pool-heading" className={styles.pool}>
      <h2 id="pool-heading">Cards</h2>
      <div className={styles.filters}>
        <label className={styles.wide}>Name or trait<input type="search" value={text} onChange={filter(setText)} /></label>
        <label>Aspect
          <select value={aspect} onChange={filter(setAspect)}>
            <option value="allowed">Allowed in this deck</option>
            <option value="all">Every aspect</option>
            {[...ASPECTS, BASIC].map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>Type
          <select value={type} onChange={filter(setType)}>
            <option value="">Any</option>
            {TYPES.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>Cost
          <select value={cost} onChange={filter(setCost)}>
            <option value="">Any</option>
            {['0', '1', '2', '3', '4'].map(value => <option key={value}>{value}</option>)}
            <option value="5">5 or more</option>
          </select>
        </label>
        <label>Resource
          <select value={resource} onChange={filter(setResource)}>
            <option value="">Any</option>
            <option value="p">Physical</option>
            <option value="m">Mental</option>
            <option value="e">Energy</option>
            <option value="w">Wild</option>
          </select>
        </label>
      </div>

      <p role="status">{matches.length} {matches.length === 1 ? 'card' : 'cards'}</p>
      {matches.length === 0 && <p>No cards match. Clear a filter or choose another aspect.</p>}

      <ul className={styles.list}>
        {matches.slice(0, shown).map(card => {
          const copies = deck.cards[card.id] ?? 0;
          return (
            <li key={card.id} data-aspect={card.aspect}>
              <button type="button" className={styles.name} onClick={() => onPreview(card)}>
                <span>{card.name}{card.subname && <small> {card.subname}</small>}</span>
                <small>
                  {card.aspect} {card.type}{card.cost !== null && `, cost ${card.cost}`}{' '}
                  {card.resources && <span aria-hidden="true"><CardRulesText text={card.resources.replace(/./g, '{$&}')} /></span>}
                </small>
              </button>
              <span className={styles.stepper}>
                <button type="button" aria-label={`Remove one ${card.name}`} disabled={copies === 0} onClick={() => onChange(card, copies - 1)}>−</button>
                <span aria-label={`${copies} in deck`}>{copies}</span>
                <button type="button" aria-label={`Add one ${card.name}`} disabled={copies >= copyLimit(deck, card)} onClick={() => onChange(card, copies + 1)}>+</button>
              </span>
            </li>
          );
        })}
      </ul>
      {matches.length > shown && (
        <button type="button" onClick={() => setShown(count => count + PAGE_SIZE)}>
          Show {Math.min(PAGE_SIZE, matches.length - shown)} more
        </button>
      )}
    </section>
  );
};

export default CardPool;
