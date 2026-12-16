import React, { useEffect, useRef, useState } from 'react';
import { Decklist, readDecklist } from '@/deck/deckText';
import { CONFIRM_ABOVE, cardCount, mergeEntries, parseImportLink, pilesForHero } from '@/play/importCards';
import { ImportError, loadImport, loadMarvelCdbDeck } from '@/play/loadImport';
import { ImportPayload } from '@/play/table';
import styles from './PlayArea.module.css';

interface AddCardsProps {
  /** A page address to add straight away, from an "Add to play area" link. */
  initialLink: string | null;
  onImport: (payload: ImportPayload) => void;
}

const AddCards: React.FC<AddCardsProps> = ({ initialLink, onImport }) => {
  const [text, setText] = useState(initialLink ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ problem: boolean; text: string } | null>(null);
  /** A decklist waiting for the player to settle which card they mean. */
  const [list, setList] = useState<Decklist | null>(null);
  const [choices, setChoices] = useState<Record<number, string>>({});
  /** A very large import waiting for a yes. A browser confirm box would end full screen. */
  const [large, setLarge] = useState<{ payload: ImportPayload; note: string } | null>(null);
  const request = useRef<AbortController | null>(null);
  const started = useRef(false);

  const finish = (payload: ImportPayload, note = '', confirmed = false) => {
    const count = cardCount(payload);
    if (count === 0) {
      setMessage({ problem: true, text: 'No cards to add.' });
      return;
    }
    if (count > CONFIRM_ABOVE && !confirmed) {
      setLarge({ payload, note });
      return;
    }
    onImport(payload);
    setLarge(null);
    setList(null);
    setText('');
    setMessage({ problem: false, text: `Added ${count} ${count === 1 ? 'card' : 'cards'}.${note}` });
  };

  const addList = ({ lines, heroId }: Decklist, chosen: Record<number, string>) => {
    const entries = lines.flatMap((line, index) => {
      const card = line.matches.length === 1 ? line.matches[0] : line.matches.find(({ id }) => id === chosen[index]);
      return card ? [{ card, copies: line.copies }] : [];
    });
    const skipped = lines.length - entries.length;
    finish(pilesForHero(heroId, mergeEntries(entries)),
      skipped > 0 ? ` Skipped ${skipped} ${skipped === 1 ? 'line' : 'lines'}.` : '');
  };

  const add = async (source: string) => {
    request.current?.abort();
    setMessage(null);
    setList(null);
    setLarge(null);

    const link = parseImportLink(source);
    if (link === 'unknown') {
      setMessage({ problem: true, text: 'That is not an Octobot page or a MarvelCDB deck. Paste a card, set, pack, list, search, deck or encounter page.' });
      return;
    }
    if (link === null) {
      const parsed = readDecklist(source);
      if (parsed.lines.length === 0) setMessage({ problem: true, text: 'Paste an Octobot page link or a decklist first.' });
      else if (parsed.lines.every(({ matches }) => matches.length === 1)) addList(parsed, {});
      else {
        setChoices({});
        setList(parsed);
      }
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const { payload, note } = link.kind === 'marvelcdb'
        ? await loadMarvelCdbDeck(link, controller.signal)
        : { payload: await loadImport(link, controller.signal), note: '' };
      if (!controller.signal.aborted) finish(payload, note);
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage({ problem: true, text: error instanceof ImportError ? error.message : 'Those cards could not be loaded. Please try again.' });
      }
    } finally {
      if (request.current === controller) setBusy(false);
    }
  };

  // A shortcut link adds its cards once, on arrival.
  useEffect(() => {
    if (!initialLink || started.current) return;
    started.current = true;
    void Promise.resolve().then(() => add(initialLink));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per arrival, not whenever `add` is rebuilt.
  }, [initialLink]);

  const unsettled = list?.lines.flatMap((line, index) => (line.matches.length === 1 ? [] : [{ line, index }])) ?? [];

  return (
    <form
      className={styles.addCards}
      aria-label="Add cards"
      onSubmit={event => { event.preventDefault(); void add(text); }}
    >
      <label htmlFor="add-cards">Add cards</label>
      <textarea
        id="add-cards"
        rows={2}
        value={text}
        placeholder={'Page or MarvelCDB link,\nor a decklist'}
        onChange={event => { setText(event.target.value); setList(null); setLarge(null); }}
        onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) event.currentTarget.form?.requestSubmit();
        }}
      />
      <button type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add'}</button>
      <p role={message?.problem ? 'alert' : 'status'} className={message?.problem ? styles.problem : undefined}>{message?.text}</p>

      {large && (
        <div className={styles.choices} role="group" aria-label="Large import">
          <p role="alert">Add {cardCount(large.payload)} cards to the table?</p>
          <button type="button" onClick={() => finish(large.payload, large.note, true)}>Add them all</button>
          <button type="button" onClick={() => setLarge(null)}>Cancel</button>
        </div>
      )}

      {list && (
        <div className={styles.choices}>
          <p>Choose a card for each of these lines:</p>
          {unsettled.map(({ line, index }) => (line.matches.length === 0
            ? <p key={index} className={styles.problem}>{line.name}: not found, so it will be skipped.</p>
            : (
              <label key={index}>
                {line.copies}x {line.name}
                <select value={choices[index] ?? ''} onChange={event => setChoices({ ...choices, [index]: event.target.value })}>
                  <option value="">Skip this line</option>
                  {line.matches.map(card => (
                    <option key={card.id} value={card.id}>
                      {card.name}{card.subname && ` (${card.subname})`}, {card.aspect} {card.type}, {card.id}
                    </option>
                  ))}
                </select>
              </label>
            )))}
          <button type="button" onClick={() => addList(list, choices)}>Add these cards</button>
        </div>
      )}
    </form>
  );
};

export default AddCards;
