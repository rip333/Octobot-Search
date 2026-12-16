import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Deck, EMPTY_DECK, MAX_DECK_SIZE, MIN_DECK_SIZE, aspectCountFor, chooseHero, copyLimit, deckEntries, deckSize,
  setCopies, toggleAspect, validateDeck,
} from '@/deck/deck';
import { formatDeckText } from '@/deck/deckText';
import { loadDeck, saveDeck } from '@/deck/storage';
import { ASPECTS, CatalogCard, HEROES, NEWEST_PACK, heroById } from '@/utils/cardCatalog';
import { officialImageSource } from '@/utils/cardImage';
import CardRulesText from '../card-rules-text/CardRulesText';
import CardPool from './CardPool';
import styles from './Deckbuilder.module.css';

const SIMULATOR_URL = 'https://play.marvelsimulator.com/decks';
const RESOURCES = [['p', 'Physical'], ['m', 'Mental'], ['e', 'Energy'], ['w', 'Wild']] as const;

const groupByType = <T extends { card: CatalogCard }>(entries: T[]): Array<[string, T[]]> => {
  const groups = new Map<string, T[]>();
  for (const entry of [...entries].sort((a, b) => a.card.name.localeCompare(b.card.name))) {
    groups.set(entry.card.type, [...(groups.get(entry.card.type) ?? []), entry]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
};

const DeckStats: React.FC<{ entries: Array<{ card: CatalogCard; copies: number }> }> = ({ entries }) => {
  const costs = ['0', '1', '2', '3', '4', '5+'].map((label, cost) => ({
    label,
    count: entries.reduce((sum, { card, copies }) =>
      (card.type !== 'Resource' && card.cost !== null && Math.min(Math.max(card.cost, 0), 5) === cost ? sum + copies : sum), 0),
  }));
  const highest = Math.max(1, ...costs.map(({ count }) => count));

  return (
    <div className={styles.stats}>
      <ul className={styles.curve} aria-label="Cards by cost">
        {costs.map(({ label, count }) => (
          <li key={label} aria-label={`Cost ${label}: ${count}`}>
            <span aria-hidden="true">{count}</span>
            <span aria-hidden="true" className={styles.bar} style={{ height: `${(count / highest) * 48}px` }} />
            <span aria-hidden="true">{label}</span>
          </li>
        ))}
      </ul>
      <ul className={styles.resources} aria-label="Resources in the deck">
        {RESOURCES.map(([icon, name]) => {
          const count = entries.reduce((sum, { card, copies }) => sum + copies * card.resources.split(icon).length - copies, 0);
          return (
            <li key={icon} aria-label={`${name}: ${count}`}>
              <span aria-hidden="true"><CardRulesText text={`{${icon}}`} /> {count}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const ExportPanel: React.FC<{ deck: Deck; heroLabel: string | null }> = ({ deck, heroLabel }) => {
  const { text, ambiguous } = useMemo(() => formatDeckText(deck), [deck]);
  const [copied, setCopied] = useState<{ text: string; worked: boolean } | null>(null);
  const status = copied?.text === text ? copied : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied({ text, worked: true });
    } catch {
      setCopied({ text, worked: false });
    }
  };

  return (
    <section aria-labelledby="export-heading" className={styles.export}>
      <h2 id="export-heading">Export</h2>
      <div className={styles.row}>
        <button type="button" className={styles.primary} onClick={copy} disabled={!text}>Copy deck</button>
        <a href={SIMULATOR_URL} target="_blank" rel="noopener noreferrer">Open the simulator</a>
        <Link href="/play?add=/deckbuilder">Play this deck here</Link>
      </div>
      <p role="status">
        {status?.worked && `Copied. Paste it into the simulator's import box${heroLabel ? `, then choose ${heroLabel}` : ''}.`}
        {status && !status.worked && 'Your browser blocked copying. Select the text below and copy it.'}
      </p>
      {ambiguous.length > 0 && (
        <div className={styles.notice}>
          <p>Several cards share these names, so check them after importing:</p>
          <ul>
            {ambiguous.map(({ card }) => (
              <li key={card.id}>{card.name}{card.subname && ` (${card.subname})`}, {card.aspect} {card.type}</li>
            ))}
          </ul>
        </div>
      )}
      {text && (
        <details>
          <summary>Deck text</summary>
          <textarea readOnly value={text} rows={8} aria-label="Deck text" onFocus={event => event.target.select()} />
        </details>
      )}
    </section>
  );
};

/** Loaded only in the browser, so the saved deck can be read before the first render. */
const Deckbuilder: React.FC = () => {
  const [deck, setDeck] = useState<Deck>(loadDeck);
  const [canSave, setCanSave] = useState(true);
  const [tab, setTab] = useState<'pool' | 'deck'>('pool');
  const [preview, setPreview] = useState<CatalogCard | null>(null);

  useEffect(() => {
    // Storage is outside React; a refusal is the one thing it reports back.
    const saved = saveDeck(deck);
    queueMicrotask(() => setCanSave(saved));
  }, [deck]);

  const hero = deck.heroId ? heroById(deck.heroId) : null;
  const chosen = deckEntries(deck);
  const everything = [...(hero?.kit ?? []).map(card => ({ card, copies: card.copies })), ...chosen];
  const size = deckSize(deck);
  const problems = validateDeck(deck);
  const needed = aspectCountFor(deck.heroId);
  const change = (card: CatalogCard, copies: number) => setDeck(current => setCopies(current, card, copies));
  const image = preview && officialImageSource(preview.image);

  const startOver = () => {
    if (window.confirm('Start a new deck? This clears the current one.')) setDeck(EMPTY_DECK);
  };

  return (
    <div className={styles.builder}>
      <div className={styles.setup}>
        <label>
          Hero
          <select value={deck.heroId ?? ''} onChange={event => setDeck(current => chooseHero(current, event.target.value || null))}>
            <option value="">Choose a hero</option>
            {HEROES.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
        <div role="group" aria-label={`Aspect (choose ${needed})`} className={styles.row}>
          <span aria-hidden="true">{needed === 1 ? 'Aspect' : `${needed} aspects`}</span>
          {ASPECTS.map(aspect => (
            <button
              key={aspect}
              type="button"
              className={styles.toggle}
              aria-pressed={deck.aspects.includes(aspect)}
              onClick={() => setDeck(current => toggleAspect(current, aspect))}
            >
              {aspect}
            </button>
          ))}
        </div>
      </div>
      <p className={styles.hint}>
        {canSave ? 'Your deck is saved in this browser only.' : 'This browser is not saving your deck. Copy it before you leave.'}
        {' '}Cards through {NEWEST_PACK}.
      </p>

      <div className={styles.tabs} role="group" aria-label="View">
        <button type="button" aria-pressed={tab === 'pool'} onClick={() => setTab('pool')}>Cards</button>
        <button type="button" aria-pressed={tab === 'deck'} onClick={() => setTab('deck')}>Deck ({size})</button>
      </div>

      <div className={styles.columns} data-tab={tab}>
        <CardPool deck={deck} onChange={change} onPreview={setPreview} />

        <section aria-labelledby="deck-heading" className={styles.deck}>
          <div className={styles.deckHeader}>
            <h2 id="deck-heading">Deck</h2>
            <span role="status">{size} of {MIN_DECK_SIZE}-{MAX_DECK_SIZE} cards</span>
            <button type="button" onClick={startOver}>New deck</button>
          </div>

          {problems.length > 0
            ? <ul className={styles.notice} aria-label="Things to fix">{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>
            : <p className={styles.ready}>This deck is legal.</p>}

          {groupByType(chosen).map(([type, entries]) => (
            <div key={type}>
              <h3>{type} ({entries.reduce((sum, { copies }) => sum + copies, 0)})</h3>
              <ul className={styles.list}>
                {entries.map(({ card, copies }) => (
                  <li key={card.id}>
                    <button type="button" className={styles.name} onClick={() => setPreview(card)}>
                      {copies}x {card.name}
                    </button>
                    <span className={styles.stepper}>
                      <button type="button" aria-label={`Remove one ${card.name}`} onClick={() => change(card, copies - 1)}>−</button>
                      <button
                        type="button"
                        aria-label={`Add one ${card.name}`}
                        disabled={copies >= copyLimit(deck, card)}
                        onClick={() => change(card, copies + 1)}
                      >+</button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {hero && (
            <details>
              <summary>{hero.label}&apos;s own cards (included)</summary>
              <ul className={styles.list}>
                {hero.kit.map(card => (
                  <li key={card.id}>
                    <button type="button" className={styles.name} onClick={() => setPreview(card)}>{card.copies}x {card.name}</button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {everything.length > 0 && <DeckStats entries={everything} />}
          <ExportPanel deck={deck} heroLabel={hero?.label ?? null} />
        </section>
      </div>

      {preview && (
        <aside className={styles.preview} aria-label={`${preview.name} preview`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- already cached by the image route; next/image adds nothing here. */}
          {image ? <img src={image} alt={preview.name} /> : <p>{preview.name}</p>}
          <div className={styles.row}>
            <a href={`/card/${preview.image}`} target="_blank" rel="noopener noreferrer">Details</a>
            <button type="button" onClick={() => setPreview(null)}>Close preview</button>
          </div>
        </aside>
      )}
    </div>
  );
};

export default Deckbuilder;
