import React, { useState } from 'react';
import { identityImage } from '@/deck/cardCues';
import { Deck } from '@/deck/deck';
import { CardChange, DeckDiff, Library, MAX_DECK_NAME, compareDecks, summarize } from '@/deck/library';
import { heroById } from '@/utils/cardCatalog';
import { AspectBadge, CardArt } from './CardBits';
import { averageText } from './Analysis';
import styles from './Deckbuilder.module.css';

const when = (time: number) => (time > 0 ? new Date(time).toLocaleString() : 'never');

/** Every version a comparison can use: each deck as it is now, and each snapshot. */
const versionsOf = (library: Library): Array<{ value: string; label: string; deck: Deck }> =>
  library.decks.flatMap(entry => [
    { value: `draft:${entry.id}`, label: `${entry.name} (current)`, deck: entry.draft.deck },
    ...entry.snapshots.map(snapshot => ({ value: `snap:${entry.id}:${snapshot.id}`, label: `${entry.name}: ${snapshot.name}`, deck: snapshot.deck })),
  ]);

const heroName = (id: string | null) => (id ? heroById(id)?.label ?? id : 'no hero');

const Changes: React.FC<{ title: string; changes: CardChange[] }> = ({ title, changes }) => (changes.length === 0 ? null : (
  <div>
    <h4>{title}</h4>
    <ul className={styles.list}>
      {changes.map(({ card, before, after }) => (
        <li key={card.id} className={styles.cardRow} data-change={after > before ? 'added' : 'removed'}>
          <CardArt image={card.image} type={card.type} />
          <span className={styles.delta}>{after > before ? `+${after - before}` : `−${before - after}`}</span>
          <span className={styles.title}>{card.name}{card.subname && <small> {card.subname}</small>} <small>({before} → {after})</small></span>
        </li>
      ))}
    </ul>
  </div>
));

const Comparison: React.FC<{ diff: DeckDiff }> = ({ diff }) => {
  const nothing = !diff.hero && diff.cards.length === 0 && diff.aspectsAdded.length === 0 && diff.aspectsRemoved.length === 0;
  const icons = diff.after.byResource.map((tally, index) => ({ key: tally.key, delta: tally.count - diff.before.byResource[index].count })).filter(({ delta }) => delta !== 0);
  return (
    <div className={styles.comparison} aria-live="polite">
      {nothing ? <p>These versions are the same.</p> : (
        <>
          {diff.hero && <p>Hero: {heroName(diff.hero.before)} → {heroName(diff.hero.after)}</p>}
          {(diff.aspectsAdded.length > 0 || diff.aspectsRemoved.length > 0) && (
            <p>Aspects: {diff.aspectsAdded.map(aspect => `+${aspect}`).concat(diff.aspectsRemoved.map(aspect => `−${aspect}`)).join(', ')}</p>
          )}
          <Changes title="Chosen cards" changes={diff.cards} />
          <Changes title="Hero's own cards (change with the hero)" changes={diff.kit} />
        </>
      )}
      <p className={styles.hint}>
        With hero cards: {diff.before.copies} → {diff.after.copies} cards. Average cost {averageText(diff.before)} → {averageText(diff.after)}.
        {icons.length > 0 && ` Resource icons: ${icons.map(({ key, delta }) => `${key} ${delta > 0 ? '+' : ''}${delta}`).join(', ')}.`}
      </p>
    </div>
  );
};

interface LibraryPanelProps {
  library: Library;
  onCreate: () => void;
  onSwitch: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onSnapshot: (name: string) => void;
  onRestore: (deckId: string, snapshotId: string) => void;
  onDeleteSnapshot: (deckId: string, snapshotId: string) => void;
}

const LibraryPanel: React.FC<LibraryPanelProps> = ({
  library, onCreate, onSwitch, onRename, onDuplicate, onDelete, onSnapshot, onRestore, onDeleteSnapshot,
}) => {
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [snapshotName, setSnapshotName] = useState('');
  const versions = versionsOf(library);
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const left = versions.find(({ value }) => value === pair[0]);
  const right = versions.find(({ value }) => value === pair[1]);
  const active = library.decks.find(({ id }) => id === library.activeId);

  return (
    <section aria-labelledby="library-heading" className={styles.library}>
      <div className={styles.row}>
        <h2 id="library-heading">Decks</h2>
        <button type="button" onClick={onCreate}>New deck</button>
      </div>
      <ul className={styles.deckCards}>
        {library.decks.map(entry => {
          const summary = summarize(entry);
          const hero = summary.heroId ? heroById(summary.heroId) : null;
          const art = hero && identityImage(hero);
          const isActive = entry.id === library.activeId;
          return (
            <li key={entry.id} data-active={isActive || undefined}>
              {art ? <CardArt key={art} image={art} type="Hero" size="identity" /> : <span className={styles.noHero} aria-hidden="true">?</span>}
              <div className={styles.deckCardText}>
                {renaming?.id === entry.id ? (
                  <form onSubmit={event => {
                    event.preventDefault();
                    onRename(entry.id, renaming.name);
                    setRenaming(null);
                  }}>
                    <label className={styles.inline}>
                      Name
                      <input autoFocus value={renaming.name} maxLength={MAX_DECK_NAME} onChange={event => setRenaming({ id: entry.id, name: event.target.value })} />
                    </label>
                    <button type="submit">Save name</button>
                  </form>
                ) : (
                  <strong>{summary.name}{isActive && <small> (open)</small>}</strong>
                )}
                <span className={styles.row}>
                  {hero ? hero.label : 'No hero'} · {summary.size} cards
                  {summary.aspects.map(aspect => <AspectBadge key={aspect} aspect={aspect} />)}
                </span>
                <small>Changed {when(summary.updatedAt)}</small>
                <span className={styles.row}>
                  {!isActive && <button type="button" onClick={() => onSwitch(entry.id)}>Open {entry.name}</button>}
                  <button type="button" onClick={() => setRenaming({ id: entry.id, name: entry.name })}>Rename</button>
                  <button type="button" onClick={() => onDuplicate(entry.id)}>Duplicate</button>
                  {library.decks.length > 1 && <button type="button" onClick={() => onDelete(entry.id)}>Delete</button>}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {active && (
        <section aria-labelledby="snapshot-heading">
          <h3 id="snapshot-heading">Snapshots of {active.name}</h3>
          <form className={styles.row} onSubmit={event => {
            event.preventDefault();
            onSnapshot(snapshotName);
            setSnapshotName('');
          }}>
            <label className={styles.inline}>
              Name
              <input value={snapshotName} maxLength={MAX_DECK_NAME} onChange={event => setSnapshotName(event.target.value)} placeholder="Before the swap" />
            </label>
            <button type="submit">Save snapshot</button>
          </form>
          {active.snapshots.length === 0 ? <p className={styles.hint}>A snapshot keeps this deck exactly as it is now.</p> : (
            <ul className={styles.list}>
              {active.snapshots.map(snapshot => (
                <li key={snapshot.id} className={styles.row}>
                  <span>{snapshot.name} <small>({when(snapshot.createdAt)})</small></span>
                  <button type="button" onClick={() => onRestore(active.id, snapshot.id)}>Restore as new deck</button>
                  <button type="button" aria-label={`Delete snapshot ${snapshot.name}`} onClick={() => onDeleteSnapshot(active.id, snapshot.id)}>×</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="compare-heading">
        <h3 id="compare-heading">Compare</h3>
        <div className={styles.row}>
          {(['Before', 'After'] as const).map((label, index) => (
            <label key={label} className={styles.inline}>
              {label}
              <select value={pair[index]} onChange={event => setPair(current => (index === 0 ? [event.target.value, current[1]] : [current[0], event.target.value]))}>
                <option value="">Choose a version</option>
                {versions.map(({ value, label: name }) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
          ))}
        </div>
        {left && right && <Comparison diff={compareDecks(left.deck, right.deck)} />}
      </section>
    </section>
  );
};

export default LibraryPanel;
